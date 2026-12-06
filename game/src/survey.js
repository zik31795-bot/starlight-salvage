// The survey run: what the clock, the fuel gauge and the log mean. Scanning a
// site reveals it and writes it into the discovery log; harvesting takes its
// yield into cargo. The station refuels a docked ship. The run ends when the
// clock runs out, when every site is surveyed, or when the ship runs dry.

import { FUEL, HARVEST, RUN_SECONDS, SCAN, SCORE } from './config.js';
import { allSites, scannedCount } from './sector.js';

/** How many log lines the panel keeps. */
const LOG_KEEP = 6;

export const END_TIME = 'time';
export const END_SURVEYED = 'surveyed';
export const END_STRANDED = 'stranded';

/** A fresh run: full tank, empty hold, empty log, whole clock ahead. */
export function createRun() {
  return {
    timeLeft: RUN_SECONDS,
    credits: 0,
    minerals: 0,
    artifacts: 0,
    log: [],
    toast: null,
    toastTime: 0,
    over: false,
    overReason: null,
    /** The site currently being scanned, or null. */
    scanning: null,
    /** Seconds the ship has been drifting on an empty tank. */
    drySeconds: 0,
  };
}

function addLog(run, text) {
  run.log.push(text);
  if (run.log.length > LOG_KEEP) run.log.shift();
}

/** The discovery banner that flashes when a scan lands. */
function showToast(run, text) {
  run.toast = text;
  run.toastTime = 3.2;
}

/** The run's score, from discoveries, cargo and fuel left over. */
export function runScore(run, sector, fuel) {
  const discoveries = scannedCount(sector);
  const full = discoveries === allSites(sector).length;
  return (
    discoveries * SCORE.perDiscovery +
    run.credits * SCORE.perCredit +
    run.minerals * SCORE.perMineral +
    run.artifacts * SCORE.perArtifact +
    (full ? SCORE.fullSurveyBonus : 0) +
    (run.overReason === END_STRANDED ? 0 : Math.round(fuel * SCORE.perFuelLeft))
  );
}

/** Take a site's remaining yield into the hold and log what came aboard. Returns the fuel taken, for the tank. */
function harvestSite(run, site) {
  const taken = [];
  if (site.yieldLeft.fuel > 0) taken.push(`+${site.yieldLeft.fuel} fuel`);
  if (site.yieldLeft.minerals > 0) taken.push(`+${site.yieldLeft.minerals} minerals`);
  if (site.yieldLeft.credits > 0) taken.push(`+${site.yieldLeft.credits} credits`);
  if (site.yieldLeft.artifacts > 0) taken.push(`+${site.yieldLeft.artifacts} artifact${site.yieldLeft.artifacts > 1 ? 's' : ''}`);
  const fuelTaken = site.yieldLeft.fuel;
  run.credits += site.yieldLeft.credits;
  run.minerals += site.yieldLeft.minerals;
  run.artifacts += site.yieldLeft.artifacts;
  site.yieldLeft = { fuel: 0, minerals: 0, credits: 0, artifacts: 0 };
  site.harvested = true;
  addLog(run, `${site.name}: harvested — ${taken.join(', ') || 'nothing left'}.`);
  return fuelTaken;
}

/** The site the ship is close enough to scan, preferring the nearest. */
function siteInScanRange(ship, sector) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of allSites(sector)) {
    if (site.scanned) continue;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
    if (d < SCAN.range && d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}

/** The scanned site the ship is close enough to harvest, preferring the nearest. */
function siteInHarvestRange(ship, sector) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of allSites(sector)) {
    if (!site.scanned || site.harvested) continue;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
    if (d < HARVEST.range && d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}

/**
 * Advance the run one step. `actions` is { scan, harvest, autoScan } from the
 * input: scan held, harvest pressed, or a clicked site asking to be scanned
 * on arrival. Returns nothing; the run's own fields tell the story.
 */
export function stepRun(run, ship, sector, actions, dt) {
  if (run.over) return;
  run.timeLeft = Math.max(0, run.timeLeft - dt);
  if (run.toastTime > 0) run.toastTime -= dt;

  // Docked at the station: the tank fills back up.
  const stationDistance = Math.hypot(ship.x - sector.station.x, ship.y - sector.station.y);
  const docked = stationDistance < sector.station.radius + 80;
  if (docked && ship.fuel < FUEL.max) {
    ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.stationRate * dt);
  }

  // Scanning: hold still-ish inside a site's scan ring and the sweep fills.
  const target = siteInScanRange(ship, sector);
  if (target && (actions.scan || actions.autoScan)) {
    if (run.scanning !== target) {
      run.scanning = target;
      target.scanProgress = 0;
    }
    target.scanProgress += dt / SCAN.seconds;
    if (target.scanProgress >= 1) {
      target.scanned = true;
      target.scanProgress = 0;
      run.scanning = null;
      ship.fuel = Math.max(0, ship.fuel - FUEL.scanCost);
      const discoveries = scannedCount(sector);
      addLog(run, `Discovered ${target.name} — ${target.flavor}`);
      showToast(run, `DISCOVERY ${discoveries}/${allSites(sector).length} — ${target.name}`);
      if (discoveries === allSites(sector).length) {
        endRun(run, END_SURVEYED);
        return;
      }
    }
  } else if (run.scanning) {
    run.scanning.scanProgress = Math.max(0, run.scanning.scanProgress - dt * 0.5);
    run.scanning = null;
  }

  // Harvesting: one press takes everything a scanned site still holds.
  if (actions.harvest) {
    const site = siteInHarvestRange(ship, sector);
    if (site) {
      const fuelTaken = harvestSite(run, site);
      if (fuelTaken > 0) ship.fuel = Math.min(FUEL.max, ship.fuel + fuelTaken);
    }
  }

  // Out of fuel: the ship drifts, and a stranded run ends after a short grace.
  if (ship.fuel <= 0) {
    run.drySeconds += dt;
    if (run.drySeconds > 6) {
      endRun(run, END_STRANDED);
      return;
    }
  } else {
    run.drySeconds = 0;
  }

  if (run.timeLeft <= 0) {
    endRun(run, END_TIME);
  }
}

function endRun(run, reason) {
  run.over = true;
  run.overReason = reason;
}
