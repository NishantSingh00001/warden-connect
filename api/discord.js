'use strict';
const { waitUntil } = require('@vercel/functions');
const { verifyDiscordSignature } = require('../core/verify');
const { auditRepo } = require('../core/audit');
const { toChatText } = require('../core/report');

// Vercel's Node runtime needs the exact raw bytes to verify the Ed25519 signature,
// not a re-serialized JSON object, so body parsing is turned off and read manually.
module.exports.config = { api: { bodyParser: false } };

const DISCORD_API = 'https://discord.com/api/v10';

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function editOriginalResponse(applicationId, interactionToken, content) {
  const r = await fetch(`${DISCORD_API}/webhooks/${applicationId}/${interactionToken}/messages/@original`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: content.slice(0, 1900), // stay under Discord's 2000-char message cap
      // A finding's detail can echo attacker-controlled text straight from the scanned
      // repo (a variable/key name). Without this, a key like "@everyone_pro" would ping
      // the whole server when the result gets posted. Suppress every mention type.
      allowed_mentions: { parse: [] }
    })
  });
  if (!r.ok) console.error(`discord PATCH failed: ${r.status} ${(await r.text()).slice(0, 200)}`);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).send('Method not allowed');
    return;
  }

  const rawBodyBuf = await readRawBody(req);
  const rawBody = rawBodyBuf.toString('utf8');
  const signature = req.headers['x-signature-ed25519'];
  const timestamp = req.headers['x-signature-timestamp'];

  const valid = verifyDiscordSignature({
    rawBody, signature, timestamp, publicKeyHex: process.env.DISCORD_PUBLIC_KEY
  });
  if (!valid) {
    res.status(401).send('Invalid request signature');
    return;
  }

  let interaction;
  try {
    interaction = JSON.parse(rawBody);
  } catch {
    res.status(400).send('Malformed body');
    return;
  }

  // PING — Discord's endpoint-verification handshake.
  if (interaction.type === 1) {
    res.status(200).json({ type: 1 });
    return;
  }

  // Slash command.
  if (interaction.type === 2) {
    const target = (interaction.data?.options || []).find((o) => o.name === 'repo')?.value;
    if (!target) {
      res.status(200).json({ type: 4, data: { content: 'Usage: `/warden-audit repo:owner/repo`' } });
      return;
    }

    // Acknowledge within Discord's 3-second window; the actual audit (which fetches
    // and scans potentially hundreds of files) runs after the response is sent.
    res.status(200).json({ type: 5 }); // DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE

    waitUntil((async () => {
      try {
        const { findings, meta } = await auditRepo(target);
        await editOriginalResponse(interaction.application_id, interaction.token, toChatText(findings, meta));
      } catch (err) {
        console.error('audit failed:', err.message);
        await editOriginalResponse(interaction.application_id, interaction.token, `Audit failed: ${err.message}`);
      }
    })());
    return;
  }

  res.status(400).send('Unsupported interaction type');
};
