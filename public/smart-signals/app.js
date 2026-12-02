import { createView } from './view3d.js';

const SS = window.SmartSignals;
const { DIRS, NAMES, TYPES, PHASES, SCENARIOS, LIGHTING, WEATHER, HALF_ROAD, STOP_DIST, CW_NEAR, CW_FAR, FWD, right } = SS;
const $ = id => document.getElementById(id);
const fmt = (x, d = 1) => (x == null || !isFinite(x)) ? '—' : x.toFixed(d);
const fmtT = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ---------------- settings ----------------
const settings = JSON.parse(JSON.stringify(SS.DEFAULTS));
settings.flows = { ...SCENARIOS.balanced.flows };

const FLOW_SLIDERS = DIRS.map(d => ({ key: d, label: `${NAMES[d]} (vehicles/h)`, min: 0, max: 900, step: 20, get: () => settings.flows[d], set: v => { settings.flows[d] = v; } }));
const MIX_SLIDERS = [
  { key: 'left', label: 'Turning left (%)', min: 0, max: 50, step: 1, get: () => Math.round(settings.turns.left * 100), set: v => { settings.turns.left = v / 100; } },
  { key: 'right', label: 'Turning right (%)', min: 0, max: 50, step: 1, get: () => Math.round(settings.turns.right * 100), set: v => { settings.turns.right = v / 100; } },
  { key: 'pedestrians', label: 'Pedestrians per crossing (/h)', min: 0, max: 400, step: 10, get: () => settings.pedestrians, set: v => { settings.pedestrians = v; } },
];
const AI_SLIDERS = [
  { key: 'A', label: 'A — points per waiting vehicle', min: 1, max: 30, step: 1 },
  { key: 'B', label: 'B — points per second of wait', min: 0, max: 5, step: 0.5 },
  { key: 'minGreen', label: 'Minimum green (s)', min: 5, max: 30, step: 1 },
  { key: 'maxGreen', label: 'Maximum green (s)', min: 15, max: 90, step: 5 },
  { key: 'maxWait', label: 'Maximum wait for a road (s)', min: 40, max: 180, step: 5 },
  { key: 'switchMargin', label: 'Switch margin (points)', min: 0, max: 40, step: 1 },
].map(s => ({ ...s, get: () => settings[s.key], set: v => { settings[s.key] = v; } }));
const RUN_SLIDERS = [
  { key: 'fixedGreen', label: 'Fixed timer: straight phases (s)', min: 10, max: 60, step: 1, get: () => settings.fixedGreen, set: v => { settings.fixedGreen = v; } },
  { key: 'fixedLeft', label: 'Fixed timer: left-turn phases (s)', min: 5, max: 40, step: 1, get: () => settings.fixedLeft, set: v => { settings.fixedLeft = v; } },
  { key: 'yellow', label: 'Yellow time (s)', min: 3, max: 6, step: 0.5, get: () => settings.yellow, set: v => { settings.yellow = v; } },
];
function sliders(el, list, restart) {
  el.innerHTML = list.map(s => `<div class="ctl"><label for="s-${s.key}">${s.label}</label><output id="s-${s.key}-o">${s.get()}</output>
    <input type="range" id="s-${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${s.get()}"></div>`).join('');
  for (const s of list) $(`s-${s.key}`).addEventListener('input', e => {
    s.set(+e.target.value); $(`s-${s.key}-o`).textContent = e.target.value;
    if (restart) restartSoon(); else pushSettings();
    if (list === FLOW_SLIDERS) $('scenario').value = 'custom';
    updateFormula();
  });
}
sliders($('flows'), FLOW_SLIDERS, false);
sliders($('mix'), MIX_SLIDERS, false);
sliders($('aiset'), AI_SLIDERS, false);
sliders($('runset'), RUN_SLIDERS, false);

// ---------------- simulations ----------------
let seed = 7, sims = {}, paused = false, speed = 2, shown = 'ai';
function newSims() {
  seed = (seed * 7919 + 13) % 100000 || 1;
  sims.fixed = SS.Simulation({ controller: 'fixed', seed, settings });
  sims.ai = SS.Simulation({ controller: 'ai', seed, settings });
  view && view.setSim(sims[shown]);
}
function pushSettings() {
  for (const k of ['fixed', 'ai']) {
    const st = sims[k].settings;
    Object.assign(st, JSON.parse(JSON.stringify({ ...settings, flows: undefined, turns: undefined })));
    Object.assign(st.flows, settings.flows); Object.assign(st.turns, settings.turns);
  }
}
let restartTimer = null;
function restartSoon() { clearTimeout(restartTimer); restartTimer = setTimeout(newSims, 300); }
function updateFormula() { $('formula').textContent = `score = vehicles × ${settings.A} + longest wait × ${settings.B}`; }
updateFormula();

