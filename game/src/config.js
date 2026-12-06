// Every tuning number, colour and name in Starlight Salvage, in one place.
// The view is a fixed 1280x800 logical canvas; the renderer scales it to the
// window, so no rule below depends on the screen size. The sector the ship
// flies in is much larger than the view, and the camera follows the ship.

export const VIEW = { width: 1280, height: 800 };
export const SECTOR = { width: 3600, height: 2600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One run lasts this long, in seconds: the clock is what makes a route a decision. */
export const RUN_SECONDS = 300;

export const SHIP = {
  radius: 14,
  /** Pixels per second squared of thrust. */
  accel: 300,
  /** Top speed; drift past it is damped back, never clamped hard. */
  maxSpeed: 360,
  /** Fraction of velocity kept each second while coasting: drift you can feel. */
  damping: 0.35,
  /** Fuel burned per second of full thrust. */
  fuelBurn: 4.5,
};

export const FUEL = {
  max: 100,
  start: 100,
  /** Fuel per second while docked at Hearthgate Station. */
  stationRate: 9,
  /** Fuel a scan sweep costs. */
  scanCost: 2,
};

export const SCAN = {
  /** Extra reach beyond a site's radius in which a scan can run. */
  range: 130,
  /** Seconds a scan sweep takes while the ship holds still enough inside range. */
  seconds: 1.4,
};

export const HARVEST = {
  /** Extra reach beyond a site's radius in which a harvest works. */
  range: 70,
};

/** Score weights: a discovery is worth more than cargo, so exploring beats hoarding. */
export const SCORE = {
  perDiscovery: 150,
  perCredit: 1,
  perMineral: 10,
  perArtifact: 200,
  perFuelLeft: 2,
  fullSurveyBonus: 400,
};

export const PALETTE = {
  spaceTop: '#04060f',
  spaceBottom: '#0d1330',
  nebula: ['#3b1d5e', '#0e4a5a', '#5e2a1d', '#1d3a5e'],
  star: '#dfe8ff',
  ship: '#e8f1ff',
  shipAccent: '#ffb347',
  flame: '#ff9a3c',
  flameCore: '#ffe9a8',
  panel: 'rgba(8, 14, 32, 0.82)',
  panelEdge: '#2e4a7a',
  text: '#e8eefc',
  muted: '#93a3c4',
  gold: '#f2c94c',
  fuel: '#4ade80',
  fuelLow: '#f87171',
  danger: '#ff6b5e',
  scanRing: '#7dd3fc',
  navLine: '#f2c94c',
  logNew: '#ffffff',
  logOld: '#8b9bbf',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO_FONT = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/** Original names for the sector's worlds, each with its own flavour line and yield. */
export const PLANETS = [
  {
    name: 'Vermilion Reach',
    kind: 'gas',
    color: '#c96a3b',
    accent: '#f2a65e',
    radius: 92,
    type: 'fuel',
    flavor: 'A bruised gas giant breathing hydrogen. Scoopable, if you are gentle.',
    yield: { fuel: 55, minerals: 0, credits: 0, artifacts: 0 },
  },
  {
    name: 'Tideglass',
    kind: 'ocean',
    color: '#2f7fb8',
    accent: '#7dd3fc',
    radius: 74,
    type: 'garden',
    flavor: 'One unbroken ocean under glassy cloud. The survey buoys are still pinging.',
    yield: { fuel: 0, minerals: 0, credits: 60, artifacts: 0 },
  },
  {
    name: 'Giltspur',
    kind: 'rock',
    color: '#b08d57',
    accent: '#f2c94c',
    radius: 62,
    type: 'mineral',
    flavor: 'Veins of raw ore run open to the sky, like the planet cracked its knuckles.',
    yield: { fuel: 0, minerals: 42, credits: 0, artifacts: 0 },
  },
  {
    name: 'Ember Hollow',
    kind: 'lava',
    color: '#8c2f22',
    accent: '#ff8a5c',
    radius: 68,
    type: 'mineral',
    flavor: 'Lava rivers under a thin black crust. Rich, hot, and in no hurry.',
    yield: { fuel: 0, minerals: 36, credits: 20, artifacts: 0 },
  },
  {
    name: 'Pale Maw',
    kind: 'ice',
    color: '#a8c8d8',
    accent: '#e8f4ff',
    radius: 58,
    type: 'garden',
    flavor: 'A frozen mouth of a world. Something glints under the ice at the pole.',
    yield: { fuel: 0, minerals: 0, credits: 45, artifacts: 0 },
  },
  {
    name: 'Ashen Choir',
    kind: 'ash',
    color: '#6b6f7a',
    accent: '#c9cede',
    radius: 66,
    type: 'artifact',
    flavor: 'Grey dunes that hum when the wind rises. Old machines sleep under them.',
    yield: { fuel: 0, minerals: 0, credits: 0, artifacts: 2 },
  },
];

export const ANOMALIES = [
  {
    name: 'Derelict Ark Kestrel',
    kind: 'wreck',
    color: '#8a93a8',
    accent: '#f2c94c',
    radius: 34,
    flavor: 'A colony ark, dark for forty years. Its manifest is worth more than its hull.',
    yield: { fuel: 0, minerals: 0, credits: 80, artifacts: 1 },
  },
  {
    name: 'The Listening Signal',
    kind: 'signal',
    color: '#7dd3fc',
    accent: '#e8f4ff',
    radius: 26,
    flavor: 'A beacon counting prime numbers into the dark. Somebody built it to be found.',
    yield: { fuel: 0, minerals: 0, credits: 0, artifacts: 2 },
  },
  {
    name: 'Frozen Beacon',
    kind: 'beacon',
    color: '#c9a86a',
    accent: '#ffe9a8',
    radius: 28,
    flavor: 'An old survey buoy iced over mid-sentence. Its last log is still warm.',
    yield: { fuel: 15, minerals: 0, credits: 40, artifacts: 0 },
  },
];

export const STATION = {
  name: 'Hearthgate Station',
  flavor: 'Home. Dock close to refuel — the kettle is always on.',
};
