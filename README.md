# Warden Connect

A Discord bot, a Slack bot, and a browser extension, all wrapping [Warden](https://github.com/NishantSingh00001/warden)'s
same 5 vibe-code security checks for any **public** GitHub repo. None of them walk a
local filesystem like the CLI does — they fetch the repo's files through GitHub's API
and run the identical checks on what comes back.

```
/warden-audit repo:owner/repo     (Discord)
/warden-audit owner/repo          (Slack)
[extension popup] owner/repo      (browser)
```

## How it's put together

```
core/              Node (CommonJS) — shared by the two bots, deployed as Vercel functions
  checks/*.js       the same 5 checks, ported verbatim from Warden's CLI
  githubFetch.js    pulls a repo's files via GitHub's REST + raw CDN
  verify.js         Discord (Ed25519) / Slack (HMAC) signature verification
  audit.js          wires fetch + checks together
  report.js         formats findings as chat text

api/
  discord.js        POST /api/discord — Discord Interactions endpoint
  slack.js          POST /api/slack   — Slack slash-command endpoint

extension/          browser extension — a second copy of core/, as native ES modules
  core/              (no bundler: MV3 popups support `import`/`export` directly)
  popup.html/.mjs/.css
  manifest.json
```

`core/` and `extension/core/` are two copies of the same logic (CommonJS for Node,
ES modules for the browser) rather than one shared package — see `test/extensionCore.test.mjs`,
which runs the same fixtures against both and would fail if they ever drifted apart.

## Setting up the Discord bot

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application**.
2. Under **General Information**, copy the **Public Key** — this becomes the `DISCORD_PUBLIC_KEY` env var.
3. Under **Bot**, create a bot if you want it visible as a server member (not strictly required for slash commands).
4. Register a slash command (one-time, via the Discord API):
   ```
   curl -X POST \
     https://discord.com/api/v10/applications/<APPLICATION_ID>/commands \
     -H "Authorization: Bot <BOT_TOKEN>" \
     -H "Content-Type: application/json" \
     -d '{
       "name": "warden-audit",
       "description": "Scan a public GitHub repo for vibe-code security mistakes",
       "options": [{
         "name": "repo", "description": "owner/repo", "type": 3, "required": true
       }]
     }'
   ```
5. Deploy this project to Vercel (below), then set **Interactions Endpoint URL** (under
   General Information) to `https://<your-deployment>/api/discord`. Discord will send a
   PING immediately when you save it — the deployment must already be live with
   `DISCORD_PUBLIC_KEY` set, or verification fails and it won't save.
6. Invite the bot to a server with the `applications.commands` scope.

## Setting up the Slack bot

1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → From scratch.
2. Under **Basic Information**, copy the **Signing Secret** — this becomes
   `SLACK_SIGNING_SECRET`.
3. Under **Slash Commands** → **Create New Command**:
   - Command: `/warden-audit`
   - Request URL: `https://<your-deployment>/api/slack`
   - Short description: `Scan a public GitHub repo for vibe-code security mistakes`
   - Usage hint: `owner/repo`
4. Install the app to your workspace.

## Deploying to Vercel

Env vars needed (Project Settings → Environment Variables):

| Variable | Required | Notes |
|---|---|---|
| `DISCORD_PUBLIC_KEY` | for the Discord bot | from the Discord Developer Portal |
| `SLACK_SIGNING_SECRET` | for the Slack bot | from api.slack.com/apps → Basic Information |
| `GITHUB_TOKEN` | optional | raises the GitHub API rate limit from 60/hr to 5000/hr; a plain public-repo-read token is enough |

```
npm install
vercel deploy --prod
```

Both endpoints use a **deferred response**: they acknowledge Discord/Slack within the
required ~3 seconds, then keep running in the background (via `@vercel/functions`'
`waitUntil`) to actually fetch and scan the repo, posting the real result a few seconds
later. `vercel.json` sets a 60s max duration for both functions to give that room.

## Installing the browser extension

No build step — load it straight from `extension/`:

1. Chrome → `chrome://extensions` → enable **Developer mode**.
2. **Load unpacked** → select the `extension/` folder.
3. Click the Warden icon on any page. If you're on a `github.com/owner/repo` page it
   pre-fills the repo; otherwise type `owner/repo` and hit Scan.

This has been syntax-checked and its core logic is covered by
`test/extensionCore.test.mjs`, but it hasn't been click-tested in an actual Chrome
window (no browser available in the environment this was built in) — if something in
the popup doesn't behave, that's the first place to look.

## Security notes

See `SECURITY_REVIEW.md` for the full attack-pass writeup — signature verification,
a mention/ping-injection fix (a scanned repo's variable names are attacker-controlled
and get echoed into the chat reply), URL-encoding of all repo-derived path segments,
and one accepted limitation (no rate limiting on the two public webhook endpoints
beyond signature verification).

## Development

```
npm install
npm test        # 24 tests: checks, signature verification, both API endpoints, extension-core parity
```
