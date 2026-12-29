'use strict';
const W = 96, H = 48, D = 96, CS = 16, SEA = 12, KEY = 'blockbuilder.save.v1';
const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, PLANK = 4, LOG = 5, LEAF = 6, GLASS = 7, BRICK = 8, SAND = 9, WATER = 10;
// atlas tile per face: [top, side, bottom]
const TILES = [null, [0,1,2], [2,2,2], [3,3,3], [4,4,4], [6,5,6], [7,7,7], [8,8,8], [9,9,9], [10,10,10], [11,11,11]];
const PALETTE = [GRASS, DIRT, STONE, PLANK, LOG, LEAF, GLASS, BRICK, SAND];

/* ---------- textures (generated, no image files) ---------- */
const atlas = document.createElement('canvas');
atlas.width = atlas.height = 64; // 4x4 tiles of 16px
(function paint() {
  const g = atlas.getContext('2d');
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const tile = (n, fn) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = fn(x, y);
      if (!c) continue;
      const j = (rnd() - 0.5) * 24;
      g.fillStyle = `rgba(${c[0]+j|0},${c[1]+j|0},${c[2]+j|0},${c[3] === undefined ? 1 : c[3]})`;
      g.fillRect((n % 4) * 16 + x, (n >> 2) * 16 + y, 1, 1);
    }
  };
  tile(0, () => [95, 170, 60]);
  tile(1, (x, y) => y < 3 + (x * 7 % 3) ? [95, 170, 60] : [134, 96, 67]);
  tile(2, () => [134, 96, 67]);
  tile(3, () => [128, 128, 132]);
  tile(4, (x, y) => (y % 4 === 3 || (x === (y >> 2) * 5 % 16)) ? [110, 82, 45] : [180, 140, 82]);
  tile(5, x => x % 4 === 0 ? [72, 52, 30] : [110, 82, 48]);
  tile(6, (x, y) => { const r = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) | 0; return r % 3 === 1 ? [120, 90, 52] : [176, 140, 88]; });
  tile(7, () => rnd() < 0.18 ? null : [52, 122, 44]);
  tile(8, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 || (x === y && x > 2 && x < 7)) ? [225, 245, 255] : null);
  tile(9, (x, y) => (y % 4 === 3 || (x + (y >> 2 & 1) * 4) % 8 === 7) ? [190, 185, 175] : [170, 72, 56]);
  tile(10, () => [222, 205, 145]);
  tile(11, () => [50, 110, 210, 0.65]);
})();

/* ---------- world ---------- */
let world = new Uint8Array(W * H * D), seed = 1, edits = {};
const idx = (x, y, z) => x + W * (z + D * y);
const inside = (x, y, z) => x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D;
const get = (x, y, z) => inside(x, y, z) ? world[idx(x, y, z)] : AIR;
const solid = b => b !== AIR && b !== WATER;

function hash(x, z) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const groundAt = (x, z) => Math.floor(6 + noise(x / 24, z / 24) * 14 + noise(x / 8, z / 8) * 4);

function generate() {
  world.fill(AIR);
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
    const h = groundAt(x, z);
    for (let y = 0; y <= Math.max(h, SEA); y++) {
      let b = WATER;
      if (y <= h) b = y < h - 3 ? STONE : h <= SEA + 1 ? SAND : y === h ? GRASS : DIRT;
      world[idx(x, y, z)] = b;
    }
  }
  for (let x = 3; x < W - 3; x++) for (let z = 3; z < D - 3; z++) {
    const h = groundAt(x, z);
    if (h <= SEA + 1 || hash(x * 31 + 5, z * 17 + 9) > 0.012) continue;
    const top = h + 4;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) {
      if (Math.abs(dx) + Math.abs(dz) + Math.max(dy, 0) > 3) continue;
      if (get(x + dx, top + dy, z + dz) === AIR && inside(x + dx, top + dy, z + dz)) world[idx(x + dx, top + dy, z + dz)] = LEAF;
    }
    for (let y = h + 1; y <= top; y++) world[idx(x, y, z)] = LOG;
  }
}

/* ---------- player and saving ---------- */
const P = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: -0.25, fly: false, ground: false };
let selected = GRASS, saveTimer = null;

