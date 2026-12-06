// Everything the eye sees: the sector, the ship, the HUD, the log and the
// screens. One canvas, one logical view of 1280x800, scaled to the window.
// All art is drawn with canvas paths and gradients — no images, no fonts
// loaded from anywhere.

import { FONT, FUEL, MONO_FONT, PALETTE, SCAN, SECTOR, VIEW } from './config.js';
import { allSites, scannedCount } from './sector.js';
import { END_STRANDED, END_SURVEYED, END_TIME, runScore } from './survey.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MINIMAP = { x: VIEW.width - 216, y: 16, w: 200, h: 146 };

/** The camera's top-left corner in sector coordinates, following the ship. */
export function cameraFor(ship) {
  const x = Math.max(0, Math.min(SECTOR.width - VIEW.width, ship.x - VIEW.width / 2));
  const y = Math.max(0, Math.min(SECTOR.height - VIEW.height, ship.y - VIEW.height / 2));
  return { x, y };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fitCanvas() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = Math.round(VIEW.width * scale);
    canvas.height = Math.round(VIEW.height * scale);
    canvas.style.width = `${canvas.width}px`;
    canvas.style.height = `${canvas.height}px`;
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  // ---- small drawing helpers ------------------------------------------------

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  function text(string, x, y, size, color, font = FONT, align = 'left', weight = '400') {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(string, x, y);
  }

  /** Wrap `string` to lines of at most `maxChars` characters, on word breaks. */
  function wrap(string, maxChars) {
    const words = string.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > maxChars && line.length > 0) {
        lines.push(line);
        line = word;
      } else {
        line = (line + ' ' + word).trim();
      }
    }
    if (line.length > 0) lines.push(line);
    return lines;
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return `${minutes}:${String(rest).padStart(2, '0')}`;
  }

  // ---- the sector -----------------------------------------------------------

  function drawBackground(camera, now) {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, PALETTE.spaceTop);
    gradient.addColorStop(1, PALETTE.spaceBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    return gradient;
  }

  function drawNebulae(sector, camera) {
    for (const nebula of sector.nebulae) {
      const sx = nebula.x - camera.x;
      const sy = nebula.y - camera.y;
      if (sx < -nebula.radius || sx > VIEW.width + nebula.radius || sy < -nebula.radius || sy > VIEW.height + nebula.radius) continue;
      const gradient = ctx.createRadialGradient(sx, sy, 0, sx, sy, nebula.radius);
      gradient.addColorStop(0, nebula.color + '55');
      gradient.addColorStop(1, nebula.color + '00');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(sx, sy, nebula.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStars(sector, camera, now) {
    for (const star of sector.stars) {
      const sx = star.x - camera.x;
      const sy = star.y - camera.y;
      if (sx < 0 || sx > VIEW.width || sy < 0 || sy > VIEW.height) continue;
      const twinkle = 0.75 + 0.25 * Math.sin(now * 1.5 + star.twinkle);
      ctx.globalAlpha = star.alpha * twinkle;
      ctx.fillStyle = PALETTE.star;
      ctx.beginPath();
      ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSectorEdge(camera) {
    ctx.strokeStyle = 'rgba(120, 150, 220, 0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(-camera.x, -camera.y, SECTOR.width, SECTOR.height);
    ctx.setLineDash([]);
  }

  function drawPlanet(site, camera, now) {
    const sx = site.x - camera.x;
    const sy = site.y - camera.y;
    if (sx < -site.radius - 160 || sx > VIEW.width + site.radius + 160 || sy < -site.radius - 160 || sy > VIEW.height + site.radius + 160) return;
    // Atmosphere glow.
    ctx.save();
    ctx.shadowColor = site.accent;
    ctx.shadowBlur = 24;
    const gradient = ctx.createRadialGradient(sx - site.radius * 0.35, sy - site.radius * 0.35, site.radius * 0.1, sx, sy, site.radius);
    gradient.addColorStop(0, site.accent);
    gradient.addColorStop(0.55, site.color);
    gradient.addColorStop(1, '#0a0d18');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Gas bands.
    if (site.bands > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, site.radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < site.bands; i += 1) {
        const bandY = sy - site.radius + ((i + 0.5) / site.bands) * site.radius * 2;
        ctx.fillRect(sx - site.radius, bandY, site.radius * 2, site.radius * 0.16);
      }
      ctx.restore();
    }
    // Craters and surface marks.
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#000000';
    for (const crater of site.craters) {
      ctx.beginPath();
      ctx.arc(sx + crater.x, sy + crater.y, crater.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // A ring for the gas giant.
    if (site.kind === 'gas') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(242, 166, 94, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, site.radius * 1.55, site.radius * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Name and state under the world.
    text(site.name, sx, sy + site.radius + 22, 15, site.scanned ? PALETTE.text : PALETTE.muted, FONT, 'center', site.scanned ? '700' : '400');
    const tag = site.scanned ? (site.harvested ? 'SURVEYED · HARVESTED' : 'SURVEYED — press H to harvest') : 'UNSURVEYED';
    text(tag, sx, sy + site.radius + 40, 11, site.scanned ? PALETTE.gold : PALETTE.muted, MONO_FONT, 'center');
  }

  function drawAnomaly(site, camera, now) {
    const sx = site.x - camera.x;
    const sy = site.y - camera.y;
    if (sx < -120 || sx > VIEW.width + 120 || sy < -120 || sy > VIEW.height + 120) return;
    const pulse = 0.5 + 0.5 * Math.sin(now * 2.2);
    // Signal rings.
    ctx.strokeStyle = site.accent;
    ctx.globalAlpha = 0.35 + 0.35 * pulse;
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 2; ring += 1) {
      const radius = site.radius + 14 + ((now * 22 + ring * 34) % 68);
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.shadowColor = site.accent;
    ctx.shadowBlur = 18;
    ctx.fillStyle = site.color;
    if (site.kind === 'wreck') {
      // A broken hull: a long spar with a snapped end.
      ctx.translate(sx, sy);
      ctx.rotate(0.5);
      ctx.beginPath();
      ctx.moveTo(-34, -8);
      ctx.lineTo(20, -10);
      ctx.lineTo(34, 0);
      ctx.lineTo(18, 10);
      ctx.lineTo(-30, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.danger;
      ctx.beginPath();
      ctx.arc(26, -2, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Beacon / signal: a diamond with a bright heart.
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-13, -13, 26, 26);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-4, -4, 8, 8);
    }
    ctx.restore();
    text(site.name, sx, sy + site.radius + 34, 15, site.scanned ? PALETTE.text : PALETTE.muted, FONT, 'center', site.scanned ? '700' : '400');
    const tag = site.scanned ? (site.harvested ? 'SURVEYED · HARVESTED' : 'SURVEYED — press H to harvest') : 'ANOMALY — UNSURVEYED';
    text(tag, sx, sy + site.radius + 52, 11, site.scanned ? PALETTE.gold : PALETTE.muted, MONO_FONT, 'center');
  }

  function drawStation(station, camera, now) {
    const sx = station.x - camera.x;
    const sy = station.y - camera.y;
    if (sx < -160 || sx > VIEW.width + 160 || sy < -160 || sy > VIEW.height + 160) return;
    ctx.save();
    ctx.translate(sx, sy);
    // Spinning docking ring.
    ctx.rotate(now * 0.25);
    ctx.strokeStyle = '#c9cede';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, station.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#5a6a8a';
    ctx.lineWidth = 3;
    for (let spoke = 0; spoke < 4; spoke += 1) {
      const angle = (spoke * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * 14, Math.sin(angle) * 14);
      ctx.lineTo(Math.cos(angle) * station.radius, Math.sin(angle) * station.radius);
      ctx.stroke();
    }
    ctx.rotate(-now * 0.25);
    // Hub.
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e4a7a';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    // Blinking beacon.
    const blink = Math.sin(now * 3) > 0;
    ctx.fillStyle = blink ? PALETTE.gold : '#7a6a3a';
    ctx.beginPath();
    ctx.arc(0, -station.radius - 8, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    text(station.name, sx, sy + station.radius + 24, 15, PALETTE.text, FONT, 'center', '700');
    text('DOCK HERE TO REFUEL', sx, sy + station.radius + 42, 11, PALETTE.muted, MONO_FONT, 'center');
  }

  function drawScanEffects(run, sector, ship, camera, now) {
    // The active scan sweep: a shrinking ring and a progress arc.
    if (run.scanning) {
      const site = run.scanning;
      const sx = site.x - camera.x;
      const sy = site.y - camera.y;
      const reach = site.radius + SCAN.range;
      ctx.strokeStyle = PALETTE.scanRing;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(sx, sy, reach, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(sx, sy, reach + 6, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
      ctx.stroke();
      text(`SCANNING ${Math.round(site.scanProgress * 100)}%`, sx, sy - reach - 12, 13, PALETTE.scanRing, MONO_FONT, 'center', '700');
    }
    // A faint ring around the nearest unscanned site in reach, hinting where to scan.
    const near = nearestUnscannedInRange(ship, sector);
    if (near && !run.scanning) {
      const sx = near.x - camera.x;
      const sy = near.y - camera.y;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(sx, sy, near.radius + SCAN.range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /** The nearest unscanned site whose scan ring the ship is already inside. */
  function nearestUnscannedInRange(ship, sector) {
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

  function drawShip(ship, camera, now) {
    // Exhaust puffs.
    for (const puff of ship.exhaust) {
      ctx.globalAlpha = Math.max(0, puff.life * 1.6);
      ctx.fillStyle = PALETTE.flame;
      ctx.beginPath();
      ctx.arc(puff.x - camera.x, puff.y - camera.y, 3 + puff.life * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const sx = ship.x - camera.x;
    const sy = ship.y - camera.y;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    // Engine flame, flickering with time.
    if (ship.thrusting) {
      const flicker = 16 + Math.sin(now * 40) * 5 + Math.random() * 4;
      ctx.fillStyle = PALETTE.flame;
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(-12 - flicker, 0);
      ctx.lineTo(-12, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.flameCore;
      ctx.beginPath();
      ctx.moveTo(-12, -3);
      ctx.lineTo(-12 - flicker * 0.55, 0);
      ctx.lineTo(-12, 3);
      ctx.closePath();
      ctx.fill();
    }
    // The dart itself: a swept hull with a bright cockpit.
    ctx.shadowColor = '#7dd3fc';
    ctx.shadowBlur = 12;
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-10, -13);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 13);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.shipAccent;
    ctx.beginPath();
    ctx.arc(7, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Nav target: a dashed course line and a pulsing marker.
    if (ship.navTarget) {
      const tx = ship.navTarget.x - camera.x;
      const ty = ship.navTarget.y - camera.y;
      ctx.strokeStyle = PALETTE.navLine;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      const pulse = 6 + Math.sin(now * 5) * 2;
      ctx.beginPath();
      ctx.arc(tx, ty, pulse + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tx - 8, ty);
      ctx.lineTo(tx + 8, ty);
      ctx.moveTo(tx, ty - 8);
      ctx.lineTo(tx, ty + 8);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // ---- the HUD --------------------------------------------------------------

  function drawHud(run, sector, ship, now) {
    // Top-left: fuel and cargo.
    panel(16, 16, 268, 108);
    text('FUEL', 30, 40, 12, PALETTE.muted, MONO_FONT, 'left', '700');
    const fuelFraction = ship.fuel / FUEL.max;
    const fuelColor = fuelFraction < 0.25 ? PALETTE.fuelLow : PALETTE.fuel;
    ctx.fillStyle = '#1a2438';
    ctx.beginPath();
    ctx.roundRect(30, 48, 240, 16, 4);
    ctx.fill();
    ctx.fillStyle = fuelColor;
    ctx.beginPath();
    ctx.roundRect(30, 48, Math.max(4, 240 * fuelFraction), 16, 4);
    ctx.fill();
    text(`${Math.round(ship.fuel)}`, 274, 62, 14, fuelColor, MONO_FONT, 'right', '700');
    text(`CREDITS  ${run.credits}`, 30, 88, 14, PALETTE.gold, MONO_FONT);
    text(`MINERALS ${run.minerals}   ARTIFACTS ${run.artifacts}`, 30, 110, 14, PALETTE.text, MONO_FONT);

    // Top-centre: the clock and the survey count.
    const discoveries = scannedCount(sector);
    const total = allSites(sector).length;
    text(formatTime(run.timeLeft), VIEW.width / 2, 44, 30, run.timeLeft < 30 ? PALETTE.danger : PALETTE.text, MONO_FONT, 'center', '700');
    text(`SURVEYED ${discoveries}/${total}`, VIEW.width / 2, 66, 13, PALETTE.muted, MONO_FONT, 'center');

    // Discovery toast, fading.
    if (run.toast && run.toastTime > 0) {
      ctx.globalAlpha = Math.min(1, run.toastTime);
      text(run.toast, VIEW.width / 2, 128, 17, PALETTE.gold, FONT, 'center', '700');
      ctx.globalAlpha = 1;
    }

    drawMinimap(sector, ship);
    drawLog(run);
    drawHint(run, sector, ship);
  }

  function drawMinimap(sector, ship) {
    panel(MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h);
    text('SECTOR MAP', MINIMAP.x + 10, MINIMAP.y + 16, 11, PALETTE.muted, MONO_FONT, 'left', '700');
    const mapTop = MINIMAP.y + 22;
    const mapHeight = MINIMAP.h - 30;
    const scaleX = MINIMAP.w / SECTOR.width;
    const scaleY = mapHeight / SECTOR.height;
    const dot = (x, y) => ({ x: MINIMAP.x + x * scaleX, y: mapTop + y * scaleY });
    // Viewport rectangle.
    const camera = cameraFor(ship);
    ctx.strokeStyle = 'rgba(232, 238, 252, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      MINIMAP.x + camera.x * scaleX,
      mapTop + camera.y * scaleY,
      VIEW.width * scaleX,
      VIEW.height * scaleY,
    );
    // Station.
    const station = dot(sector.station.x, sector.station.y);
    ctx.fillStyle = '#e8eefc';
    ctx.fillRect(station.x - 3, station.y - 3, 6, 6);
    // Sites: hollow when unscanned, filled once surveyed.
    for (const site of allSites(sector)) {
      const p = dot(site.x, site.y);
      if (site.scanned) {
        ctx.fillStyle = site.accent;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = site.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // The ship.
    const me = dot(ship.x, ship.y);
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.translate(me.x, me.y);
    ctx.rotate(ship.angle);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLog(run) {
    if (run.log.length === 0) return;
    // Wrap every entry, then show the last few wrapped lines.
    const wrapped = [];
    for (const entry of run.log) {
      for (const line of wrap(entry, 62)) wrapped.push(line);
    }
    const shown = wrapped.slice(-5);
    const height = 30 + shown.length * 17;
    panel(16, VIEW.height - height - 16, 560, height);
    text('DISCOVERY LOG', 30, VIEW.height - height + 4, 11, PALETTE.muted, MONO_FONT, 'left', '700');
    shown.forEach((line, index) => {
      const isNew = index === shown.length - 1;
      text(line, 30, VIEW.height - height + 26 + index * 17, 13, isNew ? PALETTE.logNew : PALETTE.logOld, MONO_FONT);
    });
  }

  function drawHint(run, sector, ship) {
    let hint = 'WASD / arrows — thrust    ·    Click a world to set course    ·    E — scan    ·    H — harvest    ·    P — pause';
    const docked = Math.hypot(ship.x - sector.station.x, ship.y - sector.station.y) < sector.station.radius + 80;
    if (docked && ship.fuel < FUEL.max) hint = 'Docked at Hearthgate — refuelling…';
    else if (ship.fuel < 20) hint = 'FUEL LOW — get to Hearthgate Station or a fuel world (Vermilion Reach).';
    else if (run.scanning) hint = 'Hold position — scan sweep running…';
    text(hint, VIEW.width - 16, VIEW.height - 24, 13, PALETTE.muted, FONT, 'right');
  }

  // ---- the screens ----------------------------------------------------------

  function drawTitle(sector, now) {
    // A slow drift over the sector behind the title, framed so the station
    // sits low and clear of the title text.
    const camera = {
      x: sector.station.x - 300 + Math.cos(now * 0.05) * 60,
      y: sector.station.y - 660 + Math.sin(now * 0.04) * 40,
    };
    drawBackground(camera, now);
    drawNebulae(sector, camera);
    drawStars(sector, camera, now);
    for (const site of sector.planets) drawPlanet(site, camera, now);
    for (const site of sector.anomalies) drawAnomaly(site, camera, now);
    drawStation(sector.station, camera, now);
    ctx.fillStyle = 'rgba(4, 6, 15, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('STARLIGHT SALVAGE', VIEW.width / 2, 250, 64, PALETTE.text, FONT, 'center', '800');
    text('A survey run across a seeded star sector', VIEW.width / 2, 292, 20, PALETTE.gold, FONT, 'center');
    text('Fly the survey ship. Scan nine worlds and anomalies. Harvest what they hold.', VIEW.width / 2, 340, 17, PALETTE.text, FONT, 'center');
    text('Fuel burns while you thrust — plan your route, dock at Hearthgate to refuel,', VIEW.width / 2, 368, 17, PALETTE.text, FONT, 'center');
    text('and finish the survey before the 5:00 clock runs out.', VIEW.width / 2, 396, 17, PALETTE.text, FONT, 'center');
    text('WASD / ARROWS thrust      CLICK a world to fly there      E scan      H harvest      P pause', VIEW.width / 2, 452, 15, PALETTE.muted, MONO_FONT, 'center');
    const blink = Math.sin(now * 3) > -0.2;
    if (blink) text('— PRESS SPACE OR CLICK TO LAUNCH —', VIEW.width / 2, 520, 18, PALETTE.gold, MONO_FONT, 'center', '700');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 6, 15, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10, 48, PALETTE.text, FONT, 'center', '800');
    text('Press P or Space to keep flying', VIEW.width / 2, VIEW.height / 2 + 34, 16, PALETTE.muted, FONT, 'center');
  }

  function drawOver(run, sector, ship) {
    ctx.fillStyle = 'rgba(4, 6, 15, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const title =
      run.overReason === END_SURVEYED ? 'SECTOR FULLY SURVEYED' : run.overReason === END_STRANDED ? 'STRANDED IN THE DARK' : 'SURVEY COMPLETE';
    const subtitle =
      run.overReason === END_SURVEYED
        ? 'Every world and anomaly in the sector, found and logged. The cartographers salute you.'
        : run.overReason === END_STRANDED
          ? 'The tank ran dry far from home. Hearthgate will send a tug — eventually.'
          : 'The clock ran out. Whatever you found is yours to keep.';
    const discoveries = scannedCount(sector);
    const total = allSites(sector).length;
    const score = runScore(run, sector, ship.fuel);
    const panelW = 620;
    const panelH = 430;
    const px = (VIEW.width - panelW) / 2;
    const py = (VIEW.height - panelH) / 2;
    panel(px, py, panelW, panelH);
    text(title, VIEW.width / 2, py + 58, 34, PALETTE.gold, FONT, 'center', '800');
    text(subtitle, VIEW.width / 2, py + 90, 15, PALETTE.muted, FONT, 'center');
    const rows = [
      ['Worlds surveyed', `${discoveries} / ${total}`],
      ['Credits earned', `${run.credits}`],
      ['Minerals hauled', `${run.minerals}`],
      ['Artifacts recovered', `${run.artifacts}`],
      ['Fuel remaining', `${Math.round(ship.fuel)}`],
      ['Time left', formatTime(run.timeLeft)],
    ];
    rows.forEach(([label, value], index) => {
      const y = py + 140 + index * 30;
      text(label, px + 60, y, 16, PALETTE.text, FONT);
      text(value, px + panelW - 60, y, 16, PALETTE.gold, MONO_FONT, 'right', '700');
    });
    text('SCORE', VIEW.width / 2, py + 352, 14, PALETTE.muted, MONO_FONT, 'center', '700');
    text(`${score}`, VIEW.width / 2, py + 394, 44, PALETTE.text, MONO_FONT, 'center', '800');
    text('Press R to fly again', VIEW.width / 2, py + panelH - 18, 14, PALETTE.muted, FONT, 'center');
  }

  // ---- the one public draw --------------------------------------------------

  /**
   * Paint one frame. `view` is { sector, ship, run, screen, score, now }:
   * the world, the ship, the run's numbers, which screen is up, and seconds
   * since boot for animation.
   */
  function draw(view) {
    const { sector, ship, run, screen, now } = view;
    const scale = canvas.width / VIEW.width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (screen === SCREEN_TITLE) {
      drawTitle(sector, now);
      return;
    }
    const camera = cameraFor(ship);
    drawBackground(camera, now);
    drawNebulae(sector, camera);
    drawStars(sector, camera, now);
    drawSectorEdge(camera);
    for (const site of sector.planets) drawPlanet(site, camera, now);
    for (const site of sector.anomalies) drawAnomaly(site, camera, now);
    drawStation(sector.station, camera, now);
    drawScanEffects(run, sector, ship, camera, now);
    drawShip(ship, camera, now);
    drawHud(run, sector, ship, now);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawOver(run, sector, ship);
  }

  return { draw, fitCanvas };
}

