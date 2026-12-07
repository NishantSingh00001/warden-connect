'use strict';
const crypto = require('node:crypto');

// DER/SPKI header for a raw Ed25519 public key (RFC 8410, OID 1.3.101.112).
// Node's crypto.createPublicKey needs a full SPKI structure, not the bare 32-byte
// key Discord gives you, so we prepend this fixed 12-byte prefix ourselves rather
// than pull in a library just to wrap a constant.
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/** Verify a Discord interactions webhook signature (Ed25519). */
function verifyDiscordSignature({ rawBody, signature, timestamp, publicKeyHex }) {
  if (!signature || !timestamp || !publicKeyHex) return false;
  try {
    const keyDer = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')]);
    const publicKey = crypto.createPublicKey({ key: keyDer, format: 'der', type: 'spki' });
    const message = Buffer.concat([Buffer.from(timestamp, 'utf8'), Buffer.from(rawBody)]);
    return crypto.verify(null, message, publicKey, Buffer.from(signature, 'hex'));
  } catch {
    return false;
  }
}

const SLACK_MAX_CLOCK_SKEW_SECONDS = 5 * 60;

/** Verify a Slack slash-command request signature (HMAC-SHA256) and reject stale/replayed timestamps. */
function verifySlackSignature({ rawBody, signatureHeader, timestamp, signingSecret, now = Date.now() }) {
  if (!signatureHeader || !timestamp || !signingSecret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > SLACK_MAX_CLOCK_SKEW_SECONDS) return false;

  const base = `v0:${timestamp}:${rawBody}`;
  const expected = 'v0=' + crypto.createHmac('sha256', signingSecret).update(base).digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = { verifyDiscordSignature, verifySlackSignature, ED25519_SPKI_PREFIX };
