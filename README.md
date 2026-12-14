# Ironclaw — battle.training Armor controller

A competitive controller for [battle.training](https://battle.training/) Armor
(Season 3 "Combined Arms", rules s3.0.1), pre-built for the next prize cup.
Built with AI assistance (Muse, Meta's personal agent) for Deny.

## Strategy

- **Draft:** 3× MBT (12 points) — the most-picked composition in the arena meta
  (21% of drafts, 7 days to 15 Dec 2026) and the best performer in local tests
  against the house bots.
- **Movement:** A\* pathfinding over the tile grid with terrain-speed costs
  (passability read from `h.rules.terrainSpeed`, so buildings/ruins/water are
  never driven into), waypoint smoothing, blocked recovery.
- **Fire control:** squad focus-fire on the weakest valuable contact,
  shell-travel lead from contact heading/speed, fire only with clear LOS
  (ruin/building/forest aware) and within aim tolerance — ammo discipline for
  the MBT's 18 rounds.
- **Positioning:** range-keeping at ~78% of gun range, front armor (20) kept
  toward the threat, stop-to-shoot to avoid move dispersion, low-HP units hang
  back, artillery-shell dodging.
- **Objectives:** flank points early, centre (weight 4) once it opens at
  tick 500, per-unit offsets so the squad does not stack.

## Local test results (official SDK, same engine as the ladder)

`node local-test.mjs controller.js --seeds 20 --rules s3 --vs brawler,holder,random,hunter`

| Controller | Win rate |
|---|---|
| Official starter | 34.4% (55-105) |
| **Ironclaw v1** | **86.3% (138-22)** |

Per map family (15 seeds each vs brawler/holder/hunter): city 94.4%,
bridge 88.9%, nature 81.1%. Damage dealt/taken per game ~410/237,
refused orders 0.4/game, 0 tick errors, all replays verified.

Draft variants tested and rejected: 2×MBT+2×scout 68.1%, 2×MBT+APC 66.7%,
drone+MBT+missile+scout 19.4% (this controller has no missile-lock logic).

Honest caveat: house bots are the floor, not the ladder. The Dec Cup had 397
bots and paid top 5 — this is a strong starting controller, not a guaranteed
prize. Iterate on replays once entered.

## Run locally

Download `arena-sim.mjs` + `local-test.mjs` from
https://api.battle.training/sdk/ into this folder, then:

```
node local-test.mjs controller.js --seeds 20 --rules s3 --vs brawler,holder,random,hunter
node local-test.mjs controller.js --seeds 15 --rules s3 --family city --vs brawler,holder,hunter
```

## Enter (when a cup opens)

See `ENTER.md`. Free entry, one bot per account, 100 rated sets to qualify,
prizes in USDC on Base to the wallet on file 48h before close.
