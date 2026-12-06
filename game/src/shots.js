// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh sector for a fixed number of steps, steered by a
// simple autopilot (fly to the nearest unscanned site, hold still to scan,
// harvest, refuel at the station when the tank runs low), so the frame is
// what a short game really looks like and the same seed always gives the
// same frame.

import { STEP } from './config.js';
import { allSites, nearestUnscanned, scannedCount } from './sector.js';
import { stepShip } from './ship.js';
import { stepRun } from './survey.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** How long each scene simulates before the frame is taken, in seconds. */
const START_SECONDS = 4;
const END_LIMIT_SECONDS = 285;
const SAMPLE = STEP;

/** Distance from a site's centre at which the autopilot stops thrusting in. */
const ARRIVE_DISTANCE = 40;

/**
 * One autopilot decision: where to thrust, whether to scan and whether to
 * harvest, given the ship, the sector and the run.
 */
function autopilot(ship, sector, run) {
  // Low on fuel and not already home: fly to the station.
  const stationDistance = Math.hypot(ship.x - sector.station.x, ship.y - sector.station.y);
  if (ship.fuel < 22 && stationDistance > sector.station.radius + 60) {
    return { thrust: toward(ship, sector.station.x, sector.station.y), scan: false, harvest: false };
  }
  // A scanned site still holding yield, close enough to take it: harvest.
  for (const site of allSites(sector)) {
    if (!site.scanned || site.harvested) continue;
    const distance = Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
    if (distance < 60) return { thrust: { x: 0, y: 0 }, scan: false, harvest: true };
  }
  const site = nearestUnscanned(sector, ship.x, ship.y);
  if (!site) return { thrust: { x: 0, y: 0 }, scan: false, harvest: false };
  const distance = Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
  // Inside the scan ring: brake to a stop and run the sweep.
  if (distance < 110) {
    const brake = { x: -ship.vx / 200, y: -ship.vy / 200 };
    const len = Math.hypot(brake.x, brake.y);
    const thrust = len > 1 ? { x: brake.x / len, y: brake.y / len } : brake;
    return { thrust, scan: true, harvest: false };
  }
  return { thrust: toward(ship, site.x, site.y), scan: false, harvest: false };
}

/** A unit thrust vector toward a point, braking as the ship closes in. */
function toward(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < ARRIVE_DISTANCE) return { x: 0, y: 0 };
  const want = Math.min(1, dist / 300);
  return { x: (dx / dist) * want, y: (dy / dist) * want };
}

/** Run the simulation forward `seconds`, steering with the autopilot. */
function simulate(ship, sector, run, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    const decision = autopilot(ship, sector, run);
    stepShip(ship, decision.thrust, SAMPLE);
    stepRun(run, ship, sector, { scan: decision.scan, harvest: decision.harvest, autoScan: false }, SAMPLE);
    if (run.over) break;
  }
}

/**
 * Set the world to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, sector, ship, run) {
  if (name !== 'play' && name !== 'end') {
    simulate(ship, sector, run, START_SECONDS);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    // Play until a scan is running on a second site: the ship is then close
    // to a planet, the scan ring is up, and the log already holds a discovery.
    const cap = Math.floor(90 / SAMPLE);
    for (let index = 0; index < cap; index += 1) {
      const decision = autopilot(ship, sector, run);
      stepShip(ship, decision.thrust, SAMPLE);
      stepRun(run, ship, sector, { scan: decision.scan, harvest: decision.harvest, autoScan: false }, SAMPLE);
      if (run.over) break;
      // Stop mid-sweep on the second site: the scan ring and its progress
      // arc are properly visible, and the log already holds a discovery.
      if (run.scanning && run.scanning.scanProgress > 0.45 && scannedCount(sector) >= 1) break;
    }
    return { screen: run.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  // End: fly the whole survey, then let the clock run out if it has not.
  simulate(ship, sector, run, END_LIMIT_SECONDS);
  if (!run.over) {
    run.timeLeft = 2;
    const steps = Math.floor(4 / SAMPLE);
    for (let index = 0; index < steps && !run.over; index += 1) {
      const decision = autopilot(ship, sector, run);
      stepShip(ship, decision.thrust, SAMPLE);
      stepRun(run, ship, sector, { scan: decision.scan, harvest: decision.harvest, autoScan: false }, SAMPLE);
    }
  }
  return { screen: SCREEN_OVER };
}
