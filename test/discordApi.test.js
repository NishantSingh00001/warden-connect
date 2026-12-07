'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');

const handler = require('../api/discord');

function makeKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicKeyRaw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
  return { publicKeyHex: publicKeyRaw.toString('hex'), privateKey };
}

function sign(privateKey, timestamp, rawBody) {
  const message = Buffer.concat([Buffer.from(timestamp, 'utf8'), Buffer.from(rawBody)]);
  return crypto.sign(null, message, privateKey).toString('hex');
}

function fakeReq(bodyObj, { signature, timestamp }) {
  const raw = JSON.stringify(bodyObj);
  const req = Readable.from([Buffer.from(raw)]);
  req.method = 'POST';
  req.headers = { 'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp };
  return req;
}

function fakeRes() {
  const res = {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
    send(text) { this.body = text; return this; }
  };
  return res;
}

test('discord handler: responds to PING with PONG', async () => {
  const { publicKeyHex, privateKey } = makeKeypair();
  process.env.DISCORD_PUBLIC_KEY = publicKeyHex;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = { type: 1 };
  const raw = JSON.stringify(body);
  const signature = sign(privateKey, timestamp, raw);

  const req = fakeReq(body, { signature, timestamp });
  const res = fakeRes();
  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { type: 1 });
});

test('discord handler: rejects a request with an invalid signature', async () => {
  const { publicKeyHex } = makeKeypair();
  const { privateKey: wrongKey } = makeKeypair();
  process.env.DISCORD_PUBLIC_KEY = publicKeyHex;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = { type: 1 };
  const raw = JSON.stringify(body);
  const signature = sign(wrongKey, timestamp, raw); // signed with the WRONG key

  const req = fakeReq(body, { signature, timestamp });
  const res = fakeRes();
  await handler(req, res);

  assert.equal(res.statusCode, 401);
});

test('discord handler: slash command with no repo option asks for usage', async () => {
  const { publicKeyHex, privateKey } = makeKeypair();
  process.env.DISCORD_PUBLIC_KEY = publicKeyHex;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = { type: 2, data: { name: 'warden-audit', options: [] } };
  const raw = JSON.stringify(body);
  const signature = sign(privateKey, timestamp, raw);

  const req = fakeReq(body, { signature, timestamp });
  const res = fakeRes();
  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.type, 4);
  assert.match(res.body.data.content, /Usage/);
});

test('discord handler: slash command with a repo defers, then edits the original response', async () => {
  const { publicKeyHex, privateKey } = makeKeypair();
  process.env.DISCORD_PUBLIC_KEY = publicKeyHex;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = {
    type: 2,
    application_id: 'app123',
    token: 'interaction-token-abc',
    data: { name: 'warden-audit', options: [{ name: 'repo', value: 'owner/repo' }] }
  };
  const raw = JSON.stringify(body);
  const signature = sign(privateKey, timestamp, raw);

  const editCalls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('/git/trees/')) return { ok: true, json: async () => ({ tree: [{ type: 'blob', path: 'index.html', size: 10 }] }) };
    if (String(url).includes('api.github.com/repos/')) return { ok: true, json: async () => ({ default_branch: 'main' }) };
    if (String(url).startsWith('https://raw.githubusercontent.com/')) return { ok: true, text: async () => 'localStorage.getItem("isPro")' };
    if (String(url).includes('/webhooks/')) { editCalls.push({ url, opts }); return { ok: true }; }
    throw new Error('unexpected fetch ' + url);
  };

  try {
    const req = fakeReq(body, { signature, timestamp });
    const res = fakeRes();
    await handler(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.type, 5); // deferred

    // waitUntil's background work: give the microtask queue a turn to let it finish.
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));

    assert.equal(editCalls.length, 1);
    assert.match(editCalls[0].url, /webhooks\/app123\/interaction-token-abc\/messages\/@original/);
    const payload = JSON.parse(editCalls[0].opts.body);
    assert.match(payload.content, /paid-features-unchecked-on-server/);
    // Security regression: a malicious repo could name a key "@everyone_pro" and have
    // it echoed verbatim into the posted message. allowed_mentions must suppress all pings.
    assert.deepEqual(payload.allowed_mentions, { parse: [] });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
