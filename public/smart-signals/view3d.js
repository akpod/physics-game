// Smart Signals — realistic 3D view of the junction (three.js)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SS = window.SmartSignals;
const { DIRS, FWD, right, HALF_ROAD, STOP_DIST, CW_NEAR, CW_FAR, TYPES, CROSSINGS, LANE_W, APPROACH } = SS;
const R = SS.rng(4242);
const pick = a => a[Math.floor(R() * a.length)];
const ROAD_LEN = STOP_DIST + APPROACH + 20;
const WALK = 6;                       // sidewalk width
const BUILD_LINE = HALF_ROAD + WALK + 1.5;

// ---------- procedural textures ----------
function canvasTex(w, h, draw, repeat = [1, 1], srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function noise(ctx, w, h, base, spread, n = 9000, size = 2) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = Math.floor((R() - 0.5) * spread);
    ctx.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`;
    ctx.fillRect(R() * w, R() * h, size * R() + 0.5, size * R() + 0.5);
  }
}
const TEX = {};
function makeTextures() {
  TEX.asphalt = canvasTex(512, 512, (c, w, h) => {
    noise(c, w, h, '#4a4d51', 70, 26000, 2);
    c.strokeStyle = 'rgba(20,20,22,.5)'; c.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) { c.beginPath(); let x = R() * w, y = R() * h; c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (R() - 0.5) * 60; y += (R() - 0.5) * 60; c.lineTo(x, y); } c.stroke(); }
    for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(30,30,32,.35)'; c.beginPath(); c.ellipse(R() * w, R() * h, 20 + R() * 40, 10 + R() * 20, R() * 3, 0, 7); c.fill(); }
  }, [1, 1]);
  TEX.ground = canvasTex(512, 512, (c, w, h) => {
    noise(c, w, h, '#7a6a4f', 90, 30000, 3);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${70 + R() * 40},${100 + R() * 50},${40 + R() * 20},.55)`; c.fillRect(R() * w, R() * h, 3 + R() * 10, 2 + R() * 6); }
  }, [60, 60]);
  TEX.paving = canvasTex(256, 256, (c, w, h) => {
    noise(c, w, h, '#9c958a', 40, 6000, 2);
    c.strokeStyle = 'rgba(60,55,50,.55)'; c.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(0, i * 64); c.lineTo(w, i * 64); c.stroke(); }
    for (let r = 0; r < 4; r++) for (let i = 0; i <= 4; i++) { const x = i * 64 + (r % 2) * 32; c.beginPath(); c.moveTo(x, r * 64); c.lineTo(x, r * 64 + 64); c.stroke(); }
  }, [1, 1]);
  TEX.curb = canvasTex(128, 16, (c, w, h) => { for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#111' : '#f2c21b'; c.fillRect(i * 32, 0, 32, h); } }, [1, 1]);
}

// building facade with a window grid; returns { map, emissive }
function facade(base, glass, floors, bays, shopColor) {
  const W = 256, H = 512;
  const lit = [];
  const map = canvasTex(W, H, (c) => {
    c.fillStyle = base; c.fillRect(0, 0, W, H);
    noise(c, W, H, base, 25, 3000, 2);
    const fh = H / floors, bw = W / bays;
    for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
      const y = f * fh, x = b * bw;
      if (f === floors - 1 && shopColor) { // ground-floor shop with a blank colour sign
        c.fillStyle = '#2b3138'; c.fillRect(x + 3, y + fh * 0.35, bw - 6, fh * 0.62);
        c.fillStyle = shopColor; c.fillRect(x + 2, y + fh * 0.08, bw - 4, fh * 0.22);
        continue;
      }
      c.fillStyle = glass; c.fillRect(x + bw * 0.14, y + fh * 0.2, bw * 0.72, fh * 0.58);
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x + bw * 0.14, y + fh * 0.2, bw * 0.72, fh * 0.12);
      lit.push([x + bw * 0.14, y + fh * 0.2, bw * 0.72, fh * 0.58, R() < 0.45]);
    }
  });
  const emissive = canvasTex(W, H, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    for (const [x, y, w, h, on] of lit) if (on) { c.fillStyle = pick(['#ffd28a', '#ffe9b8', '#cfe8ff', '#ffc070']); c.fillRect(x, y, w, h); }
  });
  return { map, emissive };
}

// ---------- materials ----------
const MAT = {};
const matCache = new Map();
function std(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...opts }));
  return matCache.get(key);
}
function makeMaterials() {
  MAT.glass = new THREE.MeshStandardMaterial({ color: 0x1b2630, roughness: 0.08, metalness: 0.6 });
  MAT.tyre = std('#151515', { roughness: 0.9 });
  MAT.rim = std('#9aa0a6', { metalness: 0.7, roughness: 0.3 });
  MAT.headOff = std('#e8e8e0', { roughness: 0.2 });
  MAT.headOn = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 3 });
  MAT.tailOff = std('#7a1010', { roughness: 0.3 });
  MAT.tailDim = new THREE.MeshStandardMaterial({ color: 0x7a1010, emissive: 0xff2020, emissiveIntensity: 0.8 });
  MAT.tailOn = new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: 0xff1a1a, emissiveIntensity: 4 });
  MAT.indOff = std('#8a5a10', { roughness: 0.3 });
  MAT.indOn = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xffa000, emissiveIntensity: 5 });
  MAT.beaconR = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff0000, emissiveIntensity: 6 });
  MAT.beaconB = new THREE.MeshStandardMaterial({ color: 0x2050ff, emissive: 0x1040ff, emissiveIntensity: 6 });
  MAT.beam = new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.045, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: true });
  MAT.lampOff = { red: std('#3a0d0d', { roughness: 0.3 }), yellow: std('#3a2a08', { roughness: 0.3 }), green: std('#0b2a14', { roughness: 0.3 }) };
  MAT.lampOn = {
    red: new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: 6 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xffb000, emissive: 0xffa000, emissiveIntensity: 6 }),
    green: new THREE.MeshStandardMaterial({ color: 0x20ff80, emissive: 0x10ff70, emissiveIntensity: 6 }),
  };
  MAT.poleGrey = std('#6c7177', { metalness: 0.6, roughness: 0.45 });
  MAT.signalBody = std('#1c1f22', { roughness: 0.6 });
  MAT.white = std('#f4f4f0', { roughness: 0.5 });
  MAT.paint = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  MAT.yellowPaint = new THREE.MeshStandardMaterial({ color: 0xf2c21b, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  MAT.streetLampOff = std('#d9d9d0', { roughness: 0.3 });
  MAT.streetLampOn = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd69a, emissiveIntensity: 4 });
}

