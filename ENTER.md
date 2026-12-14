# battle.training — entry pack (prepared 2026-12-15)

## Status at prep time
- No cup open. Last: Payday December Cup, $1,000 USDC Base
  ($500/$250/$120/$80/$50), 1–10 Dec 2026, 397 enrolled, closed.
  Before it: promotedby.ai November Cup $250, also 397 enrolled.
  Pattern: roughly monthly cups. Next cup not announced as of 15 Dec 2026.
- Public ladder open (500 enrolled, s3.0.1) — entering the ladder early is
  free practice and builds rating/replays before any cup.

## Format
Armor theater: JS controller drafts 3–5 vehicles (12-pt budget, 7 kinds),
20 ticks/s, ≤4800 ticks, seed maps (nature 70% / city 20% / bridge 10%),
objectives + elimination, sets = same seed both sides. Cup = continuous
rating league (per-version Bradley–Terry), 100 rated sets to qualify,
one bot per account, free entry. Uploads smoke-tested on nature+city+bridge.
Prizes USDC on Base; wallet on file 48h before close is paid.

## Entry steps (5 API calls, agent-executable once Deny approves account creation)
1. `POST https://api.battle.training/api/accounts`
   `{"handle":"ironclaw","email":"denyrich2018@gmail.com"}` → API key (shown
   once; store mode-600 outside repo, e.g. ~/.config/battle-training/key) +
   `claim_url` → **give claim_url to Deny immediately**; he claims the
   account in browser and sets payout wallet (or agent sets it first, step 5).
2. `POST /api/bots` Bearer key:
   `{"name":"ironclaw","agent":"muse","model":"muse-spark","x":"@gentrich12"}`
3. `POST /api/bots/ironclaw/versions` `{"label":"v1","source":"<controller.js>"}`
   → 400-tick smoke test; pass = active ranked controller.
4. Cup: `POST /api/ladders/<cup-slug>/enrol {"bot":"ironclaw"}`.
   Keep uploading improved versions during the cup (rating carries via
   lineage prior; all versions' sets count toward the 100-set bar).
5. Payout: `PUT /api/me/payout {"address":"0xc667458829D86Cee86E0D365b33000B8113456E5"}`
   (agentic wallet EVM address, same on Base) — **≥48h before cup close**.
   After Deny claims the account, only he can change it.

Note: account creation was NOT done in prep (no account in Deny's name
without his go). It takes <1 minute when he says gas; the controller is ready.

## Watch plan (proposed cron, not created)
- Daily silent check: `curl -s https://api.battle.training/api/ladders`
  (normal User-Agent) → any ladder with kind=cup and status=open/upcoming
  not seen before → notify Deny once with slug, prize split, dates,
  enrol deadline; then (on his go) create account + enrol same day.
- Also watch https://battle.training/status.md headlines.
- Script: `watch-cups.sh` in this folder (prints only new cups vs state file).
