'use strict';
const { waitUntil } = require('@vercel/functions');
const { verifySlackSignature } = require('../core/verify');
const { auditRepo } = require('../core/audit');
const { toChatText } = require('../core/report');

// Slack's signature is computed over the exact raw request body, so body parsing
// is turned off and the bytes are read and verified before anything is parsed.
module.exports.config = { api: { bodyParser: false } };

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function postToResponseUrl(responseUrl, payload) {
  await fetch(responseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // mrkdwn: false — a finding's detail can echo attacker-controlled text straight
    // from the scanned repo (a variable/key name). Without this, a key containing
    // Slack's special sequences (e.g. "<!channel>") would be rendered as a live
    // @channel/@here ping instead of as the literal text it actually is.
    body: JSON.stringify({ ...payload, mrkdwn: false })
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).send('Method not allowed');
    return;
  }

  const rawBody = await readRawBody(req);
  const signatureHeader = req.headers['x-slack-signature'];
  const timestamp = req.headers['x-slack-request-timestamp'];

  const valid = verifySlackSignature({
    rawBody, signatureHeader, timestamp, signingSecret: process.env.SLACK_SIGNING_SECRET
  });
  if (!valid) {
    res.status(401).send('Invalid request signature');
    return;
  }

  const params = new URLSearchParams(rawBody);
  const target = (params.get('text') || '').trim();
  const responseUrl = params.get('response_url');

  if (!target) {
    res.status(200).json({ response_type: 'ephemeral', text: 'Usage: `/warden-audit owner/repo`' });
    return;
  }

  // Ack immediately (Slack's 3-second window); post the real result to response_url
  // once the audit finishes, which Slack allows for up to 30 minutes after the command.
  res.status(200).json({ response_type: 'ephemeral', text: `Running Warden audit on \`${target}\`…` });

  waitUntil((async () => {
    try {
      const { findings, meta } = await auditRepo(target);
      await postToResponseUrl(responseUrl, { response_type: 'in_channel', text: toChatText(findings, meta) });
    } catch (err) {
      await postToResponseUrl(responseUrl, { response_type: 'ephemeral', text: `Audit failed: ${err.message}` });
    }
  })());
};