$('scenario').addEventListener('change', e => {
  const sc = SCENARIOS[e.target.value]; if (!sc) return;
  Object.assign(settings.flows, sc.flows);
  for (const s of FLOW_SLIDERS) { $(`s-${s.key}`).value = s.get(); $(`s-${s.key}-o`).textContent = s.get(); }
  newSims();
});
function envChanged() {
  settings.lighting = $('lighting').value; settings.weather = $('weather').value;
  pushSettings(); view && view.setEnvironment(settings.lighting, settings.weather);
}
$('lighting').addEventListener('change', envChanged);
$('weather').addEventListener('change', envChanged);
$('emergency').addEventListener('change', e => { settings.emergency = e.target.checked; pushSettings(); });
$('clearq').addEventListener('change', e => { settings.clearQueue = e.target.checked; pushSettings(); syncLimits(); });
$('fair').addEventListener('change', e => { settings.fairness = e.target.checked; pushSettings(); });
const CLEAR_SLIDERS = [
  { key: 'clearFactor', label: 'Long-green limit (× maximum green)', min: 1, max: 4, step: 0.5 },
  { key: 'pileLimit', label: 'Pile-up alarm on another road (vehicles)', min: 4, max: 30, step: 1 },
].map(s => ({ ...s, get: () => settings[s.key], set: v => { settings[s.key] = v; syncLimits(); } }));
sliders($('clearset'), CLEAR_SLIDERS, false);
function syncLimits() { $('capText').textContent = `${settings.clearFactor}× maximum green = ${Math.round(settings.clearFactor * settings.maxGreen)} s`; }
syncLimits();
$('s-maxGreen').addEventListener('input', syncLimits);
$('pcu').addEventListener('change', e => { settings.pcuWeighting = e.target.checked; pushSettings(); });
$('speed').addEventListener('input', e => { speed = +e.target.value; $('speed-o').textContent = speed + '×'; });
$('pause').addEventListener('click', () => { paused = !paused; $('pause').textContent = paused ? 'Play' : 'Pause'; });
$('reset').addEventListener('click', newSims);
$('amb').addEventListener('click', () => { const d = $('amb-dir').value; sims.fixed.addAmbulance(d); sims.ai.addAmbulance(d); });
$('quality').addEventListener('change', e => view && view.setQuality(e.target.value));
for (const b of document.querySelectorAll('[data-show]')) b.addEventListener('click', () => {
  shown = b.dataset.show; view.setSim(sims[shown]);
  for (const x of document.querySelectorAll('[data-show]')) x.setAttribute('aria-pressed', x === b);
});
for (const b of document.querySelectorAll('[data-cam]')) b.addEventListener('click', () => {
  view.setPreset(b.dataset.cam);
  for (const x of document.querySelectorAll('[data-cam]')) x.setAttribute('aria-pressed', x === b);
});

// ---------------- 3D view ----------------
let view = null;
try {
  view = createView($('stage'));
} catch (e) {
  console.error(e);
  $('stage-wrap').innerHTML = `<p class="warn" style="padding:20px">3D view could not start on this device (${String(e.message || e).replace(/[<>&]/g, '')}). The simulation still runs — see the maps below.</p>`;
}
newSims();
if (view) { view.setEnvironment(settings.lighting, settings.weather); view.setPreset('overview'); }

