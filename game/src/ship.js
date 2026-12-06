// The survey ship: a dart with real inertia. Thrust accelerates it, coasting
// keeps it drifting, and the nose follows the direction of travel. A mouse
// click sets a nav target the ship steers itself toward; manual thrust always
// wins over the autopilot, and reaching the target clears it.

import { FUEL, SECTOR, SHIP } from './config.js';

/** A fresh ship, parked just off the home station, nose up. */
export function createShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    flame: 0,
    fuel: FUEL.start,
    /** { x, y, site } or null: where a click told the ship to go. */
    navTarget: null,
    /** Exhaust particles, newest last; each is { x, y, vx, vy, life }. */
    exhaust: [],
  };
}

/** Steer toward a point: the thrust vector that closes the distance and brakes in time. */
function steerToward(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < 24) {
    // On the mark: brake to a stop first, only then call it arrived, so the
    // ship settles at the point instead of coasting straight through it.
    if (speed < 40) return { x: 0, y: 0, arrived: true };
    const brake = { x: -ship.vx / speed, y: -ship.vy / speed };
    const strength = Math.min(1, speed / 200);
    return { x: brake.x * strength, y: brake.y * strength, arrived: false };
  }
  // Desired speed grows with distance, capped at the ship's top speed.
  const want = Math.min(SHIP.maxSpeed * 0.85, dist * 1.4);
  const wantVx = (dx / dist) * want;
  const wantVy = (dy / dist) * want;
  const ax = (wantVx - ship.vx) / SHIP.maxSpeed;
  const ay = (wantVy - ship.vy) / SHIP.maxSpeed;
  const len = Math.hypot(ax, ay);
  if (len <= 1) return { x: ax, y: ay, arrived: false };
  return { x: ax / len, y: ay / len, arrived: false };
}

/**
 * Where the ship actually aims when its nav target is a site: a hover point
 * just off the world's surface, on the side the ship is coming from — close
 * enough to scan and harvest, far enough not to fly into the planet.
 */
function aimPoint(ship) {
  const target = ship.navTarget;
  if (!target.site) return { x: target.x, y: target.y };
  const dx = ship.x - target.site.x;
  const dy = ship.y - target.site.y;
  const d = Math.hypot(dx, dy) || 1;
  const hover = target.site.radius + 50;
  return { x: target.site.x + (dx / d) * hover, y: target.site.y + (dy / d) * hover };
}

/**
 * Advance the ship one step. `manual` is the keyboard thrust vector { x, y }
 * (each component -1..1); when it is idle and a nav target is set, the ship
 * steers itself. Returns true while the engine is burning.
 */
export function stepShip(ship, manual, dt) {
  let tx = manual.x;
  let ty = manual.y;
  // Grabbing the stick cancels the autopilot; otherwise the ship steers
  // itself toward its nav target.
  if ((tx !== 0 || ty !== 0) && ship.navTarget) ship.navTarget = null;
  if ((tx === 0 && ty === 0) && ship.navTarget) {
    const aim = aimPoint(ship);
    const steer = steerToward(ship, aim.x, aim.y);
    if (steer.arrived) {
      const site = ship.navTarget.site;
      // A site target stays engaged while the site still needs scanning or
      // harvesting, so the ship holds station there instead of drifting off.
      if (!site || (site.scanned && site.harvested)) ship.navTarget = null;
    } else {
      tx = steer.x;
      ty = steer.y;
    }
  }
  const magnitude = Math.hypot(tx, ty);
  const burning = magnitude > 0.05 && ship.fuel > 0;
  if (burning) {
    const nx = tx / (magnitude || 1);
    const ny = ty / (magnitude || 1);
    ship.vx += nx * SHIP.accel * dt * Math.min(1, magnitude);
    ship.vy += ny * SHIP.accel * dt * Math.min(1, magnitude);
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt * Math.min(1, magnitude));
  }
  // Coasting drag: a gentle exponential decay, so drift fades instead of stopping dead.
  const drag = Math.exp(-SHIP.damping * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The sector has soft walls: bounce off them, losing a little speed.
  if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > SECTOR.width - SHIP.radius) { ship.x = SECTOR.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > SECTOR.height - SHIP.radius) { ship.y = SECTOR.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.5; }
  // The nose follows the velocity once the ship is really moving.
  if (speed > 40) ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.thrusting = burning;
  ship.flame = burning ? 1 : Math.max(0, ship.flame - dt * 6);
  // Exhaust: a puff each step while burning, fading over half a second.
  if (burning) {
    const backX = ship.x - Math.cos(ship.angle) * SHIP.radius;
    const backY = ship.y - Math.sin(ship.angle) * SHIP.radius;
    ship.exhaust.push({
      x: backX,
      y: backY,
      vx: -Math.cos(ship.angle) * 60 + (Math.random() - 0.5) * 40,
      vy: -Math.sin(ship.angle) * 60 + (Math.random() - 0.5) * 40,
      life: 0.5,
    });
  }
  for (let i = ship.exhaust.length - 1; i >= 0; i -= 1) {
    const puff = ship.exhaust[i];
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.life -= dt;
    if (puff.life <= 0) ship.exhaust.splice(i, 1);
  }
  if (ship.exhaust.length > 90) ship.exhaust.splice(0, ship.exhaust.length - 90);
  return burning;
}
