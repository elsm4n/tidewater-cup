// Tidewater Cup: every tuning number, colour and name in one place.
// The whole game is drawn in a fixed 1280x720 logical space that the renderer scales to the window.
window.TC = window.TC || {};
TC.cfg = {
  W: 1280, H: 720,
  // Pitch rectangle (walled street pitch: the ball rebounds off the boards, play never stops for throw-ins).
  L: 70, R: 1210, T: 96, B: 676, CX: 640, CY: 386,
  GH: 72,        // half the goal mouth
  GD: 30,        // goal depth
  BAR: 46,       // crossbar height (ball height units)
  STEP: 1 / 60,
  HALF: 75,      // seconds of play per half
  GOLDEN: 40,    // seconds of golden-goal extra time when level at full time
  RUN: 172, SPRINT: 228,
  TEAMS: [
    { name: 'HARBOR KITES', short: 'KIT', shirt: '#29b6f6', trim: '#ffffff', dark: '#0b6fa3', keeper: '#ffd54f' },
    { name: 'EMBER FOXES', short: 'FOX', shirt: '#ff7043', trim: '#3a1a10', dark: '#b23c17', keeper: '#b388ff' },
  ],
  // Home spots as fractions of the pitch for the side attacking right; the other side is mirrored.
  FORMATION: [
    { role: 'G', x: 0.02, y: 0.5 },
    { role: 'D', x: 0.2, y: 0.27 },
    { role: 'D', x: 0.2, y: 0.73 },
    { role: 'M', x: 0.42, y: 0.3 },
    { role: 'M', x: 0.42, y: 0.7 },
    { role: 'F', x: 0.64, y: 0.5 },
  ],
  DIFFICULTY: [
    { name: 'CASUAL', speed: 0.86, err: 96, range: 300, gk: 150, tackle: 0.35 },
    { name: 'PRO', speed: 0.96, err: 60, range: 330, gk: 185, tackle: 0.5 },
    { name: 'LEGEND', speed: 1.04, err: 34, range: 360, gk: 215, tackle: 0.62 },
  ],
  DEMO: { name: 'DEMO', speed: 1, err: 50, range: 340, gk: 150, tackle: 0.5 },
  FONT: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  DISPLAY: 'Impact, "Arial Black", "Segoe UI Black", system-ui, sans-serif',
  BEST_KEY: 'tidewater-cup.record',
};

/** A small seeded generator (mulberry32): the same seed always plays the same match. */
TC.rng = function (seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