// ---------------- 2D maps (fixed vs AI side by side) ----------------
const TYPE_COL = { car: '#d7dbe0', minibus: '#2f6fd0', bajaj: '#2a58b8', bus: '#e8b51b', truck: '#a7b08a', moto: '#e05050', ambulance: '#ffffff' };
const LAMP = { green: '#1fb35a', yellow: '#f5a623', red: '#e5383b' };
function fit(cv) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  return { ctx: cv.getContext('2d'), w, h };
}
function drawMap(cv, sim) {
  const { ctx, w } = fit(cv);
  const V = 58, k = w / (2 * V), c = w / 2, X = x => c + x * k, Y = z => c + z * k;
  ctx.fillStyle = '#5b5444'; ctx.fillRect(0, 0, w, w);
  ctx.fillStyle = '#a49c90'; ctx.fillRect(X(-HALF_ROAD - 6), 0, (2 * HALF_ROAD + 12) * k, w); ctx.fillRect(0, Y(-HALF_ROAD - 6), w, (2 * HALF_ROAD + 12) * k);
  ctx.fillStyle = '#45484c'; ctx.fillRect(X(-HALF_ROAD), 0, 2 * HALF_ROAD * k, w); ctx.fillRect(0, Y(-HALF_ROAD), w, 2 * HALF_ROAD * k);
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (const d of DIRS) {
    const f = FWD[d], r = right(f), mid = (CW_NEAR + CW_FAR) / 2;
    for (let u = -HALF_ROAD + 0.4; u < HALF_ROAD; u += 1.1) {
      const px = -f[0] * mid + r[0] * u, pz = -f[1] * mid + r[1] * u;
      const along = f[0] === 0;
      ctx.fillRect(X(px) - (along ? 0.3 : 1.7) * k, Y(pz) - (along ? 1.7 : 0.3) * k, (along ? 0.6 : 3.4) * k, (along ? 3.4 : 0.6) * k);
    }
  }
  for (const v of sim.vehicles) {
    const T = TYPES[v.type], q = v.path.pos(v.s - v.len / 2);
    if (Math.abs(q.x) > V + 8 || Math.abs(q.z) > V + 8) continue;
    ctx.save(); ctx.translate(X(q.x), Y(q.z)); ctx.rotate(Math.atan2(q.hz, q.hx));
    ctx.fillStyle = TYPE_COL[v.type];
    ctx.fillRect(-v.len / 2 * k, -T.wid / 2 * k, v.len * k, T.wid * k);
    if (!v.passed && v.wait > 20) { ctx.fillStyle = `rgba(200,20,30,${Math.min(0.8, v.wait / 120)})`; ctx.fillRect(-v.len / 2 * k, -T.wid / 2 * k, v.len * k, T.wid * k); }
    ctx.restore();
  }
  ctx.fillStyle = '#ffd36a';
  for (const p of sim.peds) { const [x, z] = p.cw.world(p.u, p.w); ctx.beginPath(); ctx.arc(X(x), Y(z), Math.max(1.5, 0.45 * k), 0, 7); ctx.fill(); }
  for (const d of DIRS) {
    const f = FWD[d], r = right(f), px = -f[0] * (STOP_DIST + 1) + r[0] * (HALF_ROAD + 2.2), pz = -f[1] * (STOP_DIST + 1) + r[1] * (HALF_ROAD + 2.2);
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(X(px), Y(pz), 1.9 * k, 0, 7); ctx.fill();
    ctx.fillStyle = LAMP[sim.lightFor(d, 1)]; ctx.beginPath(); ctx.arc(X(px), Y(pz), 1.3 * k, 0, 7); ctx.fill();
    const qx = px - r[0] * 4.2, qz = pz - r[1] * 4.2; // left-turn signal
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(X(qx), Y(qz), 1.5 * k, 0, 7); ctx.fill();
    ctx.fillStyle = LAMP[sim.lightFor(d, 0)]; ctx.beginPath(); ctx.arc(X(qx), Y(qz), 1.0 * k, 0, 7); ctx.fill();
  }
}