function save() {
  clearTimeout(saveTimer); saveTimer = null;
  try {
    localStorage.setItem(KEY, JSON.stringify({ seed, edits, p: [P.x, P.y, P.z, P.yaw, P.pitch], fly: P.fly, selected }));
  } catch (e) { flash('Could not save the world'); }
}
const saveSoon = () => { if (!saveTimer) saveTimer = setTimeout(save, 1000); };

function spawn() {
  // nearest dry column to the middle of the map
  for (let r = 0; r < W / 2; r++) for (let a = 0; a < 16; a++) {
    const x = Math.round(W / 2 + r * Math.cos(a / 16 * 6.283)), z = Math.round(D / 2 + r * Math.sin(a / 16 * 6.283));
    if (groundAt(x, z) > SEA) {
      let y = H - 1;
      while (y > 0 && !solid(get(x, y, z))) y--;
      Object.assign(P, { x: x + 0.5, y: y + 1, z: z + 0.5, vy: 0 });
      return;
    }
  }
  Object.assign(P, { x: W / 2, y: H - 4, z: D / 2, vy: 0 });
}

function load(fresh) {
  let data = null;
  if (!fresh) try { data = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  seed = data ? data.seed : 1 + Math.floor(Math.random() * 1e9);
  edits = data ? data.edits : {};
  generate();
  for (const k in edits) world[+k] = edits[k];
  if (data) {
    [P.x, P.y, P.z, P.yaw, P.pitch] = data.p;
    P.fly = data.fly; P.vy = 0; selected = data.selected;
  } else { P.fly = false; P.yaw = 0; P.pitch = -0.25; spawn(); }
}

/* ---------- WebGL ---------- */
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
if (!gl) document.body.textContent = 'This device does not support WebGL.';
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  return p;
}
const prog = program(
  `attribute vec3 pos; attribute vec2 uv; attribute float light; uniform mat4 mvp;
   varying vec2 vUv; varying float vL; varying float vD;
   void main(){ gl_Position = mvp * vec4(pos,1.0); vUv = uv; vL = light; vD = gl_Position.w; }`,
  `precision mediump float; uniform sampler2D tex; uniform float solidColor;
   varying vec2 vUv; varying float vL; varying float vD;
   void main(){
     if (solidColor > 0.5) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
     vec4 c = texture2D(tex, vUv); if (c.a < 0.1) discard;
     float f = clamp((vD - 40.0) / 40.0, 0.0, 1.0);
     gl_FragColor = vec4(mix(c.rgb * vL, vec3(0.557,0.796,1.0), f), c.a);
   }`);
gl.useProgram(prog);
const aPos = gl.getAttribLocation(prog, 'pos'), aUv = gl.getAttribLocation(prog, 'uv'), aLight = gl.getAttribLocation(prog, 'light');
const uMvp = gl.getUniformLocation(prog, 'mvp'), uSolid = gl.getUniformLocation(prog, 'solidColor');
const texture = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, texture);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

// face: normal, 4 corners (bl, br, tr, tl), brightness, tile slot
const FACES = [
  { n: [1,0,0],  c: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]], l: 0.8,  t: 1 },
  { n: [-1,0,0], c: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]], l: 0.8,  t: 1 },
  { n: [0,1,0],  c: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]], l: 1.0,  t: 0 },
  { n: [0,-1,0], c: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]], l: 0.5,  t: 2 },
  { n: [0,0,1],  c: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], l: 0.65, t: 1 },
  { n: [0,0,-1], c: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]], l: 0.65, t: 1 },
];
const CORNER_UV = [[0,1],[1,1],[1,0],[0,0]];
const chunks = new Map();

