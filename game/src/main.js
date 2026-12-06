// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the sector. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createSector } from './sector.js';
import { createShip, stepShip } from './ship.js';
import { createRun, stepRun } from './survey.js';
import { ACTION_CONFIRM, ACTION_HARVEST, ACTION_PAUSE, createInput } from './input.js';
import { cameraFor, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

/** The live game state, exposed for play-testing as window.__salvage. */
const game = {
  sector: null,
  ship: null,
  run: null,
  screen: SCREEN_TITLE,
};
window.__salvage = game;

function newRun() {
  game.sector = createSector(createRandom(seed));
  game.ship = createShip(game.sector.station.x + 130, game.sector.station.y);
  game.run = createRun();
}

newRun();

function runShot(name) {
  try {
    const scene = stageShot(name, game.sector, game.ship, game.run);
    game.screen = scene.screen;
    let painted = 0;
    function paint() {
      renderer.draw({ sector: game.sector, ship: game.ship, run: game.run, screen: game.screen, now: performance.now() / 1000 });
      painted += 1;
      if (painted < 2) requestAnimationFrame(paint);
      else window.__shotReady = true;
    }
    requestAnimationFrame(paint);
  } catch (err) {
    window.__shotError = String(err && err.message ? err.message : err);
  }
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  /** A harvest press queued by handleActions, consumed by the next step. */
  let harvestQueued = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    newRun();
    accumulator = 0;
    game.screen = SCREEN_PLAY;
    announce('Flying. Survey nine sites before the clock runs out.');
  }

  function endGame() {
    game.screen = SCREEN_OVER;
    announce('Survey over.');
  }

  /** A click in logical view coordinates: a site becomes the nav target, open space a waypoint. */
  function handleClick(click) {
    if (!click) return;
    if (game.screen === SCREEN_TITLE) {
      startGame();
      return;
    }
    if (game.screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (game.screen !== SCREEN_PLAY) return;
    const camera = cameraFor(game.ship);
    const worldX = click.x + camera.x;
    const worldY = click.y + camera.y;
    let targetSite = null;
    let bestDistance = Infinity;
    for (const site of [...game.sector.planets, ...game.sector.anomalies]) {
      const d = Math.hypot(worldX - site.x, worldY - site.y);
      if (d < site.radius + 46 && d < bestDistance) {
        bestDistance = d;
        targetSite = site;
      }
    }
    if (targetSite) {
      game.ship.navTarget = { x: targetSite.x, y: targetSite.y, site: targetSite };
      announce(`Course set for ${targetSite.name}.`);
    } else {
      game.ship.navTarget = { x: worldX, y: worldY, site: null };
    }
  }

  /** The scan/harvest the ship's nav target asks for on arrival, if any. */
  function navActions() {
    const target = game.ship.navTarget;
    if (!target || !target.site) return { scan: false, harvest: false, autoScan: false };
    const site = target.site;
    const distance = Math.hypot(game.ship.x - site.x, game.ship.y - site.y) - site.radius;
    if (!site.scanned && distance < 130) return { scan: false, harvest: false, autoScan: true };
    if (site.scanned && !site.harvested && distance < 70) return { scan: false, harvest: true, autoScan: false };
    return { scan: false, harvest: false, autoScan: false };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_HARVEST) harvestQueued = true;
    if (actions & ACTION_CONFIRM && (game.screen === SCREEN_TITLE || game.screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && game.screen === SCREEN_PLAY) {
      game.screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && game.screen === SCREEN_PAUSED) {
      game.screen = SCREEN_PLAY;
      announce('Flying.');
    }
    handleClick(input.takeClick());
  }

  function step() {
    if (game.screen === SCREEN_TITLE) return;
    const nav = navActions();
    const manual = input.thrust();
    stepShip(game.ship, manual, STEP);
    const actions = {
      scan: input.scanHeld() || nav.scan,
      harvest: harvestQueued || nav.harvest,
      autoScan: nav.autoScan,
    };
    harvestQueued = false;
    stepRun(game.run, game.ship, game.sector, actions, STEP);
    if (game.run.over && game.screen === SCREEN_PLAY) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (game.screen === SCREEN_PLAY) {
      while (accumulator >= STEP && game.screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw({ sector: game.sector, ship: game.ship, run: game.run, screen: game.screen, now: now / 1000 });
  }

  // R restarts from the results screen; leaving the tab pauses a running game.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && game.screen === SCREEN_OVER) startGame();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.screen === SCREEN_PLAY) {
      game.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Salvage. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