// ---------------- panels ----------------
function liveMetrics(sim) {
  const m = sim.metrics();
  m.waiting = sim.vehicles.filter(v => !v.passed && v.v < 1).length;
  return m;
}
function statHTML(m, other) {
  const items = [['avgWait', 'avg wait / vehicle (s)', 1, true], ['avgPersonWait', 'avg wait / person (s)', 1, true], ['throughput', 'vehicles / min', 1, false], ['waiting', 'waiting now', 0, true]];
  return items.map(([k, label, dp, low]) => {
    let cls = '';
    if (other && m.served > 10 && other.served > 10) { const diff = m[k] - other[k]; if (Math.abs(diff) > (k === 'throughput' ? 0.4 : 1)) cls = (low ? diff < 0 : diff > 0) ? 'better' : 'worse'; }
    return `<div class="stat"><b class="${cls}">${fmt(m[k], dp)}</b><span>${label}</span></div>`;
  }).join('');
}
const PHASE_NAME = Object.fromEntries(PHASES.map(p => [p.key, p.name]));
const phaseLabel = s => s.phase === 'ALL_RED' ? 'All red' : `${PHASE_NAME[s.greenPhase]} ${s.phase === 'GREEN' ? 'green' : 'yellow'}`;
function updatePanels() {
  const f = sims.fixed, a = sims.ai, mf = liveMetrics(f), ma = liveMetrics(a);
  $('st-fixed').innerHTML = statHTML(mf); $('st-ai').innerHTML = statHTML(ma, mf);
  $('fx-phase').textContent = phaseLabel(f); $('ai-phase').textContent = phaseLabel(a);
  const sh = sims[shown];
  $('hud-phase').textContent = `${shown === 'ai' ? 'AI' : 'Fixed timer'} · ${phaseLabel(sh)}`;
  $('hud-phase').dataset.c = sh.phase === 'ALL_RED' ? 'red' : sh.phase === 'GREEN' ? 'green' : 'yellow';
  $('hud-clock').textContent = fmtT(a.t);
  $('hud-count').textContent = `${sh.vehicles.length} vehicles · ${sh.peds.length} pedestrians`;
  const last = a.controller.last;
  if (last) {
    const max = Math.max(40, ...PHASES.map(p => last.score[p.key]));
    $('scores').innerHTML = PHASES.map(p => `<div class="row ${a.greenPhase === p.key && a.phase === 'GREEN' ? 'green' : ''}"><span>${p.short}</span><div class="bar"><i style="width:${(last.score[p.key] / max * 100).toFixed(1)}%"></i></div><b>${Math.round(last.score[p.key])}</b></div>`).join('');
  }
  if (a.detections) $('counts').innerHTML = DIRS.map(d => `${d} ${fmt(a.detections[d].count, settings.pcuWeighting ? 1 : 0)}/${a.detections[d].trueCount}`).join(' · ') + ` · accuracy <b>${fmt(ma.detectionAccuracy * 100, 0)}%</b>`;
  $('lamp').style.background = LAMP[a.phase === 'ALL_RED' ? 'red' : a.phase === 'GREEN' ? 'green' : 'yellow'];
  $('phase-text').textContent = a.phase === 'ALL_RED' ? 'All red (clearance)' : `${PHASE_NAME[a.greenPhase]} ${a.phase.toLowerCase()} · ${fmt(a.phaseTime, 0)} s`;
  $('why').textContent = a.phase === 'GREEN' && last && last.reason ? `Holding green: ${last.reason}` : (a.lastReason ? `Last switch: ${a.lastReason}` : '');
  $('log').innerHTML = a.log.slice(-7).reverse().map(e => `<li>${fmtT(e.t)} ${e.text}</li>`).join('') +
    `<li>Safety monitor: ${ma.conflicts} conflicts · ${ma.redRunning} red-light crossings</li>`;
}

// ---------------- main loop ----------------
let lastT = performance.now(), panelClock = 0, camIdx = 0, current = 'live', simTime = 0;
const camCtx = Object.fromEntries(DIRS.map(d => [d, $(`cam-${d}`)]));
function frame(now) {
  const real = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  if (current === 'live') {
    if (!paused) {
      const steps = Math.max(1, Math.round(real * speed / 0.1));
      for (let i = 0; i < steps; i++) { sims.fixed.step(0.1); sims.ai.step(0.1); }
      simTime += real * speed;
    }
    if (view) {
      view.render(simTime, paused ? 0 : real);
      // refresh one CCTV feed per frame (each feed ~ every 4th frame)
      const d = DIRS[camIdx++ % 4];
      const cv = camCtx[d], r = cv.getBoundingClientRect();
      if (r.width > 0) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
        const ctx = cv.getContext('2d');
        const det = view.renderCCTV(d, ctx); // cameras of the junction currently shown in 3D
        const fs = Math.max(10, cv.height * 0.065);
        ctx.font = `700 ${fs}px 'Overpass Mono', monospace`; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, cv.width, fs * 1.6);
        ctx.fillStyle = '#e5383b'; ctx.beginPath(); ctx.arc(fs * 0.8, fs * 0.8, fs * 0.3, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(`CAM ${NAMES[d].toUpperCase()}  ${fmtT(sims.ai.t)}`, fs * 1.4, fs * 0.3);
        if (det) {
          ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
          const txt = `VEHICLES: ${fmt(det.count, settings.pcuWeighting ? 1 : 0)}`, tw = ctx.measureText(txt).width + 10;
          ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(cv.width - tw - 4, cv.height - fs - 8, tw, fs + 6);
          ctx.fillStyle = '#39ff88'; ctx.fillText(txt, cv.width - 9, cv.height - 4);
        }
      }
    }
    panelClock += real;
    if (panelClock > 0.25) { panelClock = 0; updatePanels(); drawMap($('map-fixed'), sims.fixed); drawMap($('map-ai'), sims.ai); }
  }
  requestAnimationFrame(frame);
}