// ---------- geometry helpers ----------
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  wheel: new THREE.CylinderGeometry(1, 1, 1, 16).rotateZ(Math.PI / 2),
  sphere: new THREE.SphereGeometry(1, 16, 12),
  cone: new THREE.ConeGeometry(1, 1, 18, 1, true),
};
function part(geo, mat, sx, sy, sz, x, y, z, parent, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = false;
  if (parent) parent.add(m);
  return m;
}
// heading → yaw (vehicle model faces +z)
const yawOf = (hx, hz) => Math.atan2(hx, hz);

// ---------- vehicle models (front = +z, origin = centre at ground) ----------
const CAR_PAINTS = ['#e9e9e6', '#c7c9cc', '#1d1f22', '#8c1d1d', '#1f3d73', '#d8cfb8', '#5b6066', '#e9e9e6', '#2e5d4b'];
function wheels(g, len, wid, r = 0.33, inset = 0.85) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    part(G.wheel, MAT.tyre, 0.22, r, r, sx * (wid / 2 - 0.08), r, sz * (len / 2 - inset), g);
  }
}
function lights(g, len, wid, yHead, yTail, inset = 0.35) {
  const L = {};
  L.head = [part(G.box, MAT.headOff, 0.32, 0.14, 0.05, -wid / 2 + inset, yHead, len / 2 + 0.01, g, false), part(G.box, MAT.headOff, 0.32, 0.14, 0.05, wid / 2 - inset, yHead, len / 2 + 0.01, g, false)];
  L.tail = [part(G.box, MAT.tailOff, 0.28, 0.16, 0.05, -wid / 2 + inset, yTail, -len / 2 - 0.01, g, false), part(G.box, MAT.tailOff, 0.28, 0.16, 0.05, wid / 2 - inset, yTail, -len / 2 - 0.01, g, false)];
  L.indL = [part(G.box, MAT.indOff, 0.12, 0.1, 0.06, wid / 2 - 0.08, yHead, len / 2 + 0.01, g, false), part(G.box, MAT.indOff, 0.12, 0.1, 0.06, wid / 2 - 0.08, yTail + 0.18, -len / 2 - 0.01, g, false)];
  L.indR = [part(G.box, MAT.indOff, 0.12, 0.1, 0.06, -wid / 2 + 0.08, yHead, len / 2 + 0.01, g, false), part(G.box, MAT.indOff, 0.12, 0.1, 0.06, -wid / 2 + 0.08, yTail + 0.18, -len / 2 - 0.01, g, false)];
  const beam = new THREE.Mesh(G.cone, MAT.beam);
  beam.scale.set(3.2, 14, 1.6); beam.rotation.x = -Math.PI / 2; beam.position.set(0, yHead - 0.2, len / 2 + 7.2); beam.visible = false;
  g.add(beam); L.beam = beam;
  return L;
}
function buildVehicle(type, paintRoll) {
  const T = TYPES[type];
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const L = T.len, W = T.wid;
  let lt;
  if (type === 'car') {
    const paint = std(CAR_PAINTS[Math.floor(paintRoll * CAR_PAINTS.length)], { metalness: 0.45, roughness: 0.35 });
    part(G.box, paint, W, 0.62, L, 0, 0.62, 0, body);
    part(G.box, paint, W * 0.9, 0.5, L * 0.5, 0, 1.15, -L * 0.06, body);
    part(G.box, MAT.glass, W * 0.92, 0.4, L * 0.46, 0, 1.13, -L * 0.06, body, false);
    part(G.box, std('#222'), W + 0.02, 0.18, 0.12, 0, 0.42, L / 2, body);
    wheels(g, L, W, 0.32, 0.8);
    lt = lights(body, L, W, 0.72, 0.78);
  } else if (type === 'minibus') { // blue-and-white Addis minibus taxi
    const blue = std('#1f5fb8', { metalness: 0.3, roughness: 0.45 }), white = std('#f1f1ec', { metalness: 0.2, roughness: 0.45 });
    part(G.box, blue, W, 0.95, L, 0, 0.82, 0, body);
    part(G.box, white, W, 0.95, L * 0.97, 0, 1.75, -L * 0.015, body);
    part(G.box, MAT.glass, W + 0.02, 0.5, L * 0.8, 0, 1.75, -L * 0.07, body, false);
    part(G.box, MAT.glass, W * 0.9, 0.62, 0.06, 0, 1.72, L / 2 - 0.02, body, false);
    part(G.box, std('#333'), W * 0.8, 0.12, L * 0.5, 0, 2.3, -0.2, body); // roof rack
    wheels(g, L, W, 0.33, 0.95);
    lt = lights(body, L, W, 0.85, 0.95);
  } else if (type === 'bajaj') { // blue three-wheeler
    const blue = std('#1d4fa8', { metalness: 0.3, roughness: 0.5 });
    part(G.box, blue, W, 0.8, L * 0.85, 0, 0.75, -0.1, body);
    part(G.box, std('#16233a', { roughness: 0.9 }), W * 1.02, 0.08, L * 0.9, 0, 1.72, -0.1, body); // canvas roof
    part(G.box, MAT.glass, W * 0.85, 0.55, 0.05, 0, 1.35, L * 0.42 - 0.1, body, false);
    for (const sx of [-1, 1]) part(G.box, std('#222'), 0.05, 0.6, 0.05, sx * W * 0.48, 1.4, -L * 0.42, body);
    part(G.wheel, MAT.tyre, 0.16, 0.26, 0.26, 0, 0.26, L * 0.38, g);
    part(G.wheel, MAT.tyre, 0.16, 0.26, 0.26, -W / 2 + 0.1, 0.26, -L * 0.3, g);
    part(G.wheel, MAT.tyre, 0.16, 0.26, 0.26, W / 2 - 0.1, 0.26, -L * 0.3, g);
    lt = lights(body, L, W * 0.9, 0.9, 0.7, 0.25);
  } else if (type === 'bus') {
    const c1 = std(pick(['#e8b51b', '#c8202a', '#1f7a4a']), { roughness: 0.45 }), white = std('#f1f1ec');
    part(G.box, c1, W, 1.25, L, 0, 1.0, 0, body);
    part(G.box, white, W, 1.4, L, 0, 2.3, 0, body);
    part(G.box, MAT.glass, W + 0.02, 0.9, L * 0.86, 0, 2.2, -L * 0.03, body, false);
    part(G.box, MAT.glass, W * 0.9, 1.3, 0.06, 0, 2.0, L / 2 - 0.02, body, false);
    part(G.box, std('#cfcfc8'), W * 0.96, 0.12, L * 0.9, 0, 3.06, 0, body);
    wheels(g, L, W, 0.5, 2.1);
    lt = lights(body, L, W, 0.8, 0.95);
  } else if (type === 'truck') { // Isuzu-style truck
    const cab = std(pick(['#f1f1ec', '#2457a8', '#b52a2a']), { roughness: 0.45 });
    const bed = std(pick(['#3b6b3a', '#5a4632', '#2e4f7a', '#8a8a80']), { roughness: 0.8 });
    part(G.box, cab, W, 1.7, 1.9, 0, 1.55, L / 2 - 0.95, body);
    part(G.box, MAT.glass, W * 0.92, 0.7, 0.06, 0, 1.95, L / 2 + 0.01, body, false);
    part(G.box, std('#2a2a2a'), W * 0.9, 0.35, L - 1.9, 0, 0.75, -0.95, body);
    part(G.box, bed, W, 1.9, L - 2.2, 0, 1.95, -1.1, body);
    wheels(g, L, W, 0.48, 1.3);
    lt = lights(body, L, W, 1.0, 0.9);
  } else if (type === 'moto') {
    const paint = std(pick(['#c21e1e', '#111', '#1e4fc2', '#e0e0e0']), { metalness: 0.5, roughness: 0.4 });
    part(G.box, paint, 0.32, 0.35, 1.3, 0, 0.75, 0, body);
    part(G.wheel, MAT.tyre, 0.1, 0.32, 0.32, 0, 0.32, 0.65, g);
    part(G.wheel, MAT.tyre, 0.1, 0.32, 0.32, 0, 0.32, -0.65, g);
    const jacket = std(pick(['#2a2a2a', '#3d4f7a', '#7a3d2a', '#2f5d3a']));
    part(G.box, jacket, 0.42, 0.62, 0.3, 0, 1.3, -0.12, body);
    part(G.sphere, std(pick(['#d01010', '#f2f2f2', '#111', '#f2c21b']), { roughness: 0.3 }), 0.15, 0.17, 0.17, 0, 1.78, -0.08, body);
    lt = lights(body, 1.5, 0.5, 0.95, 0.85, 0.12);
  } else if (type === 'ambulance') {
    const white = std('#f6f6f2', { roughness: 0.4 }), red = std('#d0202a');
    part(G.box, white, W, 2.1, L, 0, 1.25, 0, body);
    part(G.box, red, W + 0.02, 0.28, L * 0.98, 0, 1.15, 0, body);
    part(G.box, MAT.glass, W * 0.9, 0.6, 0.06, 0, 1.7, L / 2 + 0.01, body, false);
    const bR = part(G.box, MAT.beaconR, 0.5, 0.16, 0.25, -0.35, 2.4, L / 2 - 0.6, body, false);
    const bB = part(G.box, MAT.beaconB, 0.5, 0.16, 0.25, 0.35, 2.4, L / 2 - 0.6, body, false);
    wheels(g, L, W, 0.36, 1.0);
    lt = lights(body, L, W, 0.85, 1.0);
    lt.beacons = [bR, bB];
  }
  g.userData = { body, lt, type };
  return g;
}

