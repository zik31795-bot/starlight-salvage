// The sector itself: where every planet, anomaly and the home station sit, plus
// the stars and nebulae behind them. Generation is seeded, so a seed always
// builds the same map; sites are spread far enough apart that a route between
// them is always a real choice about fuel and time.

import { ANOMALIES, PALETTE, PLANETS, SECTOR, STATION } from './config.js';

/** Minimum centre-to-centre distance between two sites, in pixels. */
const SITE_SPACING = 560;
/** How far from the sector edge a site may sit. */
const SITE_MARGIN = 260;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Pick a spot at least SITE_SPACING from every spot already placed. */
function spreadSpot(random, placed) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const x = random.range(SITE_MARGIN, SECTOR.width - SITE_MARGIN);
    const y = random.range(SITE_MARGIN, SECTOR.height - SITE_MARGIN);
    let clear = true;
    for (const spot of placed) {
      if (distance(x, y, spot.x, spot.y) < SITE_SPACING) {
        clear = false;
        break;
      }
    }
    if (clear) return { x, y };
  }
  // Extremely unlikely fallback: take the last try anyway rather than fail.
  return { x: random.range(SITE_MARGIN, SECTOR.width - SITE_MARGIN), y: random.range(SITE_MARGIN, SECTOR.height - SITE_MARGIN) };
}

/** One surveyable site: a planet or an anomaly, with its yield and scan state. */
function makeSite(definition, spot, index) {
  return {
    id: index,
    name: definition.name,
    kind: definition.kind,
    color: definition.color,
    accent: definition.accent,
    radius: definition.radius,
    type: definition.type ?? 'artifact',
    flavor: definition.flavor,
    yield: { ...definition.yield },
    yieldLeft: { ...definition.yield },
    x: spot.x,
    y: spot.y,
    scanned: false,
    harvested: false,
    scanProgress: 0,
    // Surface detail, seeded per site so it never shimmers between frames.
    craters: [],
    bands: definition.kind === 'gas' ? 5 : 0,
  };
}

/**
 * Build a fresh sector from `random`. The station sits near the middle so every
 * route starts from home; planets and anomalies spread out around it.
 */
export function createSector(random) {
  const placed = [];
  const stationSpot = { x: SECTOR.width / 2, y: SECTOR.height / 2 };
  placed.push(stationSpot);
  const station = {
    id: -1,
    name: STATION.name,
    kind: 'station',
    color: '#c9cede',
    accent: '#f2c94c',
    radius: 52,
    flavor: STATION.flavor,
    x: stationSpot.x,
    y: stationSpot.y,
  };

  const planets = PLANETS.map((definition, index) => {
    const spot = spreadSpot(random, placed);
    placed.push(spot);
    return makeSite(definition, spot, index);
  });
  const anomalies = ANOMALIES.map((definition, index) => {
    const spot = spreadSpot(random, placed);
    placed.push(spot);
    return makeSite(definition, spot, PLANETS.length + index);
  });

  // Surface speckles for rocky and icy worlds.
  for (const site of [...planets, ...anomalies]) {
    const count = site.kind === 'rock' || site.kind === 'ash' || site.kind === 'ice' ? 9 : 3;
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, Math.PI * 2);
      const reach = random.range(0, site.radius * 0.75);
      site.craters.push({
        x: Math.cos(angle) * reach,
        y: Math.sin(angle) * reach,
        r: random.range(2, site.radius * 0.14),
      });
    }
  }

  // The starfield: three depths, the far ones dimmer, spread over the whole sector.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [260, 150, 70][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: random.range(0, SECTOR.width),
        y: random.range(0, SECTOR.height),
        r: random.range(0.5, 1.1 + layer * 0.5),
        alpha: [0.45, 0.7, 1][layer],
        twinkle: random.range(0, Math.PI * 2),
      });
    }
  }

  // A few soft nebulae, fixed in sector space.
  const nebulae = PALETTE.nebula.map((color, index) => ({
    x: random.range(300, SECTOR.width - 300),
    y: random.range(300, SECTOR.height - 300),
    radius: random.range(420, 720),
    color,
    seed: index * 1.7,
  }));

  return { station, planets, anomalies, stars, nebulae };
}

/** Every site worth reaching, planets first, then anomalies. */
export function allSites(sector) {
  return [...sector.planets, ...sector.anomalies];
}

/** How many sites have been scanned so far. */
export function scannedCount(sector) {
  return allSites(sector).filter((site) => site.scanned).length;
}

/** The nearest unscanned site to a point, or null when the survey is complete. */
export function nearestUnscanned(sector, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of allSites(sector)) {
    if (site.scanned) continue;
    const d = distance(x, y, site.x, site.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}