// ---------------- experiment ----------------
$('ex-run').addEventListener('click', runExperiment);
function runExperiment() {
  const minutes = +$('ex-min').value, nSeeds = +$('ex-seeds').value, lighting = $('ex-light').value, weather = $('ex-weather').value;
  const seeds = Array.from({ length: nSeeds }, (_, i) => 101 + i * 17);
  const jobs = [];
  for (const sc of Object.keys(SCENARIOS)) for (const kind of ['fixed', 'ai']) for (const sd of seeds) jobs.push({ sc, kind, sd });
  const raw = {}, base = { ...JSON.parse(JSON.stringify(settings)), lighting, weather, ambulancePerHour: 0 };
  $('ex-run').disabled = true; $('ex-run').textContent = 'Running…';
  let i = 0;
  const tick = () => {
    const t0 = performance.now();
    while (i < jobs.length && performance.now() - t0 < 60) {
      const j = jobs[i++];
      const m = SS.Simulation({ controller: j.kind, seed: j.sd, warmup: 180, settings: { ...base, flows: SCENARIOS[j.sc].flows } }).run(180 + minutes * 60).metrics();
      ((raw[j.sc] ||= {})[j.kind] ||= []).push(m);
    }
    $('ex-prog').style.width = (i / jobs.length * 100).toFixed(1) + '%';
    $('ex-status').textContent = `${i} of ${jobs.length} runs`;
    if (i < jobs.length) setTimeout(tick, 0);
    else { $('ex-run').disabled = false; $('ex-run').textContent = 'Run again'; showResults(raw, { minutes, seeds, lighting, weather }); }
  };
  setTimeout(tick, 30);
}
const mean = (a, k) => a.reduce((s, r) => s + r[k], 0) / a.length;
function showResults(raw, cfg) {
  const rows = Object.keys(SCENARIOS).map(sc => {
    const F = raw[sc].fixed, A = raw[sc].ai;
    const agg = X => ({ avgWait: mean(X, 'avgWait'), person: mean(X, 'avgPersonWait'), maxRoad: Math.max(...X.map(x => x.maxRoadWait)), thr: mean(X, 'throughput'),
      ped: mean(X, 'pedAvgWait'), acc: mean(X, 'detectionAccuracy'), viol: X.reduce((s, x) => s + x.conflicts + x.redRunning, 0) });
    const r = { sc, name: SCENARIOS[sc].name, f: agg(F), a: agg(A) };
    r.gain = r.f.avgWait > 0 ? 1 - r.a.avgWait / r.f.avgWait : 0;
    return r;
  });
  const avgF = rows.reduce((s, r) => s + r.f.avgWait, 0) / 3, avgA = rows.reduce((s, r) => s + r.a.avgWait, 0) / 3;
  const win = (x, y, low = true) => (low ? x < y - 0.05 : x > y + 0.05) ? 'win' : '';
  const cond = `${LIGHTING[cfg.lighting].name}, ${WEATHER[cfg.weather].name.toLowerCase()}`;
  $('ex-out').innerHTML = `
    <div class="kpi">
      <div><b>${fmt((1 - avgA / avgF) * 100, 0)}%</b><span>less waiting per vehicle with AI (average of 3 scenarios)</span></div>
      <div><b>${fmt(Math.max(...rows.map(r => r.a.maxRoad)), 0)} s</b><span>longest any road waited for green with AI${settings.fairness || !settings.clearQueue ? ` (limit ${settings.maxWait} s)` : ' (no limit set)'}</span></div>
      <div><b>${fmt(rows.reduce((s, r) => s + r.a.acc, 0) / 3 * 100, 0)}%</b><span>vehicle counting accuracy (${cond.toLowerCase()})</span></div>
      <div><b>${rows.reduce((s, r) => s + r.f.viol + r.a.viol, 0)}</b><span>safety violations (conflicts + red-light crossings)</span></div>
    </div>
    <div class="grid two">
      <div class="card"><h3>Average wait per vehicle (seconds)</h3><div class="fig"><svg id="chart-svg" role="img" aria-label="Average wait, fixed timer vs AI, for each scenario"></svg></div></div>
      <div class="card scroll"><h3>Results</h3>
        <table><thead><tr><th>Scenario</th><th>System</th><th>Wait / vehicle</th><th>Wait / person</th><th>Longest road wait</th><th>Vehicles/min</th><th>Pedestrian wait</th><th>Counting accuracy</th></tr></thead><tbody>
        ${rows.map(r => `
          <tr><td rowspan="2">${r.name}</td><td>Fixed</td><td>${fmt(r.f.avgWait)} s</td><td>${fmt(r.f.person)} s</td><td>${fmt(r.f.maxRoad, 0)} s</td><td>${fmt(r.f.thr)}</td><td>${fmt(r.f.ped)} s</td><td>—</td></tr>
          <tr><td>AI</td><td class="${win(r.a.avgWait, r.f.avgWait)}">${fmt(r.a.avgWait)} s</td><td class="${win(r.a.person, r.f.person)}">${fmt(r.a.person)} s</td><td class="${win(r.a.maxRoad, r.f.maxRoad)}">${fmt(r.a.maxRoad, 0)} s</td><td class="${win(r.a.thr, r.f.thr, false)}">${fmt(r.a.thr)}</td><td class="${win(r.a.ped, r.f.ped)}">${fmt(r.a.ped)} s</td><td>${fmt(r.a.acc * 100, 0)}%</td></tr>`).join('')}
        </tbody></table>
        <p class="note">${cfg.seeds.length} runs × ${cfg.minutes} min per system and scenario after a 3-minute warm-up · ${cond}. Simulated data.</p>
      </div>
    </div>
    <div class="card" style="margin-top:16px"><h3>Results log</h3>
      <div class="btns"><button id="copy-log">Copy log</button><button id="copy-csv">Copy CSV</button><span class="note" id="copy-msg"></span></div>
      <pre id="log-text"></pre>
    </div>`;
  $('log-text').textContent = resultsLog(rows, cfg);
  drawChart(rows);
  $('copy-log').addEventListener('click', () => copy(resultsLog(rows, cfg)));
  $('copy-csv').addEventListener('click', () => copy(resultsCSV(rows, cfg)));
}
function copy(text) { navigator.clipboard.writeText(text).then(() => { $('copy-msg').textContent = 'Copied.'; }, () => { $('copy-msg').textContent = 'Copy blocked — select the text and copy it.'; }); }
function resultsLog(rows, cfg) {
  const s = settings;
  return [`SMART SIGNALS — EXPERIMENT LOG`,
    `AI: A=${s.A}, B=${s.B}, min green=${s.minGreen}s, ${s.clearQueue ? `green held until the queue is cleared (max ${Math.round(s.clearFactor * s.maxGreen)}s)` : `max green=${s.maxGreen}s`}, watching other roads ${s.fairness || !s.clearQueue ? `on (pile ${s.pileLimit} vehicles, max wait ${s.maxWait}s)` : 'off'} · Fixed timer: ${s.fixedGreen}s straight / ${s.fixedLeft}s left-turn phases · yellow=${s.yellow}s, all-red=${s.allRed}s`,
    `Traffic: Addis mix (cars, minibus taxis, Bajaj, buses, trucks, motorbikes), ${Math.round(s.turns.left * 100)}% left / ${Math.round(s.turns.right * 100)}% right turns, ${s.pedestrians} pedestrians/h per crossing`,
    `Conditions: ${LIGHTING[cfg.lighting].name}, ${WEATHER[cfg.weather].name}. ${cfg.seeds.length} runs × ${cfg.minutes} min per system and scenario.`, '',
    ...rows.map(r => `${r.name}: fixed ${fmt(r.f.avgWait)} s per vehicle (${fmt(r.f.person)} s per person, longest road wait ${fmt(r.f.maxRoad, 0)} s, ${fmt(r.f.thr)} vehicles/min) → AI ${fmt(r.a.avgWait)} s (${fmt(r.a.person)} s per person, longest road wait ${fmt(r.a.maxRoad, 0)} s, ${fmt(r.a.thr)} vehicles/min). Waiting ${r.gain >= 0 ? 'reduced' : 'increased'} by ${fmt(Math.abs(r.gain) * 100, 0)}%. Counting accuracy ${fmt(r.a.acc * 100, 0)}%. Safety violations: ${r.f.viol + r.a.viol}.`),
    '', 'Simulated data: Intelligent Driver Model traffic with an Addis Ababa vehicle mix, pedestrians on zebra crossings, and a statistical model of a YOLO detector.'].join('\n');
}
function resultsCSV(rows, cfg) {
  return ['scenario,system,wait_per_vehicle_s,wait_per_person_s,longest_road_wait_s,vehicles_per_min,pedestrian_wait_s,counting_accuracy,safety_violations,lighting,weather,minutes,runs',
    ...rows.flatMap(r => ['f', 'a'].map(k => { const x = r[k]; return `${r.name},${k === 'f' ? 'fixed' : 'ai'},${fmt(x.avgWait, 2)},${fmt(x.person, 2)},${fmt(x.maxRoad, 1)},${fmt(x.thr, 2)},${fmt(x.ped, 2)},${k === 'a' ? fmt(x.acc, 3) : ''},${x.viol},${cfg.lighting},${cfg.weather},${cfg.minutes},${cfg.seeds.length}`; }))].join('\n');
}
function drawChart(rows) {
  const s = $('chart-svg');
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W) return;
    const pad = { l: 36, r: 8, t: 30, b: 40 }, cw = W - pad.l - pad.r, ch = H - pad.t - pad.b;
    const max = Math.max(5, ...rows.flatMap(r => [r.f.avgWait, r.a.avgWait])) * 1.15;
    const gw = cw / rows.length, bw = Math.min(46, gw * 0.32), y = v => pad.t + ch - v / max * ch;
    const step = max > 120 ? 40 : max > 60 ? 20 : max > 30 ? 10 : 5;
    let g = '';
    for (let t = 0; t <= max; t += step) g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}" stroke="currentColor" stroke-opacity=".12"/><text x="${pad.l - 6}" y="${y(t) + 4}" font-size="12" text-anchor="end" fill="currentColor" opacity=".6">${t}</text>`;
    rows.forEach((r, i) => {
      const cx = pad.l + gw * i + gw / 2;
      [['f', '#8a939b', -1], ['a', 'var(--ai)', 1]].forEach(([k, col, side]) => {
        const v = r[k].avgWait, x = cx + side * (bw / 2 + 2) - bw / 2;
        g += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${pad.t + ch - y(v)}" rx="4" fill="${col}"/><text x="${x + bw / 2}" y="${y(v) - 6}" font-size="13" font-weight="800" text-anchor="middle" fill="currentColor">${fmt(v)}</text>`;
      });
      g += `<text x="${cx}" y="${H - pad.b + 20}" font-size="13" text-anchor="middle" fill="currentColor">${W < 520 ? r.name.split(' ')[0] : r.name}</text>`;
    });
    g += `<rect x="${pad.l}" y="6" width="12" height="12" rx="2" fill="#8a939b"/><text x="${pad.l + 17}" y="16" font-size="13" fill="currentColor">Fixed timer</text><rect x="${pad.l + 110}" y="6" width="12" height="12" rx="2" fill="var(--ai)"/><text x="${pad.l + 127}" y="16" font-size="13" fill="currentColor">AI adaptive</text>`;
    s.innerHTML = g;
  };
  const chartRO = new ResizeObserver(draw); chartRO.observe(s); draw();
}

// ---------------- routing ----------------
function route() {
  const h = (location.hash || '#live').slice(1);
  current = ['live', 'experiment', 'how'].includes(h) ? h : 'live';
  for (const v of ['live', 'experiment', 'how']) {
    $(`view-${v}`).classList.toggle('on', v === current);
    if (v === current) $(`nav-${v}`).setAttribute('aria-current', 'page'); else $(`nav-${v}`).removeAttribute('aria-current');
  }
  if (current === 'live' && view) view.resize();
}
window.addEventListener('hashchange', route);
route();
updatePanels();
requestAnimationFrame(frame);
window.__ss = { sims: () => sims, settings, view: () => view };