// ---------- pedestrians ----------
const SKIN = ['#5a3a24', '#6b4529', '#7a5030', '#4a2f1c', '#8a5c38'];
const CLOTH = ['#f2f2ee', '#2a2a2a', '#1f3d73', '#7a1f2a', '#3a6b3a', '#c9a227', '#6b4a8a', '#e06a2a', '#2f7d8a', '#8a8a80'];
function buildPed(paint) {
  const g = new THREE.Group();
  const skin = std(SKIN[Math.floor(paint * SKIN.length)]);
  const top = std(CLOTH[Math.floor(paint * 97) % CLOTH.length]);
  const pants = std(pick(['#1f2a3d', '#2a2a2a', '#4a3f35', '#3d4f6b', '#f2f2ee']));
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.11, 0.9, 0); legR.position.set(0.11, 0.9, 0);
  part(G.box, pants, 0.15, 0.88, 0.17, 0, -0.44, 0, legL); part(G.box, pants, 0.15, 0.88, 0.17, 0, -0.44, 0, legR);
  g.add(legL, legR);
  part(G.box, top, 0.42, 0.62, 0.24, 0, 1.22, 0, g);
  if (paint > 0.72) part(G.box, MAT.white, 0.48, 0.34, 0.28, 0, 1.4, 0, g); // white netela shawl
  part(G.box, top, 0.1, 0.56, 0.12, -0.27, 1.22, 0, g); part(G.box, top, 0.1, 0.56, 0.12, 0.27, 1.22, 0, g);
  part(G.sphere, skin, 0.12, 0.14, 0.13, 0, 1.68, 0, g);
  part(G.sphere, std('#151210'), 0.125, 0.07, 0.13, 0, 1.78, -0.01, g);
  g.userData = { legL, legR };
  return g;
}

