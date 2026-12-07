'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');

const handler = require('../api/slack');

const SECRET = 'test-signing-secret';

function sign(rawBody, timestamp, secret = SECRET) {
  return 'v0=' + crypto.createHmac('sha256', secret).update(`v0:${timestamp}:${rawBody}`).digest('hex');
}

function fakeReq(rawBody, { signature, timestamp }) {
  const req = Readable.from([Buffer.from(rawBody)]);
  req.method = 'POST';
  req.headers = { 'x-slack-signature': signature, 'x-slack-request-timestamp': timestamp };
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

test('slack handler: rejects an invalid signature', async () => {
  process.env.SLACK_SIGNING_SECRET = SECRET;
  const raw = 'command=/warden-audit&text=owner/repo&response_url=https://hooks.slack.test/x';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const req = fakeReq(raw, { signature: 'v0=deadbeef', timestamp });
  const res = fakeRes();
  await handler(req, res);
  assert.equal(res.statusCode, 401);
});

test('slack handler: empty text asks for usage', async () => {
  process.env.SLACK_SIGNING_SECRET = SECRET;
  const raw = 'command=/warden-audit&text=&response_url=https://hooks.slack.test/x';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = sign(raw, timestamp);
  const req = fakeReq(raw, { signature, timestamp });
  const res = fakeRes();
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body.text, /Usage/);
});

test('slack handler: valid command acks immediately then posts the result to response_url', async () => {
  process.env.SLACK_SIGNING_SECRET = SECRET;
  const responseUrl = 'https://hooks.slack.test/commands/abc';
  const raw = `command=/warden-audit&text=owner%2Frepo&response_url=${encodeURIComponent(responseUrl)}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = sign(raw, timestamp);

  const posted = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/git/trees/')) return { ok: true, json: async () => ({ tree: [{ type: 'blob', path: 'index.html', size: 10 }] }) };
    if (u.includes('api.github.com/repos/')) return { ok: true, json: async () => ({ default_branch: 'main' }) };
    if (u.startsWith('https://raw.githubusercontent.com/')) return { ok: true, text: async () => 'localStorage.getItem("isPro")' };
    if (u === responseUrl) { posted.push(JSON.parse(opts.body)); return { ok: true }; }
    throw new Error('unexpected fetch ' + u);
  };

  try {
    const req = fakeReq(raw, { signature, timestamp });
    const res = fakeRes();
    await handler(req, res);

    assert.equal(res.statusCode, 200);
    assert.match(res.body.text, /Running Warden audit/);

    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));

    assert.equal(posted.length, 1);
    assert.equal(posted[0].response_type, 'in_channel');
    assert.match(posted[0].text, /paid-features-unchecked-on-server/);
    // Security regression: a malicious repo could name a key "<!channel>" and have it
    // echoed verbatim into the posted message. mrkdwn:false keeps it literal, not a ping.
    assert.equal(posted[0].mrkdwn, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