function buildChunk(cx, cz) {
  const opaque = [], water = [];
  for (let x = cx * CS; x < (cx + 1) * CS; x++) for (let z = cz * CS; z < (cz + 1) * CS; z++) for (let y = 0; y < H; y++) {
    const b = get(x, y, z);
    if (b === AIR) continue;
    for (const f of FACES) {
      const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2];
      if (ny < 0) continue;
      const nb = get(nx, ny, nz);
      const see = nb === AIR || (nb !== b && (nb === WATER || nb === GLASS || nb === LEAF));
      if (!see) continue;
      const t = TILES[b][f.t], out = b === WATER ? water : opaque;
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const c = f.c[i], uv = CORNER_UV[i];
        out.push(x + c[0], y + c[1], z + c[2],
          ((t % 4) + 0.001 + uv[0] * 0.998) / 4, ((t >> 2) + 0.001 + uv[1] * 0.998) / 4, f.l);
      }
    }
  }
  const key = cx + ',' + cz;
  let m = chunks.get(key);
  if (!m) chunks.set(key, m = { o: gl.createBuffer(), w: gl.createBuffer() });
  gl.bindBuffer(gl.ARRAY_BUFFER, m.o); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(opaque), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.w); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(water), gl.STATIC_DRAW);
  m.on = opaque.length / 6; m.wn = water.length / 6;
}
function buildAll() {
  for (let x = 0; x < W / CS; x++) for (let z = 0; z < D / CS; z++) buildChunk(x, z);
}
function setBlock(x, y, z, b) {
  world[idx(x, y, z)] = b; edits[idx(x, y, z)] = b;
  const cx = x / CS | 0, cz = z / CS | 0;
  buildChunk(cx, cz);
  if (x % CS === 0 && cx > 0) buildChunk(cx - 1, cz);
  if (x % CS === CS - 1 && cx < W / CS - 1) buildChunk(cx + 1, cz);
  if (z % CS === 0 && cz > 0) buildChunk(cx, cz - 1);
  if (z % CS === CS - 1 && cz < D / CS - 1) buildChunk(cx, cz + 1);
  saveSoon();
}

/* ---------- camera ---------- */
const FOV = 70 * Math.PI / 180, EYE = 1.6;
function viewProj() {
  const f = 1 / Math.tan(FOV / 2), a = canvas.width / canvas.height, n = 0.05, far = 140;
  const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);
  const r = [cy, 0, -sy], u = [sy * sp, cp, cy * sp], b = [sy * cp, -sp, cy * cp]; // right, up, back
  const e = [P.x, P.y + EYE, P.z], dot = v => v[0] * e[0] + v[1] * e[1] + v[2] * e[2];
  const A = (far + n) / (n - far), B = 2 * far * n / (n - far);
  const m = new Float32Array(16);
  for (let i = 0; i < 3; i++) m.set([r[i] * f / a, u[i] * f, b[i] * A, -b[i]], i * 4);
  m.set([-dot(r) * f / a, -dot(u) * f, -dot(b) * A + B, dot(b)], 12);
  return m;
}
function screenRay(sx, sy) {
  const t = Math.tan(FOV / 2), a = innerWidth / innerHeight;
  const vx = (sx / innerWidth * 2 - 1) * t * a, vy = (1 - sy / innerHeight * 2) * t;
  const cy = Math.cos(P.yaw), s = Math.sin(P.yaw), cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);
  const d = [vx * cy + vy * s * sp - s * cp, vy * cp + sp, -vx * s + vy * cy * sp - cy * cp];
  const len = Math.hypot(...d);
  return d.map(v => v / len);
}
function raycast(dir, reach = 7) {
  const o = [P.x, P.y + EYE, P.z], p = o.map(Math.floor), step = dir.map(Math.sign);
  const delta = dir.map(v => v ? Math.abs(1 / v) : Infinity);
  const next = dir.map((v, i) => v ? (v > 0 ? p[i] + 1 - o[i] : o[i] - p[i]) * delta[i] : Infinity);
  let prev = null, t = 0;
  while (t <= reach) {
    if (solid(get(...p))) return { hit: p.slice(), prev };
    prev = p.slice();
    const i = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2);
    t = next[i]; next[i] += delta[i]; p[i] += step[i];
  }
  return null;
}

/* ---------- building ---------- */
const HW = 0.3, TALL = 1.8;
function overlapsPlayer(x, y, z) {
  return x + 1 > P.x - HW && x < P.x + HW && y + 1 > P.y && y < P.y + TALL && z + 1 > P.z - HW && z < P.z + HW;
}
function placeAt(sx, sy) {
  const r = raycast(screenRay(sx, sy));
  if (!r || !r.prev || !inside(...r.prev) || overlapsPlayer(...r.prev)) return false;
  setBlock(...r.prev, selected);
  return true;
}
function breakAt(sx, sy) {
  const r = raycast(screenRay(sx, sy));
  if (!r || r.hit[1] === 0) return false; // bottom layer stays
  setBlock(...r.hit, AIR);
  return true;
}

