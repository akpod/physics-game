// Smart Signals — AI-based adaptive traffic light simulator (engine v2: Addis-style traffic)
// Runs in the browser (window.SmartSignals) and in Node (module.exports) for testing.
//
// Model summary
//  • 4-arm junction, 2 inbound + 2 outbound lanes per arm (3.5 m lanes), right-hand traffic.
//  • Movements: left / through / right on curved paths (cubic Bézier through the junction box).
//  • Vehicle mix typical for Addis Ababa: cars, minibus taxis, Bajaj three-wheelers, city buses,
//    Isuzu trucks, motorbikes (+ ambulances). Each type has its own size, speed, acceleration.
//  • Drivers differ: desired speed, time headway, reaction (start-up) delay.
//  • Car-following: Intelligent Driver Model (IDM). Slower speed in turns (lateral acceleration).
//  • Pedestrians cross on zebra crossings when they judge the gap safe; vehicles yield to them.
//  • Signals: four phases of movements that never cross (N–S straight, N–S left, E–W straight, E–W left),
//    each GREEN → YELLOW → ALL-RED. Pedestrians get a walk signal alongside parallel straight traffic.
//  • The AI sees only noisy detections from a simulated camera + YOLO-style detector
//    (misses, occlusion behind big vehicles, class confusion, false alarms, worse at night/in rain).
(function (root) {
  'use strict';

  // ---------- Random numbers (seeded) ----------
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = 0, v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- Geometry ----------
  const DIRS = ['N', 'E', 'S', 'W'];   // approach = where vehicles come FROM (clockwise order)
  const NAMES = { N: 'North', E: 'East', S: 'South', W: 'West' };
  const LANE_W = 3.5;
  const HALF_ROAD = 2 * LANE_W;        // 7 m: centre line to kerb
  const BOX = HALF_ROAD;               // junction box half-size
  const CW_NEAR = 7.6, CW_FAR = 11;    // zebra crossing between these distances from the centre
  const STOP_DIST = 12.2;              // stop line distance from the centre
  const APPROACH = 160;                // simulated road before the stop line (m)
  const EXIT = 90;                     // simulated road after the junction (m)
  const CAMERA_RANGE = 80;

  // heading (unit vector in the x–z ground plane; x = east, z = south) of vehicles coming FROM dir
  const FWD = { N: [0, 1], S: [0, -1], E: [-1, 0], W: [1, 0] };
  const right = f => [-f[1], f[0]];
  const left = f => [f[1], -f[0]];
  const legOfHeading = f => (f[1] === 1 ? 'S' : f[1] === -1 ? 'N' : f[0] === 1 ? 'E' : 'W'); // arm a vehicle drives INTO
  const laneOffset = i => LANE_W / 2 + LANE_W * i;  // lane 0 = inner (next to the centre line), 1 = outer

  // ---------- Signal phases: movements that never cross run together ----------
  // Lane 0 (inner) = left turns only, lane 1 (outer) = straight + right.
  const PHASES = [
    { key: 'NS_T', name: 'North–South straight', short: 'N–S ↑', groups: ['N1', 'S1'] },
    { key: 'NS_L', name: 'North–South left',     short: 'N–S ↰', groups: ['N0', 'S0'] },
    { key: 'EW_T', name: 'East–West straight',   short: 'E–W ↑', groups: ['E1', 'W1'] },
    { key: 'EW_L', name: 'East–West left',       short: 'E–W ↰', groups: ['E0', 'W0'] },
  ];
  const PHASE_BY_KEY = Object.fromEntries(PHASES.map(p => [p.key, p]));
  const PHASE_OF = {};
  for (const p of PHASES) for (const g of p.groups) PHASE_OF[g] = p.key;
  const GROUPS = Object.keys(PHASE_OF);

  // ---------- Vehicle types (Addis Ababa mix) ----------
  const TYPES = {
    car:       { label: 'Car',          len: 4.5,  wid: 1.8,  hgt: 1.5,  v0: 13.9, a: 1.6, b: 2.6, share: 0.38, people: 1.6, pcu: 1,   yolo: 'car' },
    minibus:   { label: 'Minibus taxi', len: 5.3,  wid: 1.9,  hgt: 2.3,  v0: 13.0, a: 1.3, b: 2.4, share: 0.24, people: 11,  pcu: 1.5, yolo: 'car' },
    bajaj:     { label: 'Bajaj',        len: 2.7,  wid: 1.3,  hgt: 1.75, v0: 10.5, a: 1.4, b: 2.2, share: 0.12, people: 2.5, pcu: 0.6, yolo: 'motorcycle' },
    bus:       { label: 'City bus',     len: 12.0, wid: 2.55, hgt: 3.2,  v0: 11.5, a: 0.9, b: 2.0, share: 0.06, people: 55,  pcu: 3,   yolo: 'bus' },
    truck:     { label: 'Isuzu truck',  len: 7.5,  wid: 2.3,  hgt: 3.0,  v0: 11.0, a: 0.9, b: 2.0, share: 0.08, people: 1.3, pcu: 2.5, yolo: 'truck' },
    moto:      { label: 'Motorbike',    len: 2.0,  wid: 0.8,  hgt: 1.5,  v0: 14.5, a: 2.2, b: 3.0, share: 0.12, people: 1.2, pcu: 0.4, yolo: 'motorcycle' },
    ambulance: { label: 'Ambulance',    len: 5.6,  wid: 2.0,  hgt: 2.6,  v0: 16.7, a: 2.0, b: 3.0, share: 0,    people: 2,   pcu: 1.5, yolo: 'truck' },
  };
  const TYPE_KEYS = Object.keys(TYPES).filter(k => TYPES[k].share > 0);

  // ---------- Default settings ----------
  const DEFAULTS = {
    A: 10, B: 1,            // score = vehicles × A + longest wait × B
    minGreen: 5, maxGreen: 30, maxWait: 150, switchMargin: 15, gapZone: 30,
    pcuWeighting: false,    // count a bus as 3 cars, a motorbike as 0.4 …
    clearQueue: true,       // keep green until the whole queue on that road has gone…
    clearFactor: 2,         // …but never longer than clearFactor × maxGreen (2 × 30 s = 60 s)
    fairness: true,         // watch the other roads while clearing: switch early if one piles up or waits too long
    pileLimit: 16,          // vehicles: a pile this big on another road can interrupt the clearing…
    pileRatio: 2,           // …if it is at least this many times bigger than what is left to clear here
    pileMinGreen: 15,       // …and the current road has had at least this much green (s)
    pressureMargin: 0,      // points: while clearing, give way early if another phase's score is this much higher (0 = off)
    yellow: 3, allRed: 2,
    fixedGreen: 28,         // fixed-timer green for each straight phase
    fixedLeft: 12,          // fixed-timer green for each left-turn phase (cycle = 2×28 + 2×12 + 4×5 = 100 s)
    lighting: 'day',        // day | dusk | night
    weather: 'clear',       // clear | rain
    confThreshold: 0.5,
    flows: { N: 360, E: 360, S: 360, W: 360 },   // vehicles per hour on each approach
    turns: { left: 0.2, right: 0.18 },          // share of turning vehicles (rest go straight)
    pedestrians: 120,       // pedestrians per hour per crossing
    pedObey: 0.8,           // share of pedestrians who wait for the walk signal (the rest jaywalk when they see a gap)
    ambulancePerHour: 0,
    emergency: true,
  };

  const SCENARIOS = {
    light:    { name: 'Light traffic',     flows: { N: 180, E: 180, S: 180, W: 180 } },
    heavyOne: { name: 'Heavy on one road', flows: { N: 560, E: 180, S: 220, W: 180 } },
    balanced: { name: 'Balanced (busy)',   flows: { N: 360, E: 360, S: 360, W: 360 } },
  };

  const LIGHTING = {
    day:   { name: 'Daylight',          detect: 0.97, fp: 0.01,  conf: 0.9 },
    dusk:  { name: 'Dusk',              detect: 0.94, fp: 0.02,  conf: 0.84 },
    night: { name: 'Bad light / night', detect: 0.86, fp: 0.04,  conf: 0.74 },
  };
  const WEATHER = {
    clear: { name: 'Clear', detect: 1,    conf: 0,     speed: 1,    headway: 1 },
    rain:  { name: 'Rain',  detect: 0.93, conf: -0.04, speed: 0.85, headway: 1.25 },
  };

  // ---------- Paths: straight approach → Bézier through the box → straight exit ----------
  function makePath(dir, lane, move) {
    const f = FWD[dir], r = right(f);
    const off = laneOffset(lane);
    let fx = f, exitLane = lane;
    if (move === 'left') { fx = left(f); exitLane = 0; }
    if (move === 'right') { fx = right(f); exitLane = 1; }
    const rx = right(fx), offOut = laneOffset(exitLane);
    const P0 = [-f[0] * (STOP_DIST + APPROACH) + r[0] * off, -f[1] * (STOP_DIST + APPROACH) + r[1] * off];
    const E = [-f[0] * BOX + r[0] * off, -f[1] * BOX + r[1] * off];
    const X = [fx[0] * BOX + rx[0] * offOut, fx[1] * BOX + rx[1] * offOut];
    const L1 = APPROACH + STOP_DIST - BOX;
    const k = move === 'through' ? 2 * BOX / 3 : move === 'left' ? 3.5 : 2.6;
    const C1 = [E[0] + f[0] * k, E[1] + f[1] * k], C2 = [X[0] - fx[0] * k, X[1] - fx[1] * k];
    const N = 48, pts = [], lens = [0];
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t;
      const x = u * u * u * E[0] + 3 * u * u * t * C1[0] + 3 * u * t * t * C2[0] + t * t * t * X[0];
      const z = u * u * u * E[1] + 3 * u * u * t * C1[1] + 3 * u * t * t * C2[1] + t * t * t * X[1];
      pts.push([x, z]);
      if (i) lens.push(lens[i - 1] + Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]));
    }
    const L2 = lens[N];
    let maxK = 0;
    for (let i = 1; i < N; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]), h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let dh = Math.abs(h2 - h1); if (dh > Math.PI) dh = 2 * Math.PI - dh;
      maxK = Math.max(maxK, dh / Math.max(1e-6, (lens[i + 1] - lens[i - 1]) / 2));
    }
    // turning speed from a comfortable lateral acceleration (≈ 2.2 m/s²)
    const vTurn = move === 'through' ? 99 : clamp(Math.sqrt(2.2 / Math.max(maxK, 1e-6)), 3, 9);
    return {
      dir, lane, move, exitLeg: legOfHeading(fx), exitLane,
      sStop: APPROACH, sBoxIn: L1, sBoxOut: L1 + L2, length: L1 + L2 + EXIT, vTurn,
      pos(s) {
        if (s <= L1) return { x: P0[0] + f[0] * s, z: P0[1] + f[1] * s, hx: f[0], hz: f[1] };
        if (s >= L1 + L2) { const d = s - L1 - L2; return { x: X[0] + fx[0] * d, z: X[1] + fx[1] * d, hx: fx[0], hz: fx[1] }; }
        const d = s - L1;
        let i = 1; while (i < N && lens[i] < d) i++;
        const t = (d - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]);
        const a = pts[i - 1], b = pts[i];
        const hx = b[0] - a[0], hz = b[1] - a[1], hl = Math.hypot(hx, hz) || 1;
        return { x: a[0] + hx * t, z: a[1] + hz * t, hx: hx / hl, hz: hz / hl };
      },
    };
  }
  const PATHS = {};
  for (const d of DIRS) for (const lane of [0, 1]) for (const mv of ['left', 'through', 'right']) {
    if ((mv === 'left' && lane === 1) || (mv === 'right' && lane === 0)) continue;
    PATHS[`${d}${lane}${mv}`] = makePath(d, lane, mv);
  }
  const pathFor = (d, lane, mv) => PATHS[`${d}${lane}${mv}`];

  // ---------- Zebra crossings (one per arm, across all four lanes) ----------
  const CROSSINGS = {};
  for (const d of DIRS) {
    const f = FWD[d], r = right(f), mid = -(CW_NEAR + CW_FAR) / 2;
    CROSSINGS[d] = {
      dir: d, centre: [f[0] * mid, f[1] * mid], across: r, along: f, halfWidth: (CW_FAR - CW_NEAR) / 2,
      local(x, z) { const dx = x - this.centre[0], dz = z - this.centre[1]; return { u: dx * r[0] + dz * r[1], w: dx * f[0] + dz * f[1] }; },
      world(u, w) { return [this.centre[0] + r[0] * u + f[0] * w, this.centre[1] + r[1] * u + f[1] * w]; },
    };
  }
  for (const p of Object.values(PATHS)) {
    p.crossings = [];
    for (const d of DIRS) {
      const cw = CROSSINGS[d];
      let inside = false, s0 = 0, uSum = 0, n = 0;
      for (let s = 0; s <= p.length; s += 0.25) {
        const q = p.pos(s), lc = cw.local(q.x, q.z);
        const isIn = Math.abs(lc.w) <= cw.halfWidth && Math.abs(lc.u) <= HALF_ROAD + 0.5;
        if (isIn && !inside) { inside = true; s0 = s; uSum = 0; n = 0; }
        if (isIn) { uSum += lc.u; n++; }
        if (!isIn && inside) { inside = false; p.crossings.push({ dir: d, s0, s1: s, u: uSum / n }); }
      }
    }
  }

  // ---------- Traffic generator (identical for both controllers with the same seed) ----------
  function ArrivalStream(seed, settings) {
    const r = rng(seed * 9973 + 7);
    const next = {}, nextPed = {};
    const rate = d => Math.max(1e-6, settings.flows[d] / 3600);
    const pedRate = () => Math.max(1e-6, settings.pedestrians / 3600);
    for (const d of DIRS) { next[d] = -Math.log(1 - r()) / rate(d); nextPed[d] = -Math.log(1 - r()) / pedRate(); }
    let nextAmb = settings.ambulancePerHour > 0 ? -Math.log(1 - r()) * 3600 / settings.ambulancePerHour : Infinity;
    let ambDir = 0;
    const pickType = () => { const x = r(); let acc = 0; for (const k of TYPE_KEYS) { acc += TYPES[k].share; if (x < acc) return k; } return 'car'; };
    const pickMove = () => { const x = r(); return x < settings.turns.left ? 'left' : x < settings.turns.left + settings.turns.right ? 'right' : 'through'; };
    const driver = () => ({ speedF: clamp(1 + gauss(r) * 0.08, 0.8, 1.2), headway: clamp(1.25 + gauss(r) * 0.25, 0.8, 1.9), react: clamp(0.8 + gauss(r) * 0.3, 0.3, 1.6) });
    return {
      take(t, dt) {
        const out = [];
        for (const d of DIRS) {
          while (next[d] <= t + dt) {
            out.push({ kind: 'veh', dir: d, type: pickType(), move: pickMove(), drv: driver(), laneRoll: r(), paint: r() });
            next[d] += -Math.log(1 - r()) / rate(d);
          }
          while (nextPed[d] <= t + dt) {
            out.push({ kind: 'ped', dir: d, side: r() < 0.5 ? -1 : 1, speed: clamp(1.3 + gauss(r) * 0.2, 0.8, 1.8), gap: clamp(4 + gauss(r) * 1.5, 1.8, 7), look: r(), paint: r(), obey: r() < settings.pedObey });
            nextPed[d] += -Math.log(1 - r()) / pedRate();
          }
        }
        if (nextAmb <= t + dt) {
          out.push({ kind: 'veh', dir: DIRS[ambDir++ % 4], type: 'ambulance', move: 'through', drv: { speedF: 1, headway: 0.9, react: 0.4 }, laneRoll: 0.2, paint: 0 });
          nextAmb += -Math.log(1 - r()) * 3600 / Math.max(1e-6, settings.ambulancePerHour);
        }
        return out;
      },
    };
  }

  // ---------- Simulated camera + YOLO-style detector ----------
  function Detector(seed, settings) {
    const r = rng(seed * 31337 + 11);
    const history = { N: [], E: [], S: [], W: [] };
    const laneHist = { N0: [], N1: [], E0: [], E1: [], S0: [], S1: [], W0: [], W1: [] };
    const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    return {
      frame(sim, dir) {
        const L = LIGHTING[settings.lighting] || LIGHTING.day;
        const Wt = WEATHER[settings.weather] || WEATHER.clear;
        const visible = sim.vehicles.filter(v => v.dir === dir && !v.passed && v.path.sStop - v.s <= CAMERA_RANGE);
        visible.sort((a, b) => b.s - a.s); // nearest to the camera first
        const boxes = [];
        visible.forEach((v, i) => {
          const T = TYPES[v.type];
          const d = Math.max(0, v.path.sStop - v.s);
          let occ = 0; // tall vehicles closer to the camera hide the ones behind them
          for (let j = 0; j < i; j++) {
            const o = visible[j], OT = TYPES[o.type];
            if (OT.hgt < 2.2) continue;
            occ = Math.max(occ, o.lane === v.lane ? (T.hgt < OT.hgt ? 0.3 : 0.15) : 0.08);
          }
          const small = T.len < 3 ? 0.88 : 1;
          const p = L.detect * Wt.detect * small * (1 - 0.2 * (d / CAMERA_RANGE)) * (1 - occ);
          if (r() < p) {
            const conf = clamp(L.conf + Wt.conf - 0.12 * (d / CAMERA_RANGE) - occ * 0.3 + gauss(r) * 0.06, 0.05, 0.99);
            let cls = T.yolo;
            if (v.type === 'minibus') cls = r() < 0.45 ? 'bus' : 'car';
            if (v.type === 'bajaj') cls = r() < 0.55 ? 'motorcycle' : 'car';
            if (v.type === 'truck' && r() < 0.15) cls = 'bus';
            if (v.type === 'ambulance') cls = r() < 0.93 ? 'ambulance' : 'truck';
            boxes.push({ id: v.id, d, conf, cls });
          }
        });
        if (r() < L.fp * 3) boxes.push({ id: null, d: r() * CAMERA_RANGE, lane: r() < 0.5 ? 0 : 1, conf: 0.4 + r() * 0.3, cls: 'car', ghost: true });
        const kept = boxes.filter(b => b.conf >= settings.confThreshold);
        const weight = b => (settings.pcuWeighting && b.id != null && sim.byId.get(b.id)) ? TYPES[sim.byId.get(b.id).type].pcu : 1;
        const h = history[dir];
        h.push(kept.reduce((n, b) => n + weight(b), 0));
        if (h.length > 3) h.shift();
        const count = [...h].sort((a, b) => a - b)[Math.floor(h.length / 2)];
        const laneOf = b => b.id != null ? sim.byId.get(b.id)?.lane ?? 1 : b.lane;
        const lanes = [0, 1].map(l => {
          const kb = kept.filter(b => laneOf(b) === l);
          // a detection only counts once it is seen in most of the last 3 frames (kills one-frame ghosts)
          const lh = laneHist[dir + l];
          lh.push(kb.reduce((n, b) => n + weight(b), 0));
          if (lh.length > 3) lh.shift();
          return {
            count: median(lh),
            queued: kb.filter(b => b.id != null && (sim.byId.get(b.id)?.v ?? 99) < 3).length,
            near: kb.filter(b => b.d <= settings.gapZone).length,
            ambulance: kb.some(b => b.cls === 'ambulance'),
          };
        });
        return {
          dir, lanes, trueCount: visible.length, count, boxes, kept,
          near: kept.filter(b => b.d <= settings.gapZone).length,
          // vehicles in the queue: stopped or crawling (the camera tracks each box between frames to get its speed)
          queued: kept.filter(b => b.id != null && (sim.byId.get(b.id)?.v ?? 99) < 3).length,
          ambulance: kept.some(b => b.cls === 'ambulance'),
        };
      },
    };
  }

  // ---------- Controllers ----------
  function FixedController(settings) {
    return {
      kind: 'fixed',
      decide(sim) {
        const i = PHASES.findIndex(p => p.key === sim.greenPhase);
        const len = sim.greenPhase.endsWith('_L') ? settings.fixedLeft : settings.fixedGreen;
        if (sim.phase === 'GREEN' && sim.phaseTime >= len) return { switch: true, next: PHASES[(i + 1) % PHASES.length].key, reason: 'timer' };
        return { switch: false };
      },
    };
  }

  // The AI only uses what the cameras report (per lane): vehicles counted, how many are queued,
  // how many are close to the stop line, and whether an ambulance is coming.
  function AIController(settings) {
    const waitTimer = {}, emptyFor = {};
    for (const g of GROUPS) { waitTimer[g] = 0; emptyFor[g] = 0; }
    let clearFor = 0;
    let last = null;
    const deadline = () => Math.max(10, settings.maxWait - (settings.yellow + settings.allRed) * 2 - settings.minGreen);
    return {
      kind: 'ai', waitTimer,
      get last() { return last; },
      decide(sim, dt) {
        const det = sim.detections;
        if (!det) return { switch: false };
        const G = g => det[g[0]].lanes[+g[1]];
        for (const g of GROUPS) {
          const isGreen = sim.phase === 'GREEN' && PHASE_OF[g] === sim.greenPhase;
          emptyFor[g] = G(g).count === 0 ? emptyFor[g] + dt : 0;
          if (isGreen || emptyFor[g] >= 6) waitTimer[g] = 0; else waitTimer[g] += dt;
        }
        // priority score per phase = vehicles × A + longest wait × B
        const score = {}, count = {}, queued = {}, near = {}, wait = {}, amb = {};
        for (const p of PHASES) {
          count[p.key] = p.groups.reduce((n, g) => n + G(g).count, 0);
          queued[p.key] = p.groups.reduce((n, g) => n + G(g).queued, 0);
          near[p.key] = p.groups.reduce((n, g) => n + G(g).near, 0);
          wait[p.key] = Math.max(...p.groups.map(g => waitTimer[g]));
          amb[p.key] = p.groups.some(g => G(g).ambulance);
          score[p.key] = count[p.key] * settings.A + wait[p.key] * settings.B;
        }
        const cur = sim.greenPhase;
        const others = PHASES.map(p => p.key).filter(k => k !== cur);
        const waiting = others.filter(k => count[k] > 0 || p_recent(k));
        function p_recent(k) { return PHASE_BY_KEY[k].groups.some(g => waitTimer[g] > 0 && emptyFor[g] < 6); }
        const best = waiting.slice().sort((a, b) => score[b] - score[a])[0];
        clearFor = sim.phase === 'GREEN' && queued[cur] === 0 ? clearFor + dt : 0;
        const queueLeft = clearFor < 2;
        let decision = { switch: false, reason: '' };
        if (sim.phase === 'GREEN') {
          const t = sim.phaseTime;
          const ambOther = settings.emergency ? others.find(k => amb[k]) : null;
          const overdue = waiting.filter(k => wait[k] >= deadline()).sort((a, b) => wait[b] - wait[a])[0];
          const pile = t >= settings.pileMinGreen ? waiting.filter(k => count[k] >= settings.pileLimit && count[k] >= settings.pileRatio * Math.max(1, queued[cur])).sort((a, b) => score[b] - score[a])[0] : null;
          const name = k => PHASE_BY_KEY[k].name;
          if (ambOther && !(settings.emergency && amb[cur])) decision = { switch: true, next: ambOther, reason: 'emergency vehicle' };
          else if (t < settings.minGreen) decision = { switch: false, reason: 'minimum green' };
          else if (settings.emergency && amb[cur]) decision = { switch: false, reason: 'emergency vehicle passing' };
          else if (overdue && (settings.fairness || !settings.clearQueue)) decision = { switch: true, next: overdue, reason: 'maximum wait reached' };
          else if (settings.clearQueue) {
            if (!best) decision = { switch: false, reason: 'no one else is waiting' };
            else if (!queueLeft) decision = { switch: true, next: best, reason: 'queue cleared' };
            else if (settings.pressureMargin > 0 && score[best] > score[cur] + settings.pressureMargin && t >= settings.pileMinGreen) decision = { switch: true, next: best, reason: `${PHASE_BY_KEY[best].name} needs it more (score ${Math.round(score[best])} vs ${Math.round(score[cur])})` };
            else if (t >= settings.maxGreen * settings.clearFactor) decision = { switch: true, next: best, reason: `long-green limit (${Math.round(settings.maxGreen * settings.clearFactor)} s) reached` };
            else if (settings.fairness && pile) decision = { switch: true, next: pile, reason: `${name(pile)} is piling up (${Math.round(count[pile])} vehicles)` };
            else decision = { switch: false, reason: `clearing the whole queue (${queued[cur]} still waiting)` };
          }
          else if (best && t >= settings.maxGreen) decision = { switch: true, next: best, reason: 'maximum green' };
          else if (best && count[cur] === 0) decision = { switch: true, next: best, reason: 'road is empty' };
          else if (near[cur] > 0) decision = { switch: false, reason: 'still clearing the queue' };
          else if (best && score[best] > score[cur] + settings.switchMargin) decision = { switch: true, next: best, reason: 'higher score' };
        }
        last = { score, count, queued, wait, reason: decision.reason, best };
        return decision;
      },
    };
  }

  // ---------- Simulation ----------
  function Simulation(opts) {
    const base = opts.settings || {};
    const settings = JSON.parse(JSON.stringify(Object.assign({}, DEFAULTS, base)));
    settings.flows = Object.assign({}, DEFAULTS.flows, base.flows || {});
    settings.turns = Object.assign({}, DEFAULTS.turns, base.turns || {});
    const seed = opts.seed || 1;
    const sim = {
      settings, t: 0, vehicles: [], peds: [], byId: new Map(), lanes: {},
      phase: 'GREEN', greenPhase: 'NS_T', phaseTime: 0, nextGreen: null,
      detections: null, detectEvery: 0.5, _detClock: 0, nextId: 1, log: [], warmup: opts.warmup || 0,
      stats: { served: 0, totalWait: 0, people: 0, peopleWait: 0, maxWait: 0, conflicts: 0, redRunning: 0,
        detErr: 0, detTrue: 0, ambulanceWaits: [], waitsByDir: { N: [], E: [], S: [], W: [] }, switches: 0,
        pedServed: 0, pedWait: 0, maxPedWait: 0, maxRoadWait: 0 },
      roadWait: Object.fromEntries(GROUPS.map(g => [g, 0])),
      lastCross: Object.fromEntries(GROUPS.map(g => [g, -99])), // seen by the stop-line camera
    };
    for (const d of DIRS) for (const l of [0, 1]) sim.lanes[`${d}${l}`] = [];
    const arrivals = ArrivalStream(seed, settings);
    const detector = Detector(seed, settings);
    const controller = opts.controller === 'fixed' ? FixedController(settings) : AIController(settings);
    sim.controller = controller;

    // light for one lane of one approach (lane 1 = straight/right, lane 0 = left-turn lane)
    sim.walkFor = d => sim.phase === 'GREEN' && sim.greenPhase === ((d === 'N' || d === 'S') ? 'EW_T' : 'NS_T');
    sim.lightFor = (d, lane = 1) => (PHASE_OF[d + lane] !== sim.greenPhase || sim.phase === 'ALL_RED') ? 'red' : sim.phase === 'GREEN' ? 'green' : 'yellow';

    function spawnVehicle(a) {
      const T = TYPES[a.type];
      const lane = a.move === 'left' ? 0 : 1; // dedicated left-turn lane
      const list = sim.lanes[`${a.dir}${lane}`];
      const last = list[list.length - 1];
      const entry = last ? Math.min(0, last.s - last.len - 2.5) : 0;
      const W = WEATHER[settings.weather] || WEATHER.clear;
      const v0 = T.v0 * W.speed * a.drv.speedF;
      const v = {
        id: sim.nextId++, dir: a.dir, lane, type: a.type, move: a.move, paint: a.paint || 0,
        path: pathFor(a.dir, lane, a.move), len: T.len,
        s: entry, v: Math.min(v0, last ? last.v : 99) * 0.95, v0, aMax: T.a, b: T.b, T: a.drv.headway * W.headway,
        react: a.drv.react, reactLeft: 0, started: false,
        accel: 0, wait: 0, born: sim.t, passed: false, committed: false, braking: false, done: false,
      };
      list.push(v); sim.vehicles.push(v); sim.byId.set(v.id, v);
      return v;
    }

    function spawnPed(a) {
      const cw = CROSSINGS[a.dir];
      if (sim.peds.filter(p => p.dir === a.dir && p.state === 'waiting').length > 14) return; // kerb is full
      sim.peds.push({ id: sim.nextId++, dir: a.dir, cw, side: a.side, u: a.side * (HALF_ROAD + 1.4), w: (a.look - 0.5) * 2 * (cw.halfWidth - 0.4),
        speed: a.speed, gap: a.gap, obey: a.obey, state: 'waiting', wait: 0, born: sim.t, paint: a.paint || 0 });
    }

    // Is it safe to step onto crossing `dir`? No moving vehicle will reach it within `need` seconds.
    function crossingClear(dir, need) {
      for (const v of sim.vehicles) {
        for (const c of v.path.crossings) {
          if (c.dir !== dir || v.s > c.s1) continue;
          if (v.s >= c.s0 - 1.5) return false;                         // on or right at the crossing
          if (!v.passed && c.s0 > v.path.sStop && v.holding && v.v < 3) continue; // stopped at a red light
          if (v.v < 1 && c.s0 - v.s < 25) return false;   // queue about to move off (green) — don't step out
          if ((c.s0 - v.s) / Math.max(v.v, 0.5) < need) return false;
        }
      }
      return true;
    }

    function stepPeds(dt) {
      for (const p of sim.peds) {
        if (p.state === 'waiting') {
          p.wait += dt;
          if (p.obey) {
            // walk signal: crossing the north/south arm is allowed while east–west traffic goes straight, and vice versa
            if (sim.walkFor(p.dir) && crossingClear(p.dir, 1.5)) p.state = 'crossing';
          } else {
            const need = Math.max(1.8, p.gap - p.wait / 30); // impatient jaywalkers accept smaller gaps
            if (crossingClear(p.dir, need)) p.state = 'crossing';
          }
        } else if (p.state === 'crossing') {
          p.u -= p.side * p.speed * dt;
          if (-p.side * p.u > HALF_ROAD + 1.4) {
            p.state = 'done';
            if (sim.t >= sim.warmup) { sim.stats.pedServed++; sim.stats.pedWait += p.wait; sim.stats.maxPedWait = Math.max(sim.stats.maxPedWait, p.wait); }
          }
        }
      }
      sim.peds = sim.peds.filter(p => p.state !== 'done');
    }

    // a movement may only enter when no vehicle from a different phase is still inside the junction
    const boxBusyFor = ph => sim.vehicles.some(o => PHASE_OF[o.dir + o.lane] !== ph && o.passed && o.s - o.len < o.path.sBoxOut + 1);

    function stepVehicles(dt) {
      const busy = {}, light = {};
      for (const g of GROUPS) { busy[g] = boxBusyFor(PHASE_OF[g]); light[g] = sim.lightFor(g[0], +g[1]); }
      for (const key in sim.lanes) {
        const list = sim.lanes[key];
        for (let i = 0; i < list.length; i++) {
          const v = list[i], P = v.path;
          // the vehicle ahead in our lane only counts as leader while we still share the road with it
          let lead = list[i - 1];
          if (lead && v.s > P.sBoxIn - 2 && lead.path !== P) lead = null;
          let gap = Infinity, dv = 0;
          if (lead) { gap = lead.s - lead.len - v.s; dv = v.v - lead.v; }
          // after the junction: also follow vehicles from other lanes that merged into our exit lane
          if (v.s > P.sBoxIn) {
            const vAfter = v.s - P.sBoxOut;
            for (const o of sim.vehicles) {
              if (o === v || o === lead || o.path.exitLeg !== P.exitLeg || o.path.exitLane !== P.exitLane || o.s < o.path.sBoxIn) continue;
              const oAfter = o.s - o.path.sBoxOut;
              if (oAfter > vAfter && oAfter - o.len - vAfter < gap) { gap = oAfter - o.len - vAfter; dv = v.v - o.v; }
            }
          }
          const obstacle = sObs => { const g = sObs - v.s; if (g < gap) { gap = Math.max(0.01, g); dv = v.v; } };
          v.holding = false;
          if (!v.passed) {
            const dist = P.sStop - v.s, L = light[v.dir + v.lane];
            if (L === 'yellow' && !v.committed && dist <= (v.v * v.v) / (2 * v.b) + 1) v.committed = true; // can't stop safely → goes
            let stop = L !== 'green' && !v.committed;
            if (busy[v.dir + v.lane] && dist > (v.v * v.v) / (2 * 6)) stop = true; // never enter while cross traffic is still inside
            if (stop) obstacle(P.sStop);
            v.holding = stop;
          }
          for (const c of P.crossings) { // yield to pedestrians on a crossing ahead
            if (v.s > c.s0 - 0.2 || c.s0 - v.s > 40) continue;
            if (sim.peds.some(p => p.dir === c.dir && p.state === 'crossing' && Math.abs(p.u - c.u) < 3.2)) obstacle(c.s0 - 0.8);
          }
          let v0 = v.v0; // slow down for turns
          if (P.vTurn < 99) {
            if (v.s < P.sBoxIn) v0 = Math.min(v0, Math.sqrt(P.vTurn * P.vTurn + 2 * 1.2 * (P.sBoxIn - v.s)));
            else if (v.s < P.sBoxOut) v0 = Math.min(v0, P.vTurn);
          }
          const sStar = 2 + Math.max(0, v.v * v.T + (v.v * dv) / (2 * Math.sqrt(v.aMax * v.b)));
          let acc = v.aMax * (1 - Math.pow(v.v / v0, 4) - Math.pow(sStar / Math.max(gap, 0.01), 2));
          acc = Math.max(-9, acc);
          // start-up reaction delay: a stopped driver needs a moment before moving off
          if (v.v < 0.3 && acc > 0) {
            if (!v.started) { v.reactLeft = v.react; v.started = true; }
            if (v.reactLeft > 0) { v.reactLeft -= dt; acc = 0; }
          } else if (v.v < 0.05) v.started = false;
          v.accel = acc;
          v.braking = acc < -0.6 || (v.v < 0.3 && acc <= 0);
          v.v = Math.max(0, v.v + acc * dt);
          v.s += v.v * dt;
          if (lead && v.s > lead.s - lead.len - 0.6) { v.s = lead.s - lead.len - 0.6; v.v = Math.min(v.v, lead.v); }
          if (v.holding && v.s > P.sStop - 0.05) { v.s = P.sStop - 0.05; v.v = 0; }
          if (!v.passed) {
            if (v.v < 1) v.wait += dt;
            if (v.s >= P.sStop) {
              v.passed = true;
              sim.lastCross[v.dir + v.lane] = sim.t;
              if (light[v.dir + v.lane] === 'red' && !v.committed) sim.stats.redRunning++;
              if (sim.t >= sim.warmup) {
                const st = sim.stats, T = TYPES[v.type];
                st.served++; st.totalWait += v.wait; st.people += T.people; st.peopleWait += v.wait * T.people;
                st.waitsByDir[v.dir].push(v.wait);
                if (v.wait > st.maxWait) st.maxWait = v.wait;
                if (v.type === 'ambulance') st.ambulanceWaits.push(v.wait);
              }
            }
          }
          if (v.s > P.length) v.done = true;
        }
      }
      if (sim.vehicles.some(v => v.done)) {
        for (const v of sim.vehicles) if (v.done) sim.byId.delete(v.id);
        for (const key in sim.lanes) if (sim.lanes[key].some(v => v.done)) sim.lanes[key] = sim.lanes[key].filter(v => !v.done);
        sim.vehicles = sim.vehicles.filter(v => !v.done);
      }
    }

    // Safety monitor: vehicles from two different approaches inside the junction box at the same time.
    function checkConflicts() {
      const inBox = new Set();
      for (const v of sim.vehicles) if (v.s > v.path.sBoxIn + 0.5 && v.s - v.len < v.path.sBoxOut - 0.5) inBox.add(PHASE_OF[v.dir + v.lane]);
      if (inBox.size > 1) sim.stats.conflicts++;
    }

    function stepPhase(dt) {
      sim.phaseTime += dt;
      if (sim.phase === 'GREEN') {
        const dec = controller.decide(sim, dt);
        if (dec.switch) {
          sim.phase = 'YELLOW'; sim.phaseTime = 0; sim.nextGreen = dec.next; sim.lastReason = dec.reason;
          sim.log.push({ t: sim.t, text: `${PHASE_BY_KEY[sim.greenPhase].name} → yellow (${dec.reason})` });
        }
      } else {
        if (controller.kind === 'ai') controller.decide(sim, dt);
        if (sim.phase === 'YELLOW' && sim.phaseTime >= settings.yellow) { sim.phase = 'ALL_RED'; sim.phaseTime = 0; }
        else if (sim.phase === 'ALL_RED' && sim.phaseTime >= settings.allRed) {
          sim.greenPhase = sim.nextGreen || PHASES[(PHASES.findIndex(p => p.key === sim.greenPhase) + 1) % PHASES.length].key;
          sim.phase = 'GREEN'; sim.phaseTime = 0; sim.stats.switches++;
          for (const v of sim.vehicles) if (!v.passed) v.committed = false;
          sim.log.push({ t: sim.t, text: `${PHASE_BY_KEY[sim.greenPhase].name} → green` });
        }
      }
      if (sim.log.length > 60) sim.log.splice(0, sim.log.length - 60);
    }

    sim.step = function (dt) {
      for (const a of arrivals.take(sim.t, dt)) a.kind === 'veh' ? spawnVehicle(a) : spawnPed(a);
      sim._detClock += dt;
      if (!sim.detections || sim._detClock >= sim.detectEvery) {
        sim._detClock = 0;
        const det = {};
        for (const d of DIRS) det[d] = detector.frame(sim, d);
        sim.detections = det;
        if (sim.t >= sim.warmup && !settings.pcuWeighting) for (const d of DIRS) if (det[d].trueCount > 0) {
          sim.stats.detErr += Math.abs(det[d].count - det[d].trueCount); sim.stats.detTrue += det[d].trueCount;
        }
      }
      stepPhase(dt);
      stepPeds(dt);
      stepVehicles(dt);
      checkConflicts();
      // how long has each road had stopped vehicles while its light is not green? (fairness check)
      for (const g of GROUPS) {
        const queued = sim.lanes[g].some(v => !v.passed && v.v < 1);
        if (sim.lightFor(g[0], +g[1]) === 'green' || !queued) sim.roadWait[g] = 0;
        else { sim.roadWait[g] += dt; if (sim.t >= sim.warmup) sim.stats.maxRoadWait = Math.max(sim.stats.maxRoadWait, sim.roadWait[g]); }
      }
      sim.t += dt;
    };
    sim.run = function (seconds, dt = 0.1) { const n = Math.round(seconds / dt); for (let i = 0; i < n; i++) sim.step(dt); return sim; };

    sim.metrics = function () {
      const st = sim.stats, minutes = Math.max(1e-9, (sim.t - sim.warmup) / 60);
      const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
      return {
        avgWait: st.served ? st.totalWait / st.served : 0,
        avgPersonWait: st.people ? st.peopleWait / st.people : 0,
        maxWait: st.maxWait, maxRoadWait: st.maxRoadWait, throughput: st.served / minutes, served: st.served,
        stillWaiting: sim.vehicles.filter(v => !v.passed).length,
        detectionAccuracy: st.detTrue ? Math.max(0, 1 - st.detErr / st.detTrue) : 1,
        conflicts: st.conflicts, redRunning: st.redRunning,
        ambulanceAvgWait: st.ambulanceWaits.length ? avg(st.ambulanceWaits) : null,
        pedAvgWait: st.pedServed ? st.pedWait / st.pedServed : 0,
        switches: st.switches,
        avgWaitByDir: Object.fromEntries(DIRS.map(d => [d, avg(st.waitsByDir[d])])),
      };
    };
    sim.addAmbulance = dir => spawnVehicle({ dir, type: 'ambulance', move: 'through', drv: { speedF: 1, headway: 0.9, react: 0.4 }, laneRoll: 0.2 });
    return sim;
  }

  // ---------- Experiment runner ----------
  function runExperiment({ scenario, settings = {}, seeds = [1, 2, 3], minutes = 30, warmup = 180 }) {
    const flows = SCENARIOS[scenario] ? SCENARIOS[scenario].flows : settings.flows;
    const out = {};
    for (const kind of ['fixed', 'ai']) {
      const runs = seeds.map(seed => Simulation({ controller: kind, seed, warmup, settings: Object.assign({}, settings, { flows }) }).run(warmup + minutes * 60).metrics());
      const mean = k => runs.reduce((a, r) => a + (r[k] ?? 0), 0) / runs.length;
      out[kind] = { maxRoadWait: Math.max(...runs.map(r => r.maxRoadWait)), avgWait: mean('avgWait'), avgPersonWait: mean('avgPersonWait'), maxWait: Math.max(...runs.map(r => r.maxWait)),
        throughput: mean('throughput'), detectionAccuracy: mean('detectionAccuracy'), pedAvgWait: mean('pedAvgWait'),
        conflicts: runs.reduce((a, r) => a + r.conflicts, 0), redRunning: runs.reduce((a, r) => a + r.redRunning, 0),
        stillWaiting: mean('stillWaiting'), runs };
    }
    out.improvement = out.fixed.avgWait > 0 ? 1 - out.ai.avgWait / out.fixed.avgWait : 0;
    return out;
  }

  const api = { PHASES, PHASE_OF, GROUPS, Simulation, runExperiment, SCENARIOS, LIGHTING, WEATHER, DEFAULTS, DIRS, NAMES, TYPES, PATHS, CROSSINGS,
    LANE_W, HALF_ROAD, BOX, CW_NEAR, CW_FAR, STOP_DIST, APPROACH, EXIT, CAMERA_RANGE, FWD, right, laneOffset, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SmartSignals = api;
})(typeof window !== 'undefined' ? window : globalThis);