// ---------- the junction world ----------
export function createView(canvas) {
  makeTextures(); makeMaterials();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 900);
  camera.position.set(8, 34, 64);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0, 0); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.48; controls.minDistance = 8; controls.maxDistance = 320;

  // sky dome
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color('#5d9ad6') }, bottom: { value: new THREE.Color('#d8e7f0') }, sun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, sunCol: { value: new THREE.Color('#fff6dc') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; uniform vec3 sun; uniform vec3 sunCol; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.08,0.0,1.0); vec3 c = mix(bottom, top, h); float s = pow(max(dot(vP, normalize(sun)),0.0), 600.0); float glow = pow(max(dot(vP, normalize(sun)),0.0), 8.0)*0.25; gl_FragColor = vec4(c + sunCol*(s*2.0+glow), 1.0); }',
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), skyMat));
  scene.fog = new THREE.Fog(0xd8e7f0, 140, 620);

  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b5a40, 0.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.position.set(60, 110, 40); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 320 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun); scene.add(sun.target);

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ map: TEX.ground, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; scene.add(ground);

  // roads (asphalt) — four arms + the junction square
  const roadMat = new THREE.MeshStandardMaterial({ map: TEX.asphalt, roughness: 0.92, metalness: 0 });
  const roadMats = [];
  function road(w, l, x, z) {
    const m = roadMat.clone(); m.map = TEX.asphalt.clone(); m.map.needsUpdate = true; m.map.repeat.set(w / 12, l / 12); roadMats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), m);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0, z); mesh.receiveShadow = true; scene.add(mesh);
  }
  const armLen = ROAD_LEN - HALF_ROAD;
  road(2 * HALF_ROAD, 2 * HALF_ROAD, 0, 0);
  road(2 * HALF_ROAD, armLen, 0, -(HALF_ROAD + armLen / 2)); road(2 * HALF_ROAD, armLen, 0, HALF_ROAD + armLen / 2);
  road(armLen, 2 * HALF_ROAD, -(HALF_ROAD + armLen / 2), 0); road(armLen, 2 * HALF_ROAD, HALF_ROAD + armLen / 2, 0);

  // road markings
  const markY = 0.012;
  function stripe(mat, cx, cz, w, l, rot = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(cx, markY, cz); m.receiveShadow = true; scene.add(m);
  }
  for (const d of DIRS) {
    const f = FWD[d], r = right(f);
    const along = Math.abs(f[1]) === 1; // arm runs north–south
    const rot = along ? 0 : Math.PI / 2;
    // centre line: solid double near the junction, then single
    for (const off of [-0.12, 0.12]) {
      const len = ROAD_LEN - STOP_DIST, c = STOP_DIST + len / 2;
      stripe(MAT.paint, -f[0] * c + r[0] * off, -f[1] * c + r[1] * off, 0.12, len, rot);
    }
    // lane dividers (dashed) on both halves
    for (const side of [1, -1]) for (let s = STOP_DIST + 4; s < ROAD_LEN; s += 9) {
      const off = side * LANE_W, c = s + 1.5;
      stripe(MAT.paint, -f[0] * c + r[0] * off, -f[1] * c + r[1] * off, 0.13, 3, rot);
    }
    // stop line across the inbound half
    const sl = STOP_DIST - 0.3;
    stripe(MAT.paint, -f[0] * sl + r[0] * HALF_ROAD / 2, -f[1] * sl + r[1] * HALF_ROAD / 2, HALF_ROAD, 0.45, rot + Math.PI / 2 * 0 + (along ? Math.PI / 2 : 0) * 0);
    // zebra crossing
    const cwMid = (CW_NEAR + CW_FAR) / 2, cwLen = CW_FAR - CW_NEAR;
    for (let u = -HALF_ROAD + 0.35; u < HALF_ROAD; u += 1.1) {
      stripe(MAT.paint, -f[0] * cwMid + r[0] * (u + 0.3), -f[1] * cwMid + r[1] * (u + 0.3), 0.6, cwLen, rot);
    }
    // turn arrows painted in each lane
    for (const lane of [0, 1]) {
      const off = SS.laneOffset(lane), c = STOP_DIST + 9;
      const ar = new THREE.Mesh(arrowGeo(lane === 0 ? 'left' : 'right'), MAT.paint);
      ar.rotation.x = -Math.PI / 2; ar.rotation.z = Math.atan2(f[0], f[1]) + Math.PI;
      ar.position.set(-f[0] * c + r[0] * off, markY + 0.002, -f[1] * c + r[1] * off); scene.add(ar);
    }
  }
  // stop lines need to lie across the road: rebuild correctly oriented
  // (the stripe helper's width runs along x before rotation, so swap for E–W arms)
  function arrowGeo(kind) {
    const s = new THREE.Shape();
    s.moveTo(-0.12, -1.6); s.lineTo(0.12, -1.6); s.lineTo(0.12, 0.6); s.lineTo(0.38, 0.6); s.lineTo(0, 1.3); s.lineTo(-0.38, 0.6); s.lineTo(-0.12, 0.6); s.lineTo(-0.12, -1.6);
    const sh = new THREE.ShapeGeometry(s);
    if (kind) {
      const t = new THREE.Shape(); const k = kind === 'left' ? -1 : 1;
      t.moveTo(0, -0.3); t.lineTo(k * 0.55, -0.3); t.lineTo(k * 0.55, -0.55); t.lineTo(k * 0.95, -0.12); t.lineTo(k * 0.55, 0.32); t.lineTo(k * 0.55, 0.07); t.lineTo(0, 0.07);
      return mergeShapes([sh, new THREE.ShapeGeometry(t)]);
    }
    return sh;
  }
  function mergeShapes(geos) {
    const pos = [], idx = []; let off = 0;
    for (const g of geos) {
      const p = g.attributes.position.array; for (let i = 0; i < p.length; i++) pos.push(p[i]);
      const ix = g.index ? g.index.array : [...Array(p.length / 3).keys()];
      for (const i of ix) idx.push(i + off);
      off += p.length / 3;
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setIndex(idx); out.computeVertexNormals();
    return out;
  }

  // sidewalks (raised paving) + painted kerbs, one L-shape per corner
  const pave = new THREE.MeshStandardMaterial({ map: TEX.paving, roughness: 0.95 });
  const curbMat = new THREE.MeshStandardMaterial({ map: TEX.curb, roughness: 0.7 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const ext = ROAD_LEN;
    const slabs = [
      [HALF_ROAD + WALK / 2, (HALF_ROAD + ext) / 2, WALK, ext - HALF_ROAD],              // along the N–S arm
      [(HALF_ROAD + WALK + ext) / 2, HALF_ROAD + WALK / 2, ext - HALF_ROAD - WALK, WALK], // along the E–W arm
    ];
    for (const [cx, cz, w, l] of slabs) {
      const t = TEX.paving.clone(); t.needsUpdate = true; t.repeat.set(w / 2, l / 2);
      const m = pave.clone(); m.map = t;
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, l), m);
      s.position.set(sx * cx, 0.08, sz * cz); s.receiveShadow = true; scene.add(s);
    }
    // kerb edges (yellow/black)
    for (const [cx, cz, w, l] of [[HALF_ROAD + 0.1, (HALF_ROAD + ROAD_LEN) / 2, 0.22, ROAD_LEN - HALF_ROAD], [(HALF_ROAD + ROAD_LEN) / 2, HALF_ROAD + 0.1, ROAD_LEN - HALF_ROAD, 0.22]]) {
      const t = TEX.curb.clone(); t.needsUpdate = true; t.repeat.set(Math.max(w, l) / 2, 1);
      if (w > l) { t.rotation = 0; } else { t.rotation = Math.PI / 2; t.repeat.set(1, l / 2); }
      const m = curbMat.clone(); m.map = t;
      const k = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, l), m);
      k.position.set(sx * cx, 0.1, sz * cz); k.castShadow = false; k.receiveShadow = true; scene.add(k);
    }
  }

  // buildings
  const windowMats = [];
  const BASES = ['#d9d4c7', '#c9c2b2', '#e6e1d4', '#b9b4a8', '#d6c7a8', '#9fb3b8', '#e3d9c0', '#c4b8a0'];
  const ACCENT = ['#d14b2a', '#2a7d8a', '#e0a020', '#3f6fb0', '#2f8a4a', '#8a2a5a'];
  function building(x, z, w, d, h, rotY) {
    const floors = Math.max(2, Math.round(h / 3.3));
    const glassy = R() < 0.25;
    const f = facade(glassy ? '#6d8a96' : pick(BASES), glassy ? '#3a5562' : '#2b3a46', floors, Math.max(2, Math.round(w / 3.2)), R() < 0.8 ? pick(ACCENT) : null);
    f.map.repeat.set(1, 1); f.emissive.repeat.set(1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: glassy ? 0.25 : 0.85, metalness: glassy ? 0.4 : 0.05 });
    windowMats.push(mat);
    const roof = std(glassy ? '#55666e' : '#8a8378', { roughness: 0.9 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mat, mat, roof, roof, mat, mat]);
    m.position.set(x, h / 2, z); m.rotation.y = rotY; m.castShadow = true; m.receiveShadow = true; scene.add(m);
    if (R() < 0.5) { // rooftop water tank — very common in Addis
      const tank = part(G.cyl, std('#2a5d9a', { roughness: 0.6 }), 0.9, 1.5, 0.9, x + (R() - 0.5) * w * 0.5, h + 0.75, z + (R() - 0.5) * d * 0.5, scene);
      tank.castShadow = true;
    }
  }
  function constructionSite(x, z, w, d, floors, rotY) { // concrete frame with eucalyptus scaffolding
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rotY; scene.add(grp);
    const conc = std('#a8a39a', { roughness: 0.95 }), wood = std('#8a6a45', { roughness: 0.95 });
    for (let f = 1; f <= floors; f++) part(G.box, conc, w, 0.3, d, 0, f * 3.2, 0, grp);
    for (let i = 0; i <= 3; i++) for (let j = 0; j <= 2; j++) part(G.box, conc, 0.45, floors * 3.2, 0.45, -w / 2 + (i * w) / 3, floors * 1.6, -d / 2 + (j * d) / 2, grp);
    for (let i = 0; i <= 10; i++) { const p = part(G.cyl, wood, 0.06, floors * 3.2 + 2, 0.06, -w / 2 - 0.8 + (i * (w + 1.6)) / 10, (floors * 3.2 + 2) / 2, d / 2 + 0.8, grp); p.rotation.z = (R() - 0.5) * 0.06; }
    for (let f = 1; f <= floors; f++) { const p = part(G.cyl, wood, 0.05, w + 1.6, 0.05, 0, f * 3.2 - 0.4, d / 2 + 0.8, grp); p.rotation.z = Math.PI / 2; }
  }
  // place buildings along each arm (both sides), leaving the corners near the junction open
  for (const d of DIRS) {
    const f = FWD[d], r = right(f);
    for (const side of [1, -1]) {
      let s = BUILD_LINE + 4 + R() * 4;
      let site = R() < 0.6;
      while (s < 175) {
        const w = 9 + R() * 12, depth = 10 + R() * 8, h = R() < 0.15 ? 26 + R() * 22 : 7 + R() * 18;
        const c = s + w / 2, off = side * (BUILD_LINE + depth / 2);
        const x = -f[0] * c + r[0] * off, z = -f[1] * c + r[1] * off;
        const rotY = Math.atan2(f[0], f[1]);
        if (site && s > 40) { constructionSite(x, z, w, depth, 4 + Math.floor(R() * 3), rotY); site = false; }
        else building(x, z, w, depth, h, rotY);
        s += w + 1 + R() * 5;
      }
    }
  }

  // trees: eucalyptus and jacaranda along the sidewalks
  const trunkMat = std('#8f8576', { roughness: 0.9 }), euc = std('#5e7650', { roughness: 0.9 }), jac = std('#8a6fd0', { roughness: 0.85 }), leaf = std('#4f7a3a', { roughness: 0.9 });
  for (const d of DIRS) {
    const f = FWD[d], r = right(f);
    for (const side of [1, -1]) for (let s = STOP_DIST + 30 + R() * 6; s < 170; s += 13 + R() * 9) {
      const off = side * (HALF_ROAD + WALK - 1.1), x = -f[0] * s + r[0] * off, z = -f[1] * s + r[1] * off;
      const isEuc = R() < 0.55;
      const h = isEuc ? 11 + R() * 7 : 5 + R() * 2;
      const t = part(G.cyl, trunkMat, 0.18, h, 0.18, x, h / 2, z, scene); t.castShadow = true;
      if (isEuc) {
        for (let k = 0; k < 4; k++) { const b = part(G.sphere, euc, 1.2 + R(), 2 + R() * 1.6, 1.2 + R(), x + (R() - 0.5) * 2, h - 1 - k * 1.6, z + (R() - 0.5) * 2, scene); b.castShadow = true; }
      } else {
        const crown = R() < 0.6 ? jac : leaf;
        for (let k = 0; k < 3; k++) { const b = part(G.sphere, crown, 2.2 + R(), 1.6 + R() * 0.6, 2.2 + R(), x + (R() - 0.5) * 2.2, h + 0.4 + (R() - 0.5), z + (R() - 0.5) * 2.2, scene); b.castShadow = true; }
      }
    }
  }

  // street lights
  const lampHeads = [], lampLights = [];
  for (const d of DIRS) {
    const f = FWD[d], r = right(f);
    for (let s = STOP_DIST + 22; s < 170; s += 32) for (const side of [1, -1]) {
      const off = side * (HALF_ROAD + 0.9), x = -f[0] * s + r[0] * off, z = -f[1] * s + r[1] * off;
      part(G.cyl, MAT.poleGrey, 0.1, 9, 0.1, x, 4.5, z, scene);
      const ax = -r[0] * side * 1.4, az = -r[1] * side * 1.4;
      const arm = part(G.box, MAT.poleGrey, Math.abs(ax) + 0.08, 0.08, Math.abs(az) + 0.08, x + ax / 2, 9, z + az / 2, scene);
      void arm;
      const lh = part(G.box, MAT.streetLampOff, 0.6, 0.12, 0.3, x + ax, 8.9, z + az, scene, false); lh.userData.keep = true; lampHeads.push(lh);
      if (s < 60) { const pl = new THREE.PointLight(0xffd69a, 0, 34, 1.6); pl.position.set(x + ax, 8.6, z + az); scene.add(pl); lampLights.push(pl); }
    }
  }

  // traffic signals + CCTV poles (one set per approach, on the right-hand kerb before the stop line)
  const signals = {}, cctvCams = {};
  for (const d of DIRS) {
    const f = FWD[d], r = right(f);
    const base = [-f[0] * (STOP_DIST - 0.5) + r[0] * (HALF_ROAD + 0.8), -f[1] * (STOP_DIST - 0.5) + r[1] * (HALF_ROAD + 0.8)];
    const pole = part(G.cyl, MAT.poleGrey, 0.14, 7.2, 0.14, base[0], 3.6, base[1], scene); pole.castShadow = true;
    // mast arm over the lanes
    const armLen = HALF_ROAD + 0.6;
    const arm = new THREE.Mesh(G.box, MAT.poleGrey); arm.castShadow = true;
    arm.scale.set(Math.abs(r[0]) * armLen + 0.12, 0.12, Math.abs(r[1]) * armLen + 0.12);
    arm.position.set(base[0] - r[0] * armLen / 2, 6.9, base[1] - r[1] * armLen / 2); scene.add(arm);
    const heads = [];
    const yaw = Math.atan2(-f[0], -f[1]); // face oncoming traffic
    const mk = (x, y, z, lane = 1) => {
      const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.y = yaw; scene.add(h);
      part(G.box, MAT.signalBody, 0.42, 1.2, 0.32, 0, 0, 0, h);
      part(G.box, std('#f2f2ee'), 0.62, 1.4, 0.04, 0, 0, -0.18, h); // white backboard
      const lamps = {};
      [['red', 0.38], ['yellow', 0], ['green', -0.38]].forEach(([c, y2]) => {
        lamps[c] = part(G.sphere, MAT.lampOff[c], 0.14, 0.14, 0.06, 0, y2, 0.17, h, false); lamps[c].userData.keep = true;
        const visor = part(G.box, MAT.signalBody, 0.36, 0.04, 0.22, 0, y2 + 0.17, 0.27, h, false); void visor;
      });
      lamps.lane = lane;
      heads.push(lamps);
    };
    // mast-arm heads over each lane: left-turn lane (inner) and straight/right lane (outer)
    const overLane = lane => (HALF_ROAD + 0.8) - SS.laneOffset(lane);
    mk(base[0] - r[0] * overLane(0), 6.3, base[1] - r[1] * overLane(0), 0);
    mk(base[0] - r[0] * overLane(1), 6.3, base[1] - r[1] * overLane(1), 1);
    mk(base[0] - r[0] * 0.05, 3.2, base[1] - r[1] * 0.05);
    // far-side head across the junction
    const far = [f[0] * (STOP_DIST - 1) + r[0] * (HALF_ROAD + 0.8), f[1] * (STOP_DIST - 1) + r[1] * (HALF_ROAD + 0.8)];
    part(G.cyl, MAT.poleGrey, 0.12, 3.6, 0.12, far[0], 1.8, far[1], scene);
    mk(far[0], 3.4, far[1]);
    // pedestrian signal-less zebra: none. CCTV camera on the pole
    const camBox = new THREE.Group(); camBox.position.set(base[0], 7.35, base[1]); camBox.rotation.y = yaw; scene.add(camBox);
    part(G.box, std('#e8e8e4'), 0.22, 0.2, 0.5, 0, 0, 0, camBox); part(G.cyl, std('#111'), 0.07, 0.08, 0.07, 0, 0, 0.28, camBox).rotation.x = Math.PI / 2;
    signals[d] = heads;
    const cc = new THREE.PerspectiveCamera(48, 16 / 10, 0.5, 220);
    cc.position.set(base[0] - r[0] * (HALF_ROAD * 0.45 + 0.8), 7.2, base[1] - r[1] * (HALF_ROAD * 0.45 + 0.8));
    cc.lookAt(-f[0] * (STOP_DIST + 42) + r[0] * LANE_W, 0, -f[1] * (STOP_DIST + 42) + r[1] * LANE_W);
    cctvCams[d] = cc;
  }

  // ---------- merge the static world into a few big meshes (far fewer draw calls) ----------
  scene.updateMatrixWorld(true);
  const groups = new Map(), victims = [];
  scene.traverse(o => {
    if (!o.isMesh || o.userData.keep || Array.isArray(o.material) || o.material === skyMat) return;
    const g = o.geometry;
    if (!g.attributes.normal || !g.attributes.uv || !g.index) return;
    const key = o.material.uuid + (o.castShadow ? 's' : '') + (o.receiveShadow ? 'r' : '');
    if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] });
    groups.get(key).geos.push(g.clone().applyMatrix4(o.matrixWorld));
    victims.push(o);
  });
  for (const o of victims) o.parent.remove(o);
  for (const { mat, cast, recv, geos } of groups.values()) {
    for (const g of geos) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.morphAttributes = {}; }
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false;
    scene.add(m);
  }
  // remove now-empty helper groups
  const empties = []; scene.traverse(o => { if (o.isGroup && o.children.length === 0) empties.push(o); });
  for (const o of empties) o.parent.remove(o);

  // rain
  const rainN = 6000, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(rainN * 6);
  for (let i = 0; i < rainN; i++) { const x = (R() - 0.5) * 160, y = R() * 50, z = (R() - 0.5) * 160; rainPos.set([x, y, z, x + 0.05, y - 0.9, z], i * 6); }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0.45 }));
  rain.visible = false; rain.frustumCulled = false; scene.add(rain);

  // post-processing (bloom makes lamps, headlights and signals glow)
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.35, 0.5, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- dynamic objects ----------
  const vMeshes = new Map(), pMeshes = new Map();
  let sim = null, env = { lighting: 'day', weather: 'clear' };
  const headlightsOn = () => env.lighting !== 'day' || env.weather === 'rain';

  function setEnvironment(lighting, weather) {
    env = { lighting, weather };
    const L = {
      day:   { top: '#4f8fd6', bottom: '#dce9f2', sun: 2.5, sunCol: '#fff1d6', sunPos: [60, 110, 40], hemi: 0.75, exp: 1.0, fog: '#d8e7f0', lamps: 0, win: 0, bloom: 0.25 },
      dusk:  { top: '#2c3b6b', bottom: '#f0a070', sun: 1.1, sunCol: '#ff9a50', sunPos: [-140, 22, 60], hemi: 0.4, exp: 1.0, fog: '#c99a86', lamps: 25, win: 0.7, bloom: 0.55 },
      night: { top: '#03060f', bottom: '#151c2c', sun: 0.18, sunCol: '#8aa4ff', sunPos: [-40, 90, -60], hemi: 0.1, exp: 1.15, fog: '#0b0f18', lamps: 55, win: 1.2, bloom: 0.9 },
    }[lighting];
    const wet = weather === 'rain';
    skyMat.uniforms.top.value.set(wet ? (lighting === 'day' ? '#6d7782' : L.top) : L.top);
    skyMat.uniforms.bottom.value.set(wet ? (lighting === 'day' ? '#9aa4ad' : L.bottom) : L.bottom);
    skyMat.uniforms.sunCol.value.set(wet ? '#000000' : L.sunCol);
    skyMat.uniforms.sun.value.set(...L.sunPos).normalize();
    sun.position.set(...L.sunPos); sun.color.set(L.sunCol); sun.intensity = L.sun * (wet ? 0.45 : 1);
    hemi.intensity = L.hemi * (wet ? 0.8 : 1);
    renderer.toneMappingExposure = L.exp;
    scene.fog.color.set(wet && lighting === 'day' ? '#a3adb5' : L.fog);
    scene.fog.near = wet ? 60 : 140; scene.fog.far = wet ? 330 : 620;
    for (const pl of lampLights) pl.intensity = L.lamps;
    for (const h of lampHeads) h.material = L.lamps ? MAT.streetLampOn : MAT.streetLampOff;
    for (const m of windowMats) m.emissiveIntensity = L.win;
    bloom.strength = L.bloom;
    for (const m of roadMats) { m.roughness = wet ? 0.28 : 0.92; m.color.set(wet ? '#8a8f96' : '#ffffff'); }
    rain.visible = wet;
  }

  function setSim(s) {
    sim = s;
    for (const g of vMeshes.values()) scene.remove(g);
    for (const g of pMeshes.values()) scene.remove(g);
    vMeshes.clear(); pMeshes.clear();
  }

  function updateSignals() {
    for (const d of DIRS) {
      const c = [sim.lightFor(d, 0), sim.lightFor(d, 1)];
      for (const lamps of signals[d]) for (const k of ['red', 'yellow', 'green']) lamps[k].material = k === c[lamps.lane] ? MAT.lampOn[k] : MAT.lampOff[k];
    }
  }

  const tmpV = new THREE.Vector3();
  function updateVehicles(time) {
    const seen = new Set();
    const blink = (time * 1.6) % 1 < 0.5;
    const lightsOn = headlightsOn();
    for (const v of sim.vehicles) {
      const front = v.s;
      const p = v.path.pos(front - v.len / 2), q = v.path.pos(front);
      if (Math.abs(q.x) > 190 || Math.abs(q.z) > 190) continue;
      seen.add(v.id);
      let g = vMeshes.get(v.id);
      if (!g) { g = buildVehicle(v.type, v.paint); scene.add(g); vMeshes.set(v.id, g); }
      g.position.set(p.x, 0, p.z);
      // heading from the rear and front points: the body turns smoothly through curves
      const back = v.path.pos(Math.max(0, front - v.len));
      g.rotation.y = yawOf(q.x - back.x, q.z - back.z);
      const { body, lt } = g.userData;
      body.rotation.x = THREE.MathUtils.clamp(-v.accel * 0.012, -0.04, 0.04); // nose dips when braking
      const braking = v.braking;
      for (const m of lt.tail) m.material = braking ? MAT.tailOn : (lightsOn ? MAT.tailDim : MAT.tailOff);
      for (const m of lt.head) m.material = lightsOn ? MAT.headOn : MAT.headOff;
      lt.beam.visible = lightsOn && env.lighting !== 'day';
      const indicating = v.move !== 'through' && v.s > v.path.sStop - 70 && v.s < v.path.sBoxOut;
      // right-hand traffic: turning left = indicator on the vehicle's left
      for (const m of lt.indL) m.material = indicating && v.move === 'left' && blink ? MAT.indOn : MAT.indOff;
      for (const m of lt.indR) m.material = indicating && v.move === 'right' && blink ? MAT.indOn : MAT.indOff;
      if (lt.beacons) { const a = (time * 4) % 1 < 0.5; lt.beacons[0].visible = a; lt.beacons[1].visible = !a; }
    }
    for (const [id, g] of vMeshes) if (!seen.has(id)) { scene.remove(g); vMeshes.delete(id); }
    void tmpV;
  }

  function updatePeds(time) {
    const seen = new Set();
    for (const p of sim.peds) {
      seen.add(p.id);
      let g = pMeshes.get(p.id);
      if (!g) { g = buildPed(p.paint); scene.add(g); pMeshes.set(p.id, g); }
      const [x, z] = p.cw.world(p.u, p.w);
      const kerb = p.state === 'waiting';
      g.position.set(x, kerb ? 0.16 : 0, z);
      const dirU = -p.side; const a = p.cw.across;
      g.rotation.y = kerb ? Math.atan2(-a[0] * p.side, -a[1] * p.side) : Math.atan2(a[0] * dirU, a[1] * dirU);
      const swing = kerb ? 0 : Math.sin(time * p.speed * 5 + p.id) * 0.5;
      g.userData.legL.rotation.x = swing; g.userData.legR.rotation.x = -swing;
    }
    for (const [id, g] of pMeshes) if (!seen.has(id)) { scene.remove(g); pMeshes.delete(id); }
  }

  // ---------- camera presets ----------
  let follow = null;
  function setPreset(name) {
    follow = null;
    controls.enabled = true;
    const presets = {
      overview: [[8, 34, 64], [0, 0, -4]],
      street: [[-HALF_ROAD - 3, 1.7, 13], [8, 2, -8]],
      drone: [[0, 120, 0.1], [0, 0, 0]],
      corner: [[24, 9, 26], [-4, 0, -6]],
    };
    if (name === 'follow') { follow = { id: null }; return; }
    const p = presets[name] || presets.overview;
    camera.position.set(...p[0]); controls.target.set(...p[1]); controls.update();
  }
  function updateFollow() {
    if (!follow || !sim) return;
    let v = follow.id != null ? sim.byId.get(follow.id) : null;
    if (!v) {
      // pick a vehicle that is approaching the junction
      v = sim.vehicles.filter(x => x.s > 40 && x.s < x.path.sStop - 30).sort((a, b) => b.s - a.s)[0];
      follow.id = v ? v.id : null;
      if (!v) return;
    }
    const q = v.path.pos(v.s), back = v.path.pos(v.s - v.len - 9);
    camera.position.lerp(tmpV.set(back.x, TYPES[v.type].hgt + 3.2, back.z), 0.15);
    controls.target.lerp(tmpV.set(q.x + q.hx * 12, 1.4, q.z + q.hz * 12), 0.2);
    if (v.s > v.path.length - 20) follow.id = null;
  }

  // ---------- CCTV rendering into 2D canvases ----------
  const rt = new THREE.WebGLRenderTarget(320, 200, { samples: 2 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const pixels = new Uint8Array(320 * 200 * 4);
  const imgCanvas = document.createElement('canvas'); imgCanvas.width = 320; imgCanvas.height = 200;
  const imgCtx = imgCanvas.getContext('2d'); const img = imgCtx.createImageData(320, 200);
  function renderCCTV(dir, ctx) {
    const cam = cctvCams[dir];
    const prevBloom = rain.visible;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, 320, 200, pixels);
    renderer.setRenderTarget(null);
    void prevBloom;
    for (let y = 0; y < 200; y++) img.data.set(pixels.subarray((199 - y) * 320 * 4, (200 - y) * 320 * 4), y * 320 * 4);
    // sensor noise (stronger in the dark)
    const n = env.lighting === 'night' ? 26 : env.lighting === 'dusk' ? 12 : 5;
    for (let i = 0; i < img.data.length; i += 4) { const k = (Math.random() - 0.5) * n; img.data[i] += k; img.data[i + 1] += k; img.data[i + 2] += k; }
    imgCtx.putImageData(img, 0, 0);
    const W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.drawImage(imgCanvas, 0, 0, W, H);
    // detection boxes: project each detected vehicle's 3D box into the image
    const det = sim.detections && sim.detections[dir];
    const fs = Math.max(10, H * 0.065);
    ctx.font = `600 ${fs}px 'Overpass Mono', monospace`; ctx.textBaseline = 'bottom'; ctx.lineWidth = Math.max(1.5, H * 0.008);
    if (det) for (const b of det.boxes) {
      let rect = null;
      const v = b.id != null ? sim.byId.get(b.id) : null;
      if (v) rect = projectBox(v, cam, W, H);
      else if (b.ghost) { const f = FWD[dir], r = right(f), s = STOP_DIST + b.d, off = SS.laneOffset(b.lane);
        rect = projectPoints([[-f[0] * s + r[0] * off, 0, -f[1] * s + r[1] * off], [-f[0] * (s + 4) + r[0] * off, 1.5, -f[1] * (s + 4) + r[1] * off]], cam, W, H); }
      if (!rect) continue;
      const ok = b.conf >= sim.settings.confThreshold;
      ctx.strokeStyle = ok ? (b.cls === 'ambulance' ? '#ff4d6d' : '#39ff88') : 'rgba(220,220,220,.7)';
      ctx.setLineDash(ok ? [] : [4, 3]);
      ctx.strokeRect(rect[0], rect[1], rect[2], rect[3]); ctx.setLineDash([]);
      if (ok && rect[2] > 16) {
        const label = `${b.cls} .${Math.round(b.conf * 100)}`, tw = ctx.measureText(label).width + 6;
        ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(rect[0], rect[1] - fs - 2, tw, fs + 2);
        ctx.fillStyle = '#06110a'; ctx.fillText(label, rect[0] + 3, rect[1]);
      }
    }
    return det;
  }
  const corners = [];
  for (const x of [-0.5, 0.5]) for (const y of [0, 1]) for (const z of [-0.5, 0.5]) corners.push(new THREE.Vector3(x, y, z));
  function projectBox(v, cam, W, H) {
    const T = TYPES[v.type], q = v.path.pos(v.s - v.len / 2);
    const yaw = Math.atan2(q.hx, q.hz), c = Math.cos(yaw), s = Math.sin(yaw);
    const pts = corners.map(k => { const lx = k.x * T.wid, lz = k.z * v.len; return [q.x + lx * c + lz * s, k.y * T.hgt, q.z - lx * s + lz * c]; });
    return projectPoints(pts, cam, W, H);
  }
  function projectPoints(pts, cam, W, H) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
    for (const p of pts) {
      tmpV.set(p[0], p[1], p[2]).project(cam);
      if (tmpV.z > 1) behind = true;
      const sx = (tmpV.x * 0.5 + 0.5) * W, sy = (1 - (tmpV.y * 0.5 + 0.5)) * H;
      x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
    }
    if (behind || x1 < 0 || y1 < 0 || x0 > W || y0 > H) return null;
    return [x0, y0, x1 - x0, y1 - y0];
  }

  // ---------- main render ----------
  function resize() {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  let quality = 'high';
  function render(time, dt) {
    if (!sim) return;
    updateSignals(); updateVehicles(time); updatePeds(time); updateFollow();
    if (rain.visible) {
      const a = rain.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 6) { a[i + 1] -= 22 * dt; a[i + 4] -= 22 * dt; if (a[i + 4] < 0) { a[i + 1] += 50; a[i + 4] += 50; } }
      rain.geometry.attributes.position.needsUpdate = true;
      rain.position.set(controls.target.x, 0, controls.target.z);
    }
    controls.update();
    if (quality === 'high') composer.render(); else renderer.render(scene, camera);
  }
  function setQuality(q) {
    quality = q;
    renderer.shadowMap.enabled = q === 'high';
    renderer.setPixelRatio(q === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1);
    resize();
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }

  setEnvironment('day', 'clear');
  return { setSim, setEnvironment, setPreset, setQuality, render, renderCCTV, resize, renderer, scene, camera };
}