/* ---------- movement ---------- */
function blocked(x, y, z) {
  if (x - HW < 0 || x + HW > W || z - HW < 0 || z + HW > D || y < 0) return true;
  for (let bx = Math.floor(x - HW); bx <= Math.floor(x + HW); bx++)
    for (let by = Math.floor(y); by <= Math.floor(y + TALL); by++)
      for (let bz = Math.floor(z - HW); bz <= Math.floor(z + HW); bz++)
        if (solid(get(bx, by, bz))) return true;
  return false;
}
const input = { x: 0, z: 0, jump: false, down: false };
const keys = {};
function update(dt) {
  let mx = input.x + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  let mz = input.z + (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const wet = get(Math.floor(P.x), Math.floor(P.y + 0.5), Math.floor(P.z)) === WATER;
  const speed = P.fly ? 10 : wet ? 2.8 : 4.6;
  const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
  const dx = (mx * c + mz * s) * speed * dt, dz = (-mx * s + mz * c) * speed * dt;
  const up = input.jump || keys.Space;
  if (P.fly) P.vy = (up ? 7 : 0) - (input.down || keys.ShiftLeft ? 7 : 0);
  else if (wet) P.vy = up ? 3 : Math.max(P.vy - 8 * dt, -2.5);
  else {
    if (up && P.ground) P.vy = 8.4;
    P.vy = Math.max(P.vy - 25 * dt, -40);
  }
  if (!blocked(P.x + dx, P.y, P.z)) P.x += dx;
  if (!blocked(P.x, P.y, P.z + dz)) P.z += dz;
  P.ground = false;
  let dy = P.vy * dt;
  while (dy !== 0) {
    const s2 = Math.max(-0.4, Math.min(0.4, dy));
    if (blocked(P.x, P.y + s2, P.z)) {
      if (s2 < 0) { P.ground = true; if (!blocked(P.x, Math.floor(P.y), P.z)) P.y = Math.floor(P.y); }
      P.vy = 0; break;
    }
    P.y += s2; dy -= s2;
  }
  P.y = Math.min(P.y, H + 8);
}

/* ---------- drawing ---------- */
const outline = gl.createBuffer();
function bindMesh(buf) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.enableVertexAttribArray(aPos); gl.enableVertexAttribArray(aUv); gl.enableVertexAttribArray(aLight);
  gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
  gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 24, 12);
  gl.vertexAttribPointer(aLight, 1, gl.FLOAT, false, 24, 20);
}
let breaking = null; // block being held down
function draw() {
  const scale = Math.min(devicePixelRatio || 1, 1.5);
  const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
  gl.clearColor(0.557, 0.796, 1, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
  gl.uniformMatrix4fv(uMvp, false, viewProj());
  gl.uniform1f(uSolid, 0);
  gl.disable(gl.BLEND);
  for (const m of chunks.values()) if (m.on) { bindMesh(m.o); gl.drawArrays(gl.TRIANGLES, 0, m.on); }
  if (breaking) {
    const lines = [];
    const [x, y, z] = breaking;
    const e = -0.004, E = 1.004;
    const v = i => [x + (i & 1 ? E : e), y + (i & 2 ? E : e), z + (i & 4 ? E : e), 0, 0, 0];
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) lines.push(...v(i), ...v(i | bit));
    bindMesh(outline); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.STREAM_DRAW);
    gl.uniform1f(uSolid, 1); gl.drawArrays(gl.LINES, 0, lines.length / 6); gl.uniform1f(uSolid, 0);
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.CULL_FACE); gl.depthMask(false);
  for (const m of chunks.values()) if (m.wn) { bindMesh(m.w); gl.drawArrays(gl.TRIANGLES, 0, m.wn); }
  gl.depthMask(true);
}

/* ---------- controls ---------- */
const $ = id => document.getElementById(id);
let paused = false, hintTimer;
function flash(text) {
  const h = $('hint');
  if (text) h.textContent = text;
  h.style.opacity = 1;
  clearTimeout(hintTimer); hintTimer = setTimeout(() => h.style.opacity = 0, 5000);
}
function releaseAll() {
  input.x = input.z = 0; input.jump = input.down = false;
  for (const k in keys) keys[k] = false;
  for (const t of touches.values()) { clearTimeout(t.timer); clearInterval(t.repeat); }
  touches.clear(); breaking = null; stickId = null; $('knob').style.transform = '';
}

