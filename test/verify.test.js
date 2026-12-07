'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { verifyDiscordSignature, verifySlackSignature } = require('../core/verify');

function makeDiscordKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicKeyRaw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32); // strip the SPKI prefix back off
  return { publicKeyHex: publicKeyRaw.toString('hex'), privateKey };
}

function signDiscord(privateKey, timestamp, rawBody) {
  const message = Buffer.concat([Buffer.from(timestamp, 'utf8'), Buffer.from(rawBody)]);
  return crypto.sign(null, message, privateKey).toString('hex');
}

test('verifyDiscordSignature: accepts a validly signed request', () => {
  const { publicKeyHex, privateKey } = makeDiscordKeypair();
  const timestamp = '1700000000';
  const rawBody = '{"type":1}';
  const signature = signDiscord(privateKey, timestamp, rawBody);
  assert.equal(verifyDiscordSignature({ rawBody, signature, timestamp, publicKeyHex }), true);
});

test('verifyDiscordSignature: rejects a tampered body', () => {
  const { publicKeyHex, privateKey } = makeDiscordKeypair();
  const timestamp = '1700000000';
  const signature = signDiscord(privateKey, timestamp, '{"type":1}');
  assert.equal(verifyDiscordSignature({ rawBody: '{"type":2}', signature, timestamp, publicKeyHex }), false);
});

test('verifyDiscordSignature: rejects a signature from a different key', () => {
  const a = makeDiscordKeypair();
  const b = makeDiscordKeypair();
  const timestamp = '1700000000';
  const rawBody = '{"type":1}';
  const signature = signDiscord(a.privateKey, timestamp, rawBody);
  assert.equal(verifyDiscordSignature({ rawBody, signature, timestamp, publicKeyHex: b.publicKeyHex }), false);
});

test('verifyDiscordSignature: rejects missing fields rather than throwing', () => {
  assert.equal(verifyDiscordSignature({ rawBody: 'x', signature: null, timestamp: '1', publicKeyHex: 'ab' }), false);
  assert.equal(verifyDiscordSignature({ rawBody: 'x', signature: 'zz', timestamp: '1', publicKeyHex: 'not-hex!' }), false);
});

function signSlack(secret, timestamp, rawBody) {
  return 'v0=' + crypto.createHmac('sha256', secret).update(`v0:${timestamp}:${rawBody}`).digest('hex');
}

test('verifySlackSignature: accepts a validly signed, fresh request', () => {
  const secret = 'test-signing-secret';
  const now = Date.now();
  const timestamp = String(Math.floor(now / 1000));
  const rawBody = 'command=/warden-audit&text=owner/repo';
  const signatureHeader = signSlack(secret, timestamp, rawBody);
  assert.equal(verifySlackSignature({ rawBody, signatureHeader, timestamp, signingSecret: secret, now }), true);
});

test('verifySlackSignature: rejects a stale timestamp (replay protection)', () => {
  const secret = 'test-signing-secret';
  const now = Date.now();
  const staleTimestamp = String(Math.floor(now / 1000) - 10 * 60); // 10 minutes old
  const rawBody = 'command=/warden-audit&text=owner/repo';
  const signatureHeader = signSlack(secret, staleTimestamp, rawBody);
  assert.equal(verifySlackSignature({ rawBody, signatureHeader, timestamp: staleTimestamp, signingSecret: secret, now }), false);
});

test('verifySlackSignature: rejects a wrong secret', () => {
  const now = Date.now();
  const timestamp = String(Math.floor(now / 1000));
  const rawBody = 'command=/warden-audit&text=owner/repo';
  const signatureHeader = signSlack('wrong-secret', timestamp, rawBody);
  assert.equal(verifySlackSignature({ rawBody, signatureHeader, timestamp, signingSecret: 'test-signing-secret', now }), false);
});

test('verifySlackSignature: rejects a tampered body', () => {
  const secret = 'test-signing-secret';
  const now = Date.now();
  const timestamp = String(Math.floor(now / 1000));
  const signatureHeader = signSlack(secret, timestamp, 'command=/warden-audit&text=owner/repo');
  assert.equal(verifySlackSignature({ rawBody: 'command=/warden-audit&text=evil/repo', signatureHeader, timestamp, signingSecret: secret, now }), false);
});
