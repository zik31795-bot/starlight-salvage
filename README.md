# Starlight Salvage

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/zik31795-bot/starlight-salvage/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/zik31795-bot/starlight-salvage/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

**Starlight Salvage** is a 2D space exploration game for the make.fun
"best space exploration game" bounty. You fly a survey ship across a seeded
star sector, scan six planets and three anomalies, harvest what they hold,
and finish the survey before the five-minute clock runs out.

## How to play

- **WASD / arrow keys** — thrust. The ship has real inertia: thrust to speed
  up, coast to drift, and brake by thrusting against your velocity.
- **Click a world** — set a course. The ship flies itself there, scans the
  site on arrival, and harvests it once it is surveyed.
- **Click empty space** — set a waypoint to fly to.
- **E (hold)** — run a scan sweep on a nearby unsurveyed world. A scan takes
  about a second and a half, and writes the discovery into the log.
- **H** — harvest a surveyed world in reach: fuel, minerals, credits,
  artifacts.
- **P** — pause. **R** — fly again from the results screen.

## The decisions

Fuel burns while you thrust, so every route costs something. Hearthgate
Station refuels a docked ship, and the gas giant Vermilion Reach can be
harvested for fuel — but it is far from home, so going there is a bet.
Discoveries are worth more than cargo, so the best score comes from
surveying all nine sites, not from sitting on one rich world.

## Run it

Plain static files, no build step, no network:

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots are staged deterministically with `?shot=start|play|end&seed=1`.