const touches = new Map();
canvas.addEventListener('pointerdown', e => {
  if (e.button === 2) { breakAt(e.clientX, e.clientY); return; }
  canvas.setPointerCapture(e.pointerId);
  const t = { sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, moved: false, held: false };
  t.timer = setTimeout(() => {
    t.held = true;
    const mine = () => {
      breakAt(t.x, t.y);
      const r = raycast(screenRay(t.x, t.y));
      breaking = r && r.hit;
    };
    const r = raycast(screenRay(t.x, t.y));
    breaking = r && r.hit;
    mine();
    t.repeat = setInterval(mine, 350);
  }, 350);
  touches.set(e.pointerId, t);
});
canvas.addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId);
  if (!t) return;
  if (!t.moved && Math.hypot(e.clientX - t.sx, e.clientY - t.sy) > 12) {
    t.moved = true;
    if (!t.held) clearTimeout(t.timer);
  }
  if (t.moved) {
    P.yaw -= (e.clientX - t.x) * 0.006;
    P.pitch = Math.max(-1.55, Math.min(1.55, P.pitch - (e.clientY - t.y) * 0.006));
    saveSoon();
  }
  t.x = e.clientX; t.y = e.clientY;
});
function endTouch(e) {
  const t = touches.get(e.pointerId);
  if (!t) return;
  clearTimeout(t.timer); clearInterval(t.repeat);
  if (t.held) breaking = null;
  else if (!t.moved && e.type === 'pointerup') placeAt(t.x, t.y);
  touches.delete(e.pointerId);
}
canvas.addEventListener('pointerup', endTouch);
canvas.addEventListener('pointercancel', endTouch);
addEventListener('contextmenu', e => e.preventDefault());

let stickId = null;
const stick = $('stick'), knob = $('knob');
function moveStick(e) {
  const r = stick.getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / 45, y = (e.clientY - r.top - r.height / 2) / 45;
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  input.x = x; input.z = y;
  knob.style.transform = `translate(${x * 36}px,${y * 36}px)`;
}
stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e); });
for (const type of ['pointerup', 'pointercancel']) stick.addEventListener(type, e => {
  if (e.pointerId !== stickId) return;
  stickId = null; input.x = input.z = 0; knob.style.transform = '';
});
function holdButton(id, field) {
  const b = $(id);
  b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); input[field] = true; });
  for (const type of ['pointerup', 'pointercancel']) b.addEventListener(type, () => input[field] = false);
}
holdButton('jump', 'jump'); holdButton('down', 'down');
function showFly() {
  $('down').style.display = P.fly ? 'flex' : 'none';
  $('fly').textContent = P.fly ? 'WALK' : 'FLY';
  $('jump').textContent = P.fly ? 'UP' : 'JUMP';
}
$('fly').addEventListener('pointerdown', () => { P.fly = !P.fly; P.vy = 0; showFly(); saveSoon(); });

function buildBar() {
  const bar = $('bar');
  bar.innerHTML = '';
  for (const b of PALETTE) {
    const slot = document.createElement('div');
    slot.className = 'slot' + (b === selected ? ' on' : '');
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const t = TILES[b][1];
    c.getContext('2d').drawImage(atlas, (t % 4) * 16, (t >> 2) * 16, 16, 16, 0, 0, 16, 16);
    slot.appendChild(c);
    slot.addEventListener('click', () => { selected = b; buildBar(); saveSoon(); });
    bar.appendChild(slot);
  }
}
function setMenu(open) {
  paused = open; releaseAll();
  $('menu').style.display = open ? 'flex' : 'none';
  $('newWorld').textContent = 'New world';
  if (open) save();
}
$('menuBtn').addEventListener('click', () => setMenu(true));
$('resume').addEventListener('click', () => setMenu(false));
$('newWorld').addEventListener('click', () => {
  const b = $('newWorld');
  if (b.textContent === 'New world') { b.textContent = 'Tap again to erase world'; return; }
  load(true); buildAll(); buildBar(); showFly(); save(); setMenu(false);
});
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyF') { P.fly = !P.fly; P.vy = 0; showFly(); }
  if (e.code === 'Escape') setMenu(!paused);
  const n = +e.key;
  if (n >= 1 && n <= PALETTE.length) { selected = PALETTE[n - 1]; buildBar(); }
});
addEventListener('keyup', e => keys[e.code] = false);

// called by the Android app
window.onBack = () => { if (paused) return false; setMenu(true); return true; };
window.onAppPause = () => { releaseAll(); save(); };
addEventListener('pagehide', save);

/* ---------- start ---------- */
load(false); buildAll(); buildBar(); showFly(); flash();
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!paused) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
