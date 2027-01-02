/* The studio: a drawn blueprint that folds up into a furnished room and becomes the menu.
   Everything is made from code, including the textures. One number (0 to 1) drives it. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { createMe } from './walk.js?v=6';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (...a) => new THREE.Vector3(...a);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- procedural noise, and the PBR maps made from it ---------- */
const lattice = Float32Array.from({ length: 65536 }, rnd);
const noise = (x, y, wrap) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const g = (a, b) => lattice[(((a % wrap) + wrap) % wrap) + (((b % wrap) + wrap) % wrap) * 256]; const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x, y, f, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f, f); f *= 2; a *= .5; } return s / (1 - .5 ** o); };
/* each recipe returns [brightness, height, roughness] for a point of the tile */
const RECIPES = {
  wood: (x, y) => { const warp = fbm(x, y, 4, 3), ring = Math.sin((y * 9 + warp * 2.2) * 6.283) * .5 + .5, grain = noise(x * 6, y * 128, 128) * .6 + noise(x * 12, y * 256, 256) * .4, h = ring * .35 + grain * .65; return [.72 + h * .34, h, .42 + (1 - h) * .3]; },
  plaster: (x, y) => { const n = fbm(x, y, 6, 5), s = fbm(x, y, 32, 3); return [.9 + n * .13, n * .55 + s * .45, .82 + s * .16]; },
  cloth: (x, y) => { const a = Math.sin(x * 6.283 * 26), b = Math.sin(y * 6.283 * 26), w = Math.max(a * Math.sign(b), 0), n = fbm(x, y, 8, 3); return [.78 + w * .16 + n * .14, w * .8 + n * .2, .95]; },
  glaze: (x, y) => { const n = fbm(x, y, 8, 4); return [.92 + n * .1, n, .2 + n * .22]; },
  straw: (x, y) => { const w = Math.sin(x * 6.283 * 40) * .5 + .5, k = Math.sin(y * 6.283 * 10 + Math.floor(x * 40) * 2.1) * .5 + .5, n = fbm(x, y, 8, 4); return [.8 + w * .1 + n * .14, w * .7 + k * .3, .72 + n * .2]; },
  moss: (x, y) => { const n = fbm(x, y, 10, 5), b = fbm(x, y, 40, 2); return [.62 + n * .3 + b * .22, n * .5 + b * .5, .95]; },
  /* finer ones for what I am wearing */
  denim: (x, y) => { const t = Math.sin((x + y) * 6.283 * 30) * .5 + .5, n = fbm(x, y, 16, 3), fade = fbm(x, y, 4, 3); return [.66 + t * .2 + n * .14 + fade * .16, t * .7 + n * .3, .8 + n * .2]; },
  crepe: (x, y) => { const n = fbm(x, y, 32, 3), w = Math.sin(x * 6.283 * 40) * Math.sin(y * 6.283 * 40) * .5 + .5; return [.84 + n * .16 + w * .06, n * .6 + w * .4, .68 + n * .3]; },
  skin: (x, y) => { const n = fbm(x, y, 40, 2), soft = fbm(x, y, 5, 3); return [.95 + soft * .08, n, .42 + n * .2 + soft * .1]; }
};
const PX = 256, maps = {};
for (const [name, f] of Object.entries(RECIPES)) { const col = new Uint8Array(PX * PX * 4), bump = new Uint8Array(PX * PX * 4), rough = new Uint8Array(PX * PX * 4);
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) { const [c, h, r] = f(x / PX, y / PX), i = (y * PX + x) * 4; col[i] = col[i + 1] = col[i + 2] = clamp(c) * 255; bump[i] = bump[i + 1] = bump[i + 2] = clamp(h) * 255; rough[i + 1] = clamp(r) * 255; col[i + 3] = bump[i + 3] = rough[i + 3] = 255; }
  const tex = d => { const t = new THREE.DataTexture(d, PX, PX); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  maps[name] = { map: tex(col), bumpMap: tex(bump), roughnessMap: tex(rough) }; }

/* ---------- the drawing: ink in the red channel, correction pencil in green ---------- */
const HX = 7, HZ = 3.6, H = 3.6, PW = 34, PH = 21;
/* one maple leaf, used for the trees, the falling leaves, the curtain and the plan */
const MAPLE = [[16, 1.2], [18.7, 6.4], [21.6, 5.2], [20, 13.6], [24.6, 8.8], [25.9, 11.2], [30.4, 10.4], [28.9, 14.6], [31, 16.2], [23.4, 20.9], [24.6, 24.4], [16.6, 23], [16.5, 30]];
const GX = 2.6; /* half of the opening to the garden */
const mapleAt = (k, x = 0, y = 0) => [...MAPLE, ...MAPLE.slice(1).reverse().map(([a, b]) => [32 - a, b])].map(([a, b]) => [x + (a - 16) * k, y + (b - 16) * k]);
function blueprint(px) {
  const c = document.createElement('canvas'); c.width = PW * px; c.height = PH * px; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.scale(px, px); g.translate(PW / 2, PH / 2); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  const ink = a => `rgba(255,0,0,${a})`, red = a => `rgba(0,255,0,${a})`;
  const line = (pts, s = ink(.7), w = .012, dash = []) => { g.strokeStyle = s; g.lineWidth = w * 2.1; g.setLineDash(dash); g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]); };
  const rect = (x, y, w, h, s, lw, d) => line([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], s, lw, d);
  const ring = (x, y, r, s = ink(.7), w = .012, d = []) => { g.strokeStyle = s; g.lineWidth = w * 1.6; g.setLineDash(d); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.setLineDash([]); };
  const text = (t, x, y, size = .13, s = ink(.85), al = 'center', rot = 0, weight = 500) => { g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = s; g.font = `${weight} ${size * 14}px ui-monospace,Consolas,monospace`; g.scale(.1, .1); g.textAlign = al; g.fillText(t, 0, 0); g.restore(); };
  for (let x = -17; x <= 17; x += .5) line([[x, -10.5], [x, 10.5]], ink(x % 2 ? .02 : .06), .006);
  for (let y = -10.5; y <= 10.5; y += .5) line([[-17, y], [17, y]], ink(y % 2 ? .02 : .06), .006);
  rect(-16.3, -9.9, 32.6, 19.8, ink(.6), .02); rect(-16.14, -9.74, 32.28, 19.48, ink(.35), .008);
  /* hatched walls, open to the garden in the middle */
  const hatch = (x, y, w, h) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); for (let i = -h; i < w + h; i += .09) line([[x + i, y], [x + i - h, y + h]], ink(.55), .01); g.restore(); rect(x, y, w, h, ink(.95), .024); };
  hatch(-HX - .22, -HZ - .22, HX - GX + .22, .2); hatch(GX, -HZ - .22, HX - GX + .22, .2); hatch(-HX - .22, -HZ, .2, HZ * 2 + .2); hatch(HX + .02, -HZ, .2, HZ * 2 + .2);
  for (const k of [-1, 1]) { rect(k > 0 ? GX - 1 : -GX, -HZ - .16, 1, .06, ink(.9)); rect(k > 0 ? GX - 1.1 : -GX + .1, -HZ - .08, 1, .06, ink(.7)); }
  /* where the walls will unfold to */
  rect(-HX - H, -HZ, H - .24, HZ * 2, ink(.4), .012, [.12, .09]); rect(HX + .24, -HZ, H - .24, HZ * 2, ink(.4), .012, [.12, .09]);
  text('GALLERY WALL, FOLDS UP', -HX - H + .45, 0, .14, ink(.7), 'center', -Math.PI / 2); text('EAST WALL, FOLDS UP', HX + H - .4, 0, .14, ink(.7), 'center', Math.PI / 2);
  /* veranda and garden */
  rect(-GX, -HZ - 1.2, GX * 2, .95, ink(.8), .016); for (let i = 1; i < 4; i++) line([[-GX, -HZ - 1.2 + i * .24], [GX, -HZ - 1.2 + i * .24]], ink(.4), .01); text('VERANDA', 0, -HZ - .62, .13, ink(1), 'center', 0, 700);
  const leaf = (x, y, k, a = ink(.8)) => line([...mapleAt(k, x, y), mapleAt(k, x, y)[0]], a, .012);
  for (const [x, y, r] of [[-1.9, -7.1, 1.25], [3.5, -7.7, .95]]) { ring(x, y, r, ink(.6), .012, [.16, .08]); leaf(x, y, .032); } ring(-3.9, -6.2, .1); g.strokeStyle = ink(.8); g.lineWidth = .025; g.beginPath(); g.ellipse(-4.1, -6.3, 1.2, .62, .2, 0, 7); g.stroke(); text('POND', -4.1, -6.2, .13);
  for (let i = 0; i < 4; i++) ring(1.2, -6.5, .3 + i * .2, ink(.45)); rect(1.95, -5.75, .36, .36, ink(.8)); [[-.1, -5.3], [.2, -5.95], [-.15, -6.6], [.3, -7.25]].forEach(([x, y]) => ring(x, y, .2, ink(.7))); text('GARDEN', 0, -9.05, .17, ink(1), 'center', 0, 700); line([[-7, -8.7], [7, -8.7]], ink(.7), .02, [.05, .09]);
  /* dimensions */
  const dim = (x1, y1, x2, y2, t, off = -.12) => { line([[x1, y1], [x2, y2]], ink(.75), .011); const v = x1 === x2; for (const [x, y] of [[x1, y1], [x2, y2]]) line([[x - .11, y + .11], [x + .11, y - .11]], ink(.95), .022); text(t, (x1 + x2) / 2 + (v ? off : 0), (y1 + y2) / 2 + (v ? 0 : off), .15, ink(.9), 'center', v ? -Math.PI / 2 : 0); };
  dim(-HX, HZ + .6, HX, HZ + .6, '14,000 mm'); dim(-HX, HZ + 1.2, -GX, HZ + 1.2, '4,400 GALLERY'); dim(-GX, HZ + 1.2, GX, HZ + 1.2, '5,200 OPEN TO THE GARDEN'); dim(GX, HZ + 1.2, HX, HZ + 1.2, '4,400 WORK + TATAMI'); dim(-HX - .55, -HZ, -HX - .55, HZ, '7,200 mm');
  [[-HX, 'A'], [-GX, 'B'], [GX, 'C'], [HX, 'D']].forEach(([x, t]) => { line([[x, HZ + 1.35], [x, HZ + 1.85]], ink(.5), .01, [.12, .05, .02, .05]); ring(x, HZ + 2.1, .24, ink(.85), .016); text(t, x, HZ + 2.18, .17, ink(.95), 'center', 0, 700); });
  /* names of things */
  [['TOKONOMA', -5.85, -2.5], ['BOOKSHELF', -3.65, -2.75], ['WORK DESK', 4.75, -2.1], ['ROUND WINDOW', 4.75, -3.95], ['CITY OF EVANTHE (FLOATS)', 0, 2.25], ['KOTATSU', 4.9, 2.5], ['CAT', 3.25, 3.05], ['PARKING MODEL', -3.5, 3.05], ['LOST + FOUND', -5.15, 3.42], ['MODELS', -4.9, -.05], ['BENCH', -4.75, 2.1], ['LETTERS', -1.85, -2.35], ['CABINET', 5.85, -.95]].forEach(([t, x, y]) => text(t, x, y, .13, ink(1), 'center', 0, 700));
  /* furniture, seen from above */
  const at = (x, y, a, f) => { g.save(); g.translate(x, y); g.rotate(a); f(); g.restore(); };
  for (const [q, d] of [[1.75, []], [1.48, []], [1.12, [.1, .07]]]) ring(0, .3, q, ink(.6), .012, d); ring(0, .3, .6, ink(.45), .01, [.05, .05]); 
  rect(-6.8, -3.56, 1.95, .76, ink(.95), .02); rect(-6.2, -3.5, .7, .06); ring(-5.15, -3.15, .1);
  rect(-4.45, -3.56, 1.6, .42, ink(.95), .02); for (let i = 0; i < 17; i++) line([[-4.38 + i * .088, -3.5], [-4.38 + i * .088 + (i % 5 === 3 ? .03 : 0), -3.23]], ink(.7));
  at(4.75, -1.35, 0, () => { rect(-1.65, -2.125, 3.3, 1.05, ink(.95), .02); rect(-.51, -1.86, 1.02, .06, ink(.95)); rect(-.31, -1.44, .62, .2, ink(.7)); rect(-1.24, -1.55, .23, .3, ink(.8)); ring(-.82, -1.3, .08); rect(.6, -1.56, .33, .43, ink(.8)); rect(.93, -1.56, .33, .43, ink(.8)); ring(1.45, -1.88, .2); }); ring(2.72, -2.25, .27, ink(.95), .018);
  rect(6.43, -2.2, .5, 1.7, ink(.95), .02); rect(6.5, -1.99, .3, .62); rect(6.5, -1.15, .22, .44);
  for (let r = 0; r < 3; r++) { const o = r % 2 ? 1.05 : 2.1; rect(2.75, -.12 + r * 1.2, o, 1.2, ink(.5), .014); rect(2.75 + o, -.12 + r * 1.2, 4.2 - o, 1.2, ink(.5), .014); }
  rect(4.05, .92, 1.3, 1.05, ink(.95), .02); rect(3.8, .68, 1.8, 1.53, ink(.6), .012, [.1, .06]); ring(3.3, 2.45, .42, ink(.95), .018); rect(6, 1.1, .6, .6, ink(.7));
  for (const y of [-1.5, -.2, 1.15]) rect(-6.96, y - .42, .07, .84, ink(.95), .016); ring(-4.9, -.55, .29, ink(.95), .018); rect(-4.95, .6, .4, 1.3, ink(.8), .016); at(-3.5, 2.25, .2, () => { rect(-.6, -.4, 1.2, .8, ink(.95), .018); for (let i = 0; i < 6; i++) { line([[-.42 + i * .168, -.28], [-.42 + i * .168, -.06]]); line([[-.42 + i * .168, .06], [-.42 + i * .168, .28]]); } });
  at(-5.15, 2.8, -.4, () => { rect(-.4, -.28, .8, .56, ink(.95), .018); line([[-.4, -.28], [.4, .28]], ink(.5)); line([[-.4, .28], [.4, -.28]], ink(.5)); }); at(-2.05, -2.85, -.4, () => rect(-.15, -.23, .3, .46, ink(.95), .016)); for (const x of [-GX, GX]) { g.fillStyle = ink(.9); g.fillRect(x - .08, -.48, .16, .16); rect(x - .03, -3.55, .06, 1, ink(.9)); }
  /* construction pencil */
  [[[-12.5, -4.6], [0, .3]], [[13, -3.2], [4.7, 1.45]], [[0, -9.4], [0, 7]], [[-9.5, 7.4], [4.2, -6.6]]].forEach(l => line(l, red(.8), .013, [.14, .1]));
  [[0, .3], [4.7, 1.45], [-GX, -HZ], [GX, -HZ]].forEach(([x, y]) => { g.fillStyle = red(1); g.beginPath(); g.arc(x, y, .06, 0, 7); g.fill(); });
  g.strokeStyle = red(.8); g.lineWidth = .024; g.beginPath(); g.ellipse(4.75, -3.72, .95, .36, .03, 0, 6.1); g.stroke(); text('moon window!', 8, -4.5, .2, red(1), 'left', -.06); line([[7.9, -4.5], [5.75, -3.85]], red(.9), .014);
  /* small sketches in the margins */
  const fig = (n, t, x, y) => { text(`FIG. ${n}`, x, y, .12, ink(.95), 'left', 0, 700); text(t, x, y + .25, .11, ink(.75), 'left'); };
  const sketch = (x, y, k, f) => { g.save(); g.translate(x, y); g.scale(k, k); f(); g.restore(); };
  sketch(12.6, 6, 1.35, () => { for (const [w, h, y] of [[2, .22, 0], [1.5, .22, .22], [.9, .2, .44], [.4, .2, .64]]) rect(-w / 2, y, w, h, ink(.8), .014); [[-.6, .34], [-.15, .5], [.4, .3]].forEach(([x, h]) => { rect(x, -h, .26, h, ink(.8), .014); line([[x - .06, -h], [x + .13, -h - .26], [x + .32, -h]], ink(.8), .014); }); ring(.72, -.5, .17, ink(.6)); fig('01', 'FLOATING ISLAND', -1, 1.25); });
  sketch(12.4, -6.6, 1.4, () => { rect(-.9, -.8, 1.8, 1.3, ink(.8), .016); for (let i = 1; i < 4; i++) line([[-.9 + i * .45, -.8], [-.9 + i * .45, .5]], ink(.6)); for (let i = 1; i < 5; i++) line([[-.9, -.8 + i * .26], [.9, -.8 + i * .26]], ink(.6)); fig('02', 'PAPER SCREEN', -.9, .85); });
  sketch(-14.9, 5.2, 1.3, () => { ['..ccccc', '.....ccc', '......ccc', '.....b.cc', '....b..cc', '...b...cc', '..b.....c', '.b.......'].forEach((r, y) => [...r].forEach((k, x) => k !== '.' && rect(x * .16, y * .16, .16, .16, ink(.8), .012))); fig('03', 'SCYTHE, 16 PX GRID', 0, 1.6); });
  sketch(-13.4, -6.8, 1.3, () => { leaf(0, 0, .055); fig('04', 'MAPLE, OUTSIDE', -.8, 1.25); });
  /* north, scale, title block */
  sketch(-6.5, 7.6, 1.5, () => { ring(0, 0, .3, ink(.85), .016); line([[-.42, 0], [.42, 0]], ink(.6)); line([[0, .42], [0, -.5]], ink(.9), .016); g.fillStyle = ink(.95); g.beginPath(); g.moveTo(0, -.5); g.lineTo(.09, -.18); g.lineTo(-.09, -.18); g.fill(); text('N', 0, -.6, .16, ink(.95), 'center', 0, 700); });
  for (let i = 0; i < 4; i++) { g.fillStyle = ink(i % 2 ? .12 : .95); g.fillRect(-4.6 + i, 7.6, 1, .11); rect(-4.6 + i, 7.6, 1, .11, ink(.9), .01); text(i + '', -4.6 + i, 7.95, .12, ink(.8)); } text('4 m', -.6, 7.95, .12, ink(.8));
  rect(1.6, 7, 5.2, 1.4, ink(.9), .02); text("FALISHA'S HOUSE", 1.85, 7.42, .2, ink(1), 'left', 0, 700); text('PLAN 02, GALLERY + GARDEN', 1.85, 7.78, .12, ink(.85), 'left'); text('SCALE 1:50   DIM: MM', 1.85, 8.1, .12, ink(.85), 'left');
  g.fillStyle = red(.95); g.fillRect(5.85, 7.35, .7, .7); g.globalCompositeOperation = 'destination-out'; text('FQ', 6.2, 7.82, .27, '#000', 'center', 0, 800); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) ring(9.4, 6.4, .7 + i * .024, red(.16), .03 - i * .006);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 16; return t;
}

export async function start({ progress, onLost, onStep, onOpen, onNear }) {
  /* built in short steps, so the loading animation keeps moving in between */
  const beat = k => { onStep(k); return new Promise((ok, no) => setTimeout(() => document.documentElement.classList.contains('room3d') ? ok() : no(Error('The studio was closed while loading')), 12)); };
  await beat(0);
  const canvas = document.getElementById('room3d'), stage = canvas.parentElement;
  const links = Object.fromEntries([...document.querySelectorAll('#objs>*')].map(a => [a.dataset.obj, a]));
  const small = matchMedia('(max-width:980px)'), lite = small.matches || matchMedia('(pointer:coarse)').matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(); scene.fog = new THREE.Fog('#fff', 10, 40);
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 120);

  /* ---------- one material recipe: clay to colour, subsurface light, fresnel rim ---------- */
  const U = { uSweep: { value: -9 }, uClay: { value: new THREE.Color() }, uSun: { value: V() }, uSunColor: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }, uTime: { value: 0 } };
  const mats = [];
  const paint = (color, kind, extra = {}, sss = 0) => {
    const { bump = 1, ...rest } = extra, m = new THREE.MeshStandardMaterial({ color, roughness: kind ? 1 : .7, ...(kind ? { ...maps[kind], bumpScale: bump * 2 } : {}), ...rest });
    m.defines = { ...m.defines, SSS: sss.toFixed(2) }; m.userData.tiled = !!kind;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, m.userData.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 atP=vec4(transformed,1.);\n#ifdef USE_INSTANCING\natP=instanceMatrix*atP;\n#endif\nvAt=(modelMatrix*atP).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;uniform float uSweep,uTime;uniform vec3 uClay,uSun,uSunColor,uRim;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat painted=1.-smoothstep(uSweep-.6,uSweep,vAt.x+vAt.y*.25);\ndiffuseColor.rgb=mix(uClay,diffuseColor.rgb,painted);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance*=painted;
          vec3 toEye=normalize(vViewPosition),sunV=normalize((viewMatrix*vec4(uSun,0.)).xyz);
          if(SSS>0.){float through=pow(clamp(dot(toEye,-normalize(sunV+normal*.45)),0.,1.),2.5)+.28*clamp(.5-.5*dot(normal,sunV),0.,1.);totalEmissiveRadiance+=diffuseColor.rgb*uSunColor*through*SSS*painted;}
          totalEmissiveRadiance+=uRim*pow(1.-clamp(dot(nonPerturbedNormal,toEye),0.,1.),4.);
          float edge=smoothstep(.5,0.,abs(vAt.x+vAt.y*.25-uSweep+.3));totalEmissiveRadiance+=vec3(1.,.62,.22)*edge*.8*step(-9.6,uSweep)*step(uSweep,9.6);`);
      m.userData.patch?.(s);
      /* one invalid pixel would be spread over the whole picture by the bloom */
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb=min(max(gl_FragColor.rgb,vec3(0.)),vec3(40.));'); };
    m.customProgramCacheKey = () => 'studio' + sss + (m.userData.key || ''); mats.push(m); return m; };
  const ink = new THREE.LineBasicMaterial({ transparent: true });
  const C = { wood: paint('#9C5C34', 'wood'), dark: paint('#6B4029', 'wood'), pale: paint('#C99A63', 'wood'), wall: paint('#E6C49A', 'plaster', { side: THREE.DoubleSide, bump: .7 }),
    rust: paint('#A83E24', 'glaze'), mustard: paint('#D08F24', 'glaze'), olive: paint('#5C6A33', 'glaze'), plum: paint('#6B2C35', 'glaze'), cream: paint('#F4E6CE', 'glaze'), metal: paint('#C9A15A', 'glaze', { metalness: .85, roughness: .55 }),
    black: paint('#1F1713', null, { roughness: .35 }), rugA: paint('#73303A', 'cloth'), rugB: paint('#CB8A2C', 'cloth'), linen: paint('#EAD8BC', 'cloth'), green: paint('#6E9A50', 'cloth'), road: paint('#5F5D5A', 'plaster'), indigo: paint('#2E2850', 'glaze'), fur: paint('#D98B45', 'cloth', { bump: .5 }), furW: paint('#FBEBD6', 'cloth', { bump: .5 }),
    leaf: paint('#5E7F3A', null, { side: THREE.DoubleSide }, .9), maple: paint('#C2502A', null, { side: THREE.DoubleSide }, 1.1), amber: paint('#DE9A30', null, { side: THREE.DoubleSide }, 1.1), straw: paint('#CDBF88', 'straw', { bump: .8 }), moss: paint('#66793A', 'moss', { bump: 1.4 }), stone: paint('#98948A', 'plaster', { bump: 1.6 }), sand: paint('#E6DAC2', 'plaster', { bump: .6 }), water: paint('#2F4F55', null, { roughness: .08, metalness: .35 }), bamboo: paint('#B49A58', 'glaze'), gallery: paint('#F1E4CD', 'plaster', { side: THREE.DoubleSide, bump: .5 }), slate: paint('#4A4A52', 'plaster', { bump: .8, roughness: .8 }), deep: paint('#4B5140', 'plaster', { bump: .7 }), noren: paint('#2F3A5C', 'cloth', { side: THREE.DoubleSide, bump: .5 }, .35), shoji: paint('#FFF3DC', null, { side: THREE.DoubleSide, emissive: '#FFD9A0', emissiveIntensity: 1, roughness: .95 }, .45),
    sheet: paint('#F7EEDF', null, { side: THREE.DoubleSide }, .5), blossom: paint('#ffffff', null, {}, .5) };

  /* textured parts get world-sized UVs, so grain keeps its scale on every object */
  const tile = geo => { const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)), a = [p.getX(i), p.getY(i), p.getZ(i)]; let u, v; if (y >= x && y >= z) { u = a[0]; v = a[2]; } else if (x >= z) { u = a[2]; v = a[1]; } else { u = a[0]; v = a[1]; } geo.computeBoundingBox(); const s = geo.boundingBox.getSize(V()); if (s.y > Math.max(s.x, s.z) * 1.6) [u, v] = [v, u]; uv[i * 2] = u * .8; uv[i * 2 + 1] = v * .8; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; };
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, opt = {}) => { if (mat.userData.tiled && !geo.userData.tiled) { tile(geo); geo.userData.tiled = 1; }
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (opt.r) m.rotation.set(...opt.r); if (opt.s) m.scale.set(...opt.s); m.castShadow = opt.cast !== false; m.receiveShadow = true;
    if (opt.line !== false) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), ink)); parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const picture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const lit = (t, k = .6) => paint('#ffffff', null, { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: k, roughness: .25 });
  const print = t => paint('#ffffff', null, { map: t, roughness: .8 });
  const load = src => { const t = new THREE.TextureLoader().load(src); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const keep = new Set(), own = o => { keep.add(o); return o; };

  await beat(0.05);
  /* ---------- the paper ---------- */
  const paperMat = new THREE.MeshStandardMaterial({ map: blueprint(lite ? 72 : 120), bumpMap: maps.plaster.bumpMap, bumpScale: 1.2, roughness: .95 });
  const PU = { uPaper: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uRed: { value: new THREE.Color() } };
  paperMat.onBeforeCompile = s => { Object.assign(s.uniforms, PU); s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvBumpMapUv*=9.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPaper,uInk,uRed;').replace('#include <map_fragment>', 'vec4 plan=texture2D(map,vMapUv);float fibre=texture2D(bumpMap,vBumpMapUv).r;diffuseColor.rgb=mix(mix(uPaper*(.93+fibre*.12),uInk,pow(plan.r,.5)),uRed,pow(plan.g,.7));'); };
  const paper = own(new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), paperMat)); paper.rotation.x = -Math.PI / 2; paper.position.y = -.09; paper.receiveShadow = true; scene.add(paper);
  const under = own(new THREE.Mesh(new THREE.PlaneGeometry(200, 140), new THREE.MeshBasicMaterial())); under.rotation.x = -Math.PI / 2; under.position.y = -.12; scene.add(under);
  /* things left on the drawing */
  const deskTop = group(scene); own(deskTop);
  const pencil = group(deskTop, 8.6, -.02, 5.6); pencil.rotation.y = .5; add(pencil, cyl(.05, .05, 1.5, 6), C.mustard, 0, 0, 0, { r: [0, 0, Math.PI / 2], line: false }); add(pencil, cyl(.05, .008, .18, 6), C.linen, .84, 0, 0, { r: [0, 0, Math.PI / 2], line: false }); add(pencil, cyl(.05, .05, .1, 12), C.rust, -.8, 0, 0, { r: [0, 0, Math.PI / 2], line: false });
  for (const [x, z, r] of [[9.2, -4.9, .26], [9.7, -4.5, .18], [-8.3, 5.6, .2]]) add(deskTop, ball(r, 18, 12), C.black, x, -.09 + r * .4, z, { s: [1.2, .55, .9], line: false });

  await beat(0.1);
  /* ---------- shell: walls lie on the drawing and hinge up ---------- */
  const U2 = { uMirror: { value: null }, uMirrorAt: { value: new THREE.Matrix4() }, uGloss: { value: lite ? 0 : 1 } };
  const floorMat = paint('#A9713F', 'wood', { bump: 1.2 }); floorMat.userData.uniforms = U2; floorMat.userData.key = 'floor';
  floorMat.userData.patch = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirrorAt;varying vec4 vMirror;').replace('vAt=(modelMatrix', 'vMirror=uMirrorAt*(modelMatrix*atP);vAt=(modelMatrix');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMirror;uniform float uGloss;varying vec4 vMirror;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat board=floor(vAt.x*2.2);float cut=fract(vAt.x*2.2);diffuseColor.rgb*=.82+.3*fract(sin(board*91.7+floor((vAt.z+board*.7)*.55)*17.3)*43758.5);diffuseColor.rgb*=1.-.55*(1.-smoothstep(0.,.025,min(cut,1.-cut)));')
      .replace('#include <opaque_fragment>', 'if(uGloss>0.){vec2 at=vMirror.xy/vMirror.w+normal.xz*.012;float gloss=1.-roughnessFactor;vec3 seen=textureLod(uMirror,at,1.2+roughnessFactor*3.2).rgb;float fres=.05+.6*pow(1.-clamp(dot(vec3(0.,1.,0.),normalize(cameraPosition-vAt)),0.,1.),3.);outgoingLight+=min(seen,vec3(2.))*fres*(.35+gloss)*painted*uGloss;}\n#include <opaque_fragment>'); };
  const planks = box(HX * 2, .08, HZ * 2); tile(planks); planks.userData.tiled = 1; { const u = planks.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); } /* grain runs along the boards */
  const floor = own(add(scene, planks, floorMat, 0, -.04, 0));
  const back = group(scene, 0, 0, -HZ), left = group(scene, -HX, 0, 0), right = group(scene, HX, 0, 0), shell = [back, left, right];
  const shape = pts => pts.map(p => new THREE.Vector2(...p));
  const wall = new THREE.Shape(shape([[-HX, 0], [-GX, 0], [-GX, 2.5], [GX, 2.5], [GX, 0], [HX, 0], [HX, H], [-HX, H]])), moonAt = [4.75, 2.28, .66];
  { const hole = new THREE.Path(); hole.absarc(...moonAt, 0, Math.PI * 2, true); wall.holes.push(hole, new THREE.Path(shape([[-2.35, 2.74], [-2.35, 3.24], [2.35, 3.24], [2.35, 2.74]]))); }
  add(back, new THREE.ExtrudeGeometry(wall, { depth: .1, bevelEnabled: false, curveSegments: 40 }), C.wall, 0, 0, -.1);
  /* timber frame: posts, rails and a carved transom */
  for (const x of [-6.93, -4.68, -GX, GX, 6.93]) add(back, box(.14, H, .16), C.dark, x, H / 2, 0); add(back, box(HX * 2, .14, .2), C.dark, 0, H - .07, .04); add(back, box(GX * 2, .12, .2), C.dark, 0, 2.56, 0); for (const s of [-1, 1]) { add(back, box(HX - GX, .09, .05), C.dark, s * (HX + GX) / 2, 3.02, .03); add(back, box(HX - GX, .13, .03), C.dark, s * (HX + GX) / 2, .065, .02); }
  add(back, new THREE.PlaneGeometry(4.7, .5), C.shoji, 0, 2.99, -.05, { line: false, cast: false }); for (let i = 0; i <= 24; i++) add(back, box(.022, .5, .04), C.dark, -2.35 + i * 4.7 / 24, 2.99, -.02, { line: false }); for (const y of [2.74, 2.91, 3.07, 3.24]) add(back, box(4.7, .024, .05), C.dark, 0, y, -.02, { line: false });
  /* a little tiled roof on top of the walls */
  const cap = (to, len, r) => { const g = group(to, 0, H, 0); g.rotation.y = r; for (const s of [-1, 1]) { add(g, box(len, .05, .42), C.slate, 0, .09, s * .17, { r: [s * .5, 0, 0] }); for (let i = 0; i < len / .28; i++) add(g, cyl(.035, .035, .42, 6), C.slate, -len / 2 + .14 + i * .28, .125, s * .17, { r: [Math.PI / 2 + s * .5, 0, 0], line: false }); } add(g, cyl(.085, .085, len + .1, 10), C.slate, 0, .24, 0, { r: [0, 0, Math.PI / 2], line: false }); }; cap(back, HX * 2 + .3, 0); cap(left, HZ * 2, Math.PI / 2); cap(right, HZ * 2, Math.PI / 2);
  /* the moon window */
  add(back, new THREE.TorusGeometry(moonAt[2], .045, 10, 56), C.dark, moonAt[0], moonAt[1], .02); for (const k of [-.33, 0, .33]) { const l = Math.sqrt(1 - k * k * 2.2) * moonAt[2] * 2; add(back, box(.022, l, .03), C.dark, moonAt[0] + k, moonAt[1], -.05, { line: false }); add(back, box(l, .022, .03), C.dark, moonAt[0], moonAt[1] + k, -.05, { line: false }); }
  for (const s of [left, right]) { const k = s === left ? 1 : -1; add(s, box(.08, H, HZ * 2), s === left ? C.gallery : C.wall, -.04 * k, H / 2, 0); add(s, box(.03, .13, HZ * 2), C.dark, .015 * k, .065, 0); add(s, box(.16, .14, HZ * 2), C.dark, .04 * k, H - .07, 0); add(s, box(.05, .09, HZ * 2), C.dark, .03 * k, 3.02, 0); for (const z of s === left ? [HZ - .07] : [-.4, HZ - .07]) add(s, box(.14, H, .14), C.dark, .03 * k, H / 2, z); }
  /* a paper screen: frame, lattice, glowing paper */
  const screen = (to, x, y, z, w, h, r = 0, nx = 3, ny = 5, foot = .32) => { const g = group(to, x, y, z); g.rotation.y = r; add(g, new THREE.PlaneGeometry(w, h - foot), C.shoji, 0, foot / 2, 0, { line: false }); if (foot) add(g, box(w, foot, .02), C.pale, 0, -h / 2 + foot / 2, 0); for (const s of [-1, 1]) { add(g, box(.05, h, .045), C.dark, s * (w - .05) / 2, 0, 0); add(g, box(w, .05, .045), C.dark, 0, s * (h - .05) / 2, 0); } for (let i = 1; i < nx; i++) add(g, box(.016, h - foot, .028), C.dark, -w / 2 + i * w / nx, foot / 2, 0, { line: false }); for (let i = 0; i < ny; i++) add(g, box(w, .016, .028), C.dark, 0, -h / 2 + foot + i * (h - foot) / ny, 0, { line: false }); return g; };
  for (const s of [-1, 1]) { screen(back, s * 2.06, 1.25, -.03, 1.02, 2.48); screen(back, s * 1.96, 1.25, .05, 1.02, 2.48); } screen(right, -.03, 1.72, 1.6, 2.3, 1.5, Math.PI / 2, 6, 4, 0);

  await beat(.13);
  /* outside: a veranda, a small maple garden, and hills behind it */
  const sky = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, fog: false }), hill = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, fog: false }), far = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, fog: false });
  const outside = own(group(scene, 0, 0, -HZ)), garden = own(group(scene, 0, 0, -HZ)); const put = (geo, m, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(0, y, z); outside.add(o); }; { const g = new THREE.PlaneGeometry(44, 15, 1, 6), p = g.attributes.position; g.setAttribute('color', new THREE.Float32BufferAttribute([...Array(p.count)].flatMap((_, i) => { const t = step(-5, 3.5, p.getY(i)); return [1 - t * .2, .9 - t * .03, .74 + t * .2]; }), 3)); sky.vertexColors = true; put(g, sky, 6, -13); }
  /* the other three sides, for when I turn round: the same sky and hills in a ring, left out of the whole-room view */
  const round = group(outside, 0, 0, HZ), ring = (r, top, m, order) => { const g = new THREE.CylinderGeometry(r, r, 1, 96, 6, true, .92 - Math.PI, Math.PI * 2 - 1.84).scale(-1, 1, 1), p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const k = p.getY(i) + .5, t = step(.1, .75, k); p.setY(i, -.3 + k * (top(Math.atan2(p.getX(i), p.getZ(i))) + .3)); c.push(1 - t * .2, .9 - t * .03, .74 + t * .2); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const o = new THREE.Mesh(g, m); o.renderOrder = order; round.add(o); };
  ring(27, () => 15, sky, -3); ring(24, a => 3.6 + Math.sin(a * 3 + 1) * 1.3 + Math.sin(a * 7) * .35, far, -2); ring(20, a => 1.7 + Math.sin(a * 4 + 2) * .7 + Math.sin(a * 9 + 1) * .2, hill, -1);
  { const line = (w, h, f) => { const r = new THREE.Shape(shape([[-22, -1]])); for (let i = 0; i <= 88; i++) r.lineTo(-22 + i * .5, f(-22 + i * .5) * h); r.lineTo(22, -1); put(new THREE.ShapeGeometry(r), w, 0, h > 3 ? -12.8 : -12.4); }; line(far, 3.9, x => Math.max(.3, 1 - Math.pow(Math.abs(x - 1.2) / 7, .8)) + noise(x + 40, 5, 256) * .05); line(hill, 1.9, x => .55 + noise(x * .28 + 30, 3, 256) * .7); }
  const leafShape = new THREE.Shape(shape(mapleAt(.0052).map(([x, y]) => [x, -y])));
  const leafGeo = new THREE.ShapeGeometry(leafShape), dummy = new THREE.Object3D(), cols = ['#B4472A', '#D99A2B', '#C9772F', '#8B2F2F'].map(c => new THREE.Color(c));
  const ground = new THREE.PlaneGeometry(13.6, 5.4, 68, 27).rotateX(-Math.PI / 2); { const p = ground.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rim = Math.min(1, (6.8 - Math.abs(x)) * 2, (2.7 + z) * 2), back2 = clamp((.3 - z) / 2.6); p.setY(i, rim <= 0 || (z > 1.4 && Math.abs(x) < GX + .5) ? -.2 : noise(x * 1.1 + 30, z * 1.1 + 30, 256) * .12 * rim + back2 * .3 * rim * noise(x * .6 + 60, z + 20, 256)); } ground.computeVertexNormals(); }
  add(garden, ground, C.moss, 0, -.07, -2.7, { line: false });
  for (let i = 0; i < 5; i++) add(garden, box(GX * 2 + .5, .07, .205), C.wood, 0, -.035, -.22 - i * .215); for (const x of [-GX - .15, GX + .15]) add(garden, box(.1, H - .5, .1), C.dark, x, (H - .5) / 2, -1.12); add(garden, box(GX * 2 + .6, .1, .1), C.dark, 0, H - .5, -1.12);
  const rock = (x, y, z, r, s = [1.3, .6, 1]) => { const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = .8 + noise(p.getX(i) / r * 1.6 + 40 + x, p.getY(i) / r * 1.6 + p.getZ(i) / r + 40, 256) * .45; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); add(garden, g, C.stone, x, y, z, { s, r: [0, x * 3, 0], line: false }); };
  /* raked sand, stepping stones, pond */
  add(garden, cyl(1.25, 1.25, .05, 48), C.sand, 1.15, .06, -2.95, { s: [1.25, 1, .78], line: false }); for (let i = 0; i < 6; i++) add(garden, new THREE.TorusGeometry(.34 + i * .15, .012, 5, 48), C.sand, 1.0, .09, -2.95, { r: [Math.PI / 2, 0, 0], s: [1.25, .78, 1], line: false }); rock(1, .14, -2.95, .24, [1.2, .95, .9]); rock(1.35, .1, -2.8, .12); rock(.72, .1, -2.8, .1);
  [[-.35, -1.55], [-.15, -2.1], [-.5, -2.65], [-.25, -3.25], [-.55, -3.85]].forEach(([x, z], i) => add(garden, cyl(.2, .22, .06, 9), C.stone, x, .06 + i * .012, z, { s: [1.2, 1, .9], r: [0, i, 0], line: false }));
  add(garden, cyl(1, 1, .03, 48), C.water, -2.5, .09, -2.6, { s: [1.25, 1, .7], line: false, cast: false }); for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283; rock(-2.5 + Math.cos(a) * 1.3, .07, -2.6 + Math.sin(a) * .76, .13 + rnd() * .1); } for (const [x, z, a] of [[-2.8, -2.5, .4], [-2.2, -2.75, 2.2], [-2.35, -2.35, 3.6]]) add(garden, ball(.07, 12, 8), C.maple, x, .11, z, { s: [1.9, .25, .6], r: [0, a, 0], line: false });
  /* stone lantern */
  const toro = group(garden, 2.05, .02, -1.95), ember = paint('#FFD79A', null, { emissive: '#FFA24A', emissiveIntensity: 1 }); add(toro, cyl(.2, .24, .1, 6), C.stone, 0, .05, 0); add(toro, cyl(.07, .09, .5, 10), C.stone, 0, .33, 0); add(toro, cyl(.2, .13, .09, 6), C.stone, 0, .62, 0); add(toro, box(.19, .17, .19), ember, 0, .75, 0, { line: false, cast: false }); for (const a of [0, 1, 2, 3]) add(toro, box(.04, .18, .04), C.stone, Math.cos(a * 1.571 + .785) * .145, .75, Math.sin(a * 1.571 + .785) * .145, { line: false }); add(toro, new THREE.ConeGeometry(.33, .2, 6), C.stone, 0, .93, 0); add(toro, ball(.05, 10, 8), C.stone, 0, 1.06, 0, { line: false });
  /* bamboo fence and shrubs */
  { const n = 96, im = own(new THREE.InstancedMesh(tile(cyl(.05, .05, 1.25, 7)), C.bamboo, n)); for (let i = 0; i < n; i++) { dummy.position.set(-6.4 + i * 12.8 / (n - 1), .68 + rnd() * .07, -5.05); dummy.rotation.set(0, rnd() * 6, (rnd() - .5) * .03); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); } im.receiveShadow = true; garden.add(im); for (const y of [.45, 1.05]) add(garden, cyl(.03, .03, 12.9, 8), C.dark, 0, y, -4.98, { r: [0, 0, Math.PI / 2], line: false }); }
  add(garden, box(12.9, 1.18, .3), C.moss, 0, .56, -5.28, { line: false });
  for (const [x, z, r] of [[-5, -1.5, .5], [-4.3, -4.3, .55], [3.3, -3.9, .5], [5.3, -2.2, .6], [4.3, -1.5, .38], [-1.3, -4.5, .35], [1.9, -4.4, .42]]) add(garden, ball(r, 22, 14), C.moss, x, .12, z, { s: [1.2, .75, 1], line: false });
  /* maples: bent trunks, and a few hundred leaves each */
  const branch = (pts, r) => add(garden, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), 20, r, 8), C.dark, 0, 0, 0, { line: false });
  branch([[-1.75, 0, -3.9], [-1.6, .7, -3.85], [-1.85, 1.4, -3.75], [-1.45, 2.3, -3.6]], .1); branch([[-1.8, 1.25, -3.78], [-1.2, 1.8, -3.5], [-.5, 2.15, -3.3]], .055); branch([[-1.82, 1.4, -3.75], [-2.5, 2, -3.7], [-3.1, 2.3, -3.6]], .055); branch([[3.9, 0, -3.6], [3.75, .9, -3.6], [4.05, 1.6, -3.5], [3.8, 2.4, -3.4]], .085); branch([[-1.45, 2.3, -3.6], [-1.6, 3.2, -3.6], [-2.4, 4.1, -3.5]], .07); branch([[-1.55, 2.9, -3.6], [-1.2, 3.7, -3.6], [-.9, 4.4, -3.6]], .05); branch([[3.8, 2.4, -3.4], [4, 3.2, -3.4], [4.4, 4, -3.3]], .06); branch([[-5.4, 0, -4.1], [-5.2, 1.6, -4.1], [-5.4, 2.8, -4], [-5.2, 3.8, -4]], .07); branch([[3.95, 1.4, -3.52], [4.6, 1.95, -3.4], [5.1, 2.2, -3.3]], .05);
  { const n = lite ? 1100 : 2700, crown = own(new THREE.InstancedMesh(leafGeo, paint('#ffffff', null, { side: THREE.DoubleSide }, .9), n)), blobs = [[-1.5, 2.75, -3.6, 1.1, .55, .7, 0], [-.45, 2.3, -3.3, .75, .32, .5, 1], [-3, 2.45, -3.6, .8, .4, .5, 0], [-1.9, 3.3, -3.7, .8, .4, .5, 2], [3.9, 2.7, -3.4, .9, .5, .6, 1], [5, 2.35, -3.3, .65, .35, .45, 2], [-2.7, 4.7, -3.4, 1.7, .7, .8, 0], [-.9, 5.1, -3.6, 1.3, .6, .7, 1], [4.4, 4.5, -3.3, 1.6, .7, .7, 2], [-5.5, 4.2, -4, 1, .5, .6, 1]];
    for (let i = 0; i < n; i++) { const b = blobs[i % 10], a = rnd() * 6.3, r = Math.sqrt(rnd()), h = (rnd() - .5) * 2; dummy.position.set(b[0] + Math.cos(a) * r * b[3], b[1] + h * b[4] * Math.sqrt(1 - r * r * .8), b[2] + Math.sin(a) * r * b[5]); dummy.rotation.set((rnd() - .5) * 1.6, (rnd() - .5) * 1.6, rnd() * 6.3); dummy.scale.setScalar(1.1 + rnd() * .9); dummy.updateMatrix(); crown.setMatrixAt(i, dummy.matrix); crown.setColorAt(i, cols[rnd() < .6 ? [0, 1, 2][b[6]] : (rnd() * 4) | 0]); } crown.receiveShadow = true; garden.add(crown);
    const m = 150, fallen = own(new THREE.InstancedMesh(leafGeo, crown.material, m)); for (let i = 0; i < m; i++) { const on = i < 16; dummy.position.set(on ? (rnd() - .5) * 4.6 : -1.3 + (rnd() - .5) * 6, on ? .012 : .13 + rnd() * .04, on ? -.25 - rnd() * .85 : -1.5 - rnd() * 2.9); dummy.rotation.set(-Math.PI / 2 + (rnd() - .5) * .3, 0, rnd() * 6.3); dummy.scale.setScalar(.7 + rnd() * .5); dummy.updateMatrix(); fallen.setMatrixAt(i, dummy.matrix); fallen.setColorAt(i, cols[(rnd() * 4) | 0]); } fallen.receiveShadow = true; garden.add(fallen); }
  /* on the veranda: a bonsai and a tray of tea */
  const bonsai = group(garden, -2.2, 0, -.72); add(bonsai, box(.46, .28, .3), C.dark, 0, .14, 0); add(bonsai, box(.38, .09, .24), C.indigo, 0, .325, 0); { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.06, .36, 0), V(.03, .5, .02), V(-.07, .62, 0), V(.06, .78, 0)]), 14, .026, 7); add(bonsai, t, C.dark, 0, 0, 0, { line: false }); } for (const [x, y, r] of [[.08, .82, .15], [-.15, .66, .11], [.19, .62, .1]]) add(bonsai, ball(r, 16, 10), C.moss, x, y, 0, { s: [1.3, .5, 1], line: false });
  /* a branch above the table that only exists as a shadow on the paper */
  const gobo = own(new THREE.InstancedMesh(leafGeo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), 130)); gobo.castShadow = true; gobo.frustumCulled = false; scene.add(gobo);
  for (let i = 0; i < 130; i++) { const t = rnd(); dummy.position.set(7.4 - t * 7.4 + (rnd() - .5) * 2.2, 4.8 + rnd() * .5, -8.2 + t * 2.6 + (rnd() - .5) * 1.8); dummy.rotation.set(-1.2 + rnd() * .6, rnd(), rnd() * 6); dummy.scale.setScalar(2.6 + rnd() * 2); dummy.updateMatrix(); gobo.setMatrixAt(i, dummy.matrix); }

  await beat(0.15);
  /* ---------- furniture ---------- */
  const room = group(scene), DY = .82, things = {};
  const thing = (id, x, y, z) => { const g = group(room, x, y, z); g.userData = { id, y, lift: 0 }; things[id] = g; return g; };
  for (const [r, c, y] of [[1.75, C.rugA, .012], [1.48, C.rugB, .014], [1.12, C.linen, .015], [1.03, C.rugA, .016]]) add(room, cyl(r, r, .02, 56), c, 0, y, .3);
  const study = group(room, 4.75, 0, -1.35);
  add(study, box(3.3, .08, 1.05), C.wood, 0, DY - .04, -1.6); for (const x of [-1.5, 1.5]) for (const z of [-2.02, -1.18]) add(study, box(.09, DY - .08, .09), C.dark, x, (DY - .08) / 2, z);
  add(study, box(.72, .2, .9), C.wood, 1.08, DY - .18, -1.6); add(study, ball(.022, 10, 8), C.metal, 1.08, DY - .18, -1.13, { line: false });
  const stool = group(room, 4.34, 0, -2.35);
  add(stool, cyl(.27, .24, .07), C.rust, -1.62, .55, .1); for (const a of [.5, 2.6, 4.7]) add(stool, cyl(.025, .03, .52, 8), C.dark, -1.62 + Math.cos(a) * .17, .26, .1 + Math.sin(a) * .17);
  /* cabinet, against the east wall */
  const side = group(room, 6.69, 0, -1.35), chest = group(side, -2.88, 0, 1.9); side.rotation.y = -Math.PI / 2;
  add(chest, box(1.7, .66, .5), C.wood, 2.88, .41, -1.9); for (const x of [2.18, 3.58]) add(chest, box(.06, .1, .4), C.dark, x, .05, -1.9); for (const x of [2.46, 3.3]) { add(chest, box(.76, .52, .02), C.pale, x, .42, -1.64); add(chest, ball(.02, 10, 8), C.metal, x + (x < 2.88 ? .3 : -.3), .44, -1.615, { line: false }); }
  /* plant */
  add(room, cyl(.24, .17, .4, 20), C.cream, -6.55, .2, -2.15); add(room, cyl(.21, .21, .02, 20), C.dark, -6.55, .4, -2.15, { line: false });
  const frond = new THREE.PlaneGeometry(.2, .85, 4, 10); { const p = frond.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + .425) / .85; p.setX(i, p.getX(i) * Math.sin(Math.min(1, t * 1.05) * 3.05) * 1.1); p.setY(i, t * .8 - t * t * .25); p.setZ(i, t * t * .42 + Math.abs(p.getX(i)) * .25); } frond.computeVertexNormals(); }
  for (let i = 0; i < 15; i++) add(room, frond, C.leaf, -6.55, .38, -2.15, { r: [0, i * 2.4, 0], s: [1, .75 + rnd() * .75, .6 + rnd() * .7], line: false });
  const bulb = paint('#FFD08A', null, { emissive: '#FF9E3D', emissiveIntensity: 1 });
  const glow = paint('#FFE2B4', null, { emissive: '#FFA14A', emissiveIntensity: 1 }, .6);
  /* paper lanterns on cords */
  const pendant = own(group(scene, 0, 0, 0)), lantern = (x, y, z, r, k = .85) => { add(pendant, cyl(.008, .008, H - .1 - y, 6), C.black, x, (H - .1 + y) / 2, z, { line: false }); add(pendant, ball(r), glow, x, y, z, { line: false, s: [1.1, k, 1.1], cast: false }); for (let i = -3; i < 4; i++) add(pendant, new THREE.TorusGeometry(Math.sqrt(1 - (i * .25) ** 2) * r * 1.11, .004, 5, 36), C.dark, x, y + i * .25 * r * k, z, { r: [Math.PI / 2, 0, 0], line: false, cast: false }); };
  lantern(0, 2.95, -.4, .27); lantern(4.35, 2.5, 1.3, .34, .8); lantern(5.15, 2.85, 1.55, .2, 1.15); lantern(-4.9, 2.95, -.4, .22, 1.2); lantern(-4.3, 2.75, -.4, .15);
  /* beams on two posts, and lattice wings that mark the three parts of the house */
  for (const s of [-1, 1]) { add(room, box(.16, H - .07, .16), C.dark, s * GX, (H - .07) / 2, -.4); add(room, box(.14, .16, HZ - .4), C.dark, s * GX, H - .15, -2); const w = group(room, s * GX, 0, -3.02); add(w, box(.06, .08, 1), C.dark, 0, .04, 0); add(w, box(.06, .06, 1), C.dark, 0, 2.3, 0); add(w, box(.06, 2.3, .06), C.dark, 0, 1.15, .47); for (let i = 0; i < 9; i++) add(w, box(.022, 2.2, .022), C.pale, 0, 1.15, -.42 + i * .105, { line: false }); for (const y of [.7, 1.5]) add(w, box(.026, .03, .98), C.pale, 0, y, 0, { line: false }); }
  add(room, box(HX * 2, .16, .14), C.dark, 0, H - .15, -.4);
  /* short curtain over the opening, with my leaf on it */
  { const cloth = print(picture(256, 220, (c, w, h) => { c.fillStyle = '#2F3A5C'; c.fillRect(0, 0, w, h); c.fillStyle = '#F3E4C8'; c.beginPath(); mapleAt(4.4, w / 2, h / 2 + 8).forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.fill(); })); cloth.side = THREE.DoubleSide;
    add(room, cyl(.016, .016, 3, 8), C.bamboo, 0, 2.47, -HZ + .16, { r: [0, 0, Math.PI / 2], line: false }); for (let i = 0; i < 5; i++) { const g = new THREE.PlaneGeometry(.54, .44, 14, 4), p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(p.getX(j) * 13 + i * 2) * .022 * (.6 - p.getY(j) * 1.6)); g.computeVertexNormals(); add(room, g, cloth, (i - 2) * .57, 2.25, -HZ + .16, { line: false }); } }

  /* tokonoma: the alcove for the best piece */
  { const t = group(room, -5.8, 0, -HZ); add(t, box(2.06, .22, .8), C.dark, 0, .11, .42); add(t, box(2.02, .012, .7), C.straw, 0, .225, .42, { line: false }); add(t, box(2.06, 2.3, .03), C.deep, 0, 1.37, .03, { line: false }); add(t, box(2.2, .14, .2), C.dark, 0, 2.58, .1); add(t, box(.9, .05, .3), C.wood, .58, 1.95, .2);
    const scroll = picture(256, 560, (c, w, h) => { c.fillStyle = '#8A6A45'; c.fillRect(0, 0, w, h); c.fillStyle = '#F7EDD8'; c.fillRect(22, 60, w - 44, h - 120); c.fillStyle = '#C9492B'; c.beginPath(); c.arc(w / 2 + 26, 190, 46, 0, 7); c.fill(); for (let k = 0; k < 3; k++) { c.fillStyle = ['rgba(60,52,60,.28)', 'rgba(50,42,48,.5)', 'rgba(36,28,30,.82)'][k]; c.beginPath(); c.moveTo(22, h - 60); for (let x = 22; x <= w - 22; x += 6) c.lineTo(x, 300 + k * 62 - noise(x * .02 + k * 9 + 20, k + 4, 256) * 120); c.lineTo(w - 22, h - 60); c.fill(); } });
    add(t, new THREE.PlaneGeometry(.68, 1.5), print(scroll), -.4, 1.62, .055, { line: false }); for (const y of [.86, 2.38]) add(t, cyl(.022, .022, .8, 10), C.dark, -.4, y, .07, { r: [0, 0, Math.PI / 2], line: false });
    /* a vase with one maple branch */
    add(t, new THREE.LatheGeometry(shape([[0, 0], [.07, 0], [.11, .1], [.09, .22], [.035, .3], [.05, .34]]), 24), C.rust, .62, .23, .42, { line: false }); add(t, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.62, .5, .42), V(.7, .8, .44), V(.55, 1.1, .46), V(.72, 1.4, .46)]), 16, .012, 6), C.dark, 0, 0, 0, { line: false }); for (let i = 0; i < 16; i++) { const h = .75 + rnd() * .75; add(t, leafGeo, rnd() > .4 ? C.maple : C.amber, .64 + (rnd() - .5) * .42, h, .45 + (rnd() - .5) * .2, { r: [rnd() - .5, rnd() - .5, rnd() * 6], s: [1, 1, 1], line: false }); }
    for (const x of [-.2, .2]) { add(t, box(.03, .36, .05), C.dark, x - .22, .41, .55); } }
  /* gallery: a bench to look from */
  { const b = group(room, -4.75, 0, 1.25); add(b, box(.42, .07, 1.4), C.wood, 0, .4, 0); for (const z of [-.5, .5]) add(b, box(.34, .37, .07), C.dark, 0, .185, z); add(b, box(.4, .05, .5), C.noren, 0, .46, -.35); }
  /* tatami corner with a kotatsu */
  for (let r = 0; r < 3; r++) { const o = r % 2 ? 1.05 : 2.1; for (const [x, w] of [[2.72, o], [2.72 + o, 4.2 - o]]) { add(room, box(w - .012, .024, 1.19), C.straw, x + w / 2, .012, .48 + r * 1.2); for (const s of [-1, 1]) add(room, box(w - .012, .026, .05), C.deep, x + w / 2, .0125, .48 + r * 1.2 + s * .57, { line: false }); } }
  { const k = group(room, 4.7, .02, 1.45); const quilt = print(picture(512, 128, (c, w, h) => { c.fillStyle = '#8E3528'; c.fillRect(0, 0, w, h); for (let y = 0; y < 5; y++) for (let x = -1; x < 17; x++) { const a = x * 32 + (y % 2) * 16, b = y * 32; for (const [r, f] of [[16, '#E0A04A'], [12, '#8E3528'], [8, '#F0DFC2'], [4, '#8E3528']]) { c.fillStyle = f; c.beginPath(); c.arc(a + 16, b + 16, r, Math.PI, 0); c.fill(); } } }));
    const skirt = new THREE.CylinderGeometry(.86, 1.06, .36, 4, 6).rotateY(Math.PI / 4), p = skirt.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs(y) < .17) p.setXYZ(i, p.getX(i) * (1 - .05 * Math.cos(y * 9)), y, p.getZ(i) * (1 - .05 * Math.cos(y * 9))); } skirt.computeVertexNormals(); add(k, skirt, quilt, 0, .18, 0, { s: [1.08, 1, .9], line: false }); add(k, box(1.34, .05, 1.1), C.wood, 0, .385, 0);
    const pot = group(k, .08, .41, -.3); add(pot, ball(.1, 22, 16), C.deep, 0, .085, 0, { s: [1, .8, 1], line: false }); add(pot, ball(.02, 8, 6), C.dark, 0, .175, 0, { line: false }); add(pot, cyl(.012, .02, .12, 8), C.deep, -.12, .1, 0, { r: [0, 0, .9], line: false }); add(pot, new THREE.TorusGeometry(.085, .009, 6, 18, Math.PI), C.dark, 0, .14, 0, { line: false }); for (const [x, z] of [[.02, .22], [-.4, .24]]) { add(k, cyl(.045, .034, .075, 16), C.cream, x, .45, z, { line: false }); add(k, cyl(.039, .039, .004, 16), C.leaf, x, .482, z, { line: false }); }
    add(k, cyl(.17, .1, .07, 24), C.wood, -.3, .445, -.14, { line: false }); for (const [x, y, z] of [[-.36, .5, -.14], [-.25, .5, -.1], [-.28, .5, -.22], [-.3, .575, -.15]]) add(k, ball(.055, 14, 10), C.mustard, x, y, z, { s: [1, .85, 1], line: false }); }
  const cushion = (x, z, m, r) => { add(room, ball(.34, 24, 14), m, x, .07, z, { s: [1, .2, 1], r: [0, r, 0], line: false }); add(room, ball(.02, 8, 6), C.linen, x, .137, z, { line: false }); }; cushion(6.05, 1.45, C.noren, .2); cushion(4.7, .45, C.rugB, 0); cushion(4.85, 2.65, C.rugA, .3);
  /* paper floor lamps */
  const andon = (x, z, h) => { const l = group(room, x, 0, z); add(l, box(.26, .04, .26), C.dark, 0, .06, 0); add(l, box(.2, h, .2), glow, 0, .08 + h / 2, 0, { line: false, cast: false }); for (const a of [-1, 1]) for (const b of [-1, 1]) add(l, box(.02, h + .1, .02), C.dark, a * .11, .05 + h / 2, b * .11, { line: false }); add(l, box(.25, .025, .25), C.dark, 0, .09 + h, 0); }; andon(6.55, .15, .62); andon(-6.6, 2.2, .5); andon(-2.25, -2.1, .42);

  await beat(0.2);
  /* ---------- the things you can open ---------- */
  const lamp = thing('lamp', 6.2, DY, -3.23); add(lamp, cyl(.12, .13, .03), C.metal, 0, .015, 0); add(lamp, cyl(.014, .014, .5, 8), C.metal, 0, .27, 0, { line: false }); add(lamp, cyl(.09, .2, .2, 28), glow, 0, .57, 0, { cast: false });

  const shelf = thing('shelf', -3.65, 0, -3.35); add(shelf, box(1.6, .06, .42), C.dark, 0, 2.5, 0); add(shelf, box(.06, 2.5, .42), C.dark, -.77, 1.25, 0); add(shelf, box(.06, 2.5, .42), C.dark, .77, 1.25, 0); add(shelf, box(1.5, 2.5, .03), C.wood, 0, 1.25, -.19); for (const y of [.08, .7, 1.3, 1.9]) add(shelf, box(1.5, .05, .4), C.dark, 0, y, 0);
  { const spots = []; for (const y of [.105, .725, 1.325, 1.925]) { let x = -.71; while (x < .66) { const w = .045 + rnd() * .05, h = .3 + rnd() * .18; if (rnd() > .1) spots.push([x + w / 2, y + h / 2, w, h]); else x += .08; x += w + .004; } }
    const im = own(new THREE.InstancedMesh(tile(box(1, 1, 1)), paint('#ffffff', 'cloth', { bump: .4 }), spots.length)); const pal = ['#A83E24', '#D08F24', '#5C6A33', '#6B2C35', '#F0DFC2', '#2E2850', '#3E6B62', '#C98BA6'];
    spots.forEach(([x, y, w, h], i) => { dummy.position.set(x, y, .02 + rnd() * .03); dummy.rotation.set(0, 0, 0); dummy.scale.set(w, h, .28); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, new THREE.Color(pal[(rnd() * pal.length) | 0])); }); im.castShadow = im.receiveShadow = true; shelf.add(im); }

  const SC = ['..ccccc......', '.chhhhhccc...', '..ccccchhhc..', '.......bhhhc.', '......bbbhhc.', '.....bbb.chhc', '....bbb..chhc', '...bbb...chhc', '..bbb....chhc', '.bbb......chc', 'bbb.......chc', 'bb.........c.'];
  const vio = paint('#6C45B8', 'glaze'), lil = paint('#CDB2FF', 'glaze', { emissive: '#8A5CFF', emissiveIntensity: .5 });
  const ev = thing('evanthe', -6.2, .98, -3.02); ev.scale.setScalar(1.15); SC.forEach((r, y) => [...r].forEach((c, x) => c !== '.' && add(ev, box(.06, .06, .07), c === 'b' ? C.pale : c === 'h' ? lil : vio, (x - 6) * .06, (6 - y) * .06, 0, { line: false })));

  const bot = thing('evanthe-panel', 2.72, .585, -2.25); add(bot, box(.3, .22, .22), C.indigo, 0, .37, 0); add(bot, box(.24, .14, .01), lit(picture(96, 56, (c, w, h) => { c.fillStyle = '#12142C'; c.fillRect(0, 0, w, h); c.fillStyle = '#FFD98A'; c.fillRect(20, 16, 12, 16); c.fillRect(64, 16, 12, 16); c.fillRect(34, 38, 28, 6); }), 1.4), 0, .37, .115, { line: false }); add(bot, cyl(.008, .008, .12, 6), C.metal, 0, .53, 0, { line: false }); add(bot, ball(.028, 12, 8), bulb, 0, .6, 0, { line: false }); add(bot, box(.22, .2, .16), C.cream, 0, .15, 0); for (const s of [-1, 1]) { add(bot, box(.05, .16, .06), C.indigo, s * .15, .16, 0); add(bot, box(.08, .05, .12), C.indigo, s * .06, .025, .02); }

  const ck = thing('coffee-kos', 3.63, DY, -2.71), phone = group(ck, 0, .02, 0); phone.rotation.x = -.28; add(phone, box(.23, .44, .025), C.black, 0, .22, 0);
  add(phone, new THREE.PlaneGeometry(.205, .41), lit(picture(205, 410, (c, w, h) => { c.fillStyle = '#FBF5EE'; c.fillRect(0, 0, w, h); c.fillStyle = '#C9A27E'; c.beginPath(); c.roundRect(16, 60, w - 32, 140, 20); c.fill(); c.fillStyle = '#fff'; c.font = '700 24px Fraunces,Georgia,serif'; c.textAlign = 'center'; c.fillText('Coffee Kos', w / 2, 138); for (let i = 0; i < 8; i++) { c.fillStyle = i === 2 ? '#5B3522' : '#EADBC9'; c.beginPath(); c.roundRect(16 + (i % 4) * 45, 222 + (i >> 2) * 46, 38, 38, 9); c.fill(); } c.fillStyle = '#5B3522'; c.beginPath(); c.roundRect(16, 338, w - 32, 44, 14); c.fill(); })), 0, .22, .0135, { line: false });
  add(ck, box(.2, .03, .16), C.dark, 0, .015, -.03); add(ck, new THREE.LatheGeometry(shape([[0, 0], [.055, 0], [.06, .01], [.085, .12], [.09, .13], [.078, .125], [.06, .03], [0, .025]]), 28), C.cream, .3, 0, .06, { line: false }); add(ck, cyl(.074, .074, .004), C.dark, .3, .108, .06, { line: false }); add(ck, new THREE.TorusGeometry(.04, .011, 8, 16), C.cream, .395, .066, .06, { line: false });

  const kk = thing('kkb-hub', 4.75, DY, -3.15); add(kk, cyl(.17, .19, .025), C.black, 0, .0125, 0); add(kk, box(.06, .2, .04), C.black, 0, .12, -.02); add(kk, box(1.02, .62, .04), C.black, 0, .5, 0);
  add(kk, new THREE.PlaneGeometry(.96, .56), lit(picture(768, 448, (c, w, h) => { c.fillStyle = '#1F1B33'; c.fillRect(0, 0, w, h); c.fillStyle = '#2A2440'; c.fillRect(0, 0, 170, h); c.fillStyle = '#E5484D'; c.fillRect(74, 34, 14, 44); c.fillRect(59, 49, 44, 14); for (let i = 0; i < 5; i++) { c.fillStyle = i === 0 ? '#E5484D' : '#4A4368'; c.beginPath(); c.roundRect(28, 116 + i * 52, 114, 26, 8); c.fill(); } c.fillStyle = '#fff'; c.font = '700 44px Fraunces,Georgia,serif'; c.fillText('KKB-HUB', 206, 78); for (let i = 0; i < 3; i++) { c.fillStyle = '#332D50'; c.beginPath(); c.roundRect(206 + i * 180, 112, 162, 96, 14); c.fill(); } for (let i = 0; i < 4; i++) { c.fillStyle = '#332D50'; c.beginPath(); c.roundRect(206, 230 + i * 50, 522, 38, 9); c.fill(); c.fillStyle = ['#7DB35C', '#7DB35C', '#D99A2B', '#E5484D'][i]; c.beginPath(); c.arc(228, 249 + i * 50, 8, 0, 7); c.fill(); } }), 1), 0, .5, .022, { line: false }); add(kk, box(.62, .02, .2), C.cream, 0, .01, .46);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) add(kk, box(.04, .012, .045), C.linen, -.264 + i * .048, .026, .405 + r * .055, { line: false, cast: false });

  const ru = thing('ruang-uas', 5.67, DY, -2.69); ru.rotation.y = -.16; add(ru, box(.66, .015, .44), C.plum, 0, .008, 0);
  const leafOf = k => print(picture(256, 340, (c, w, h) => { c.fillStyle = '#FFFBF2'; c.fillRect(0, 0, w, h); c.fillStyle = k ? '#D99A2B' : '#B4472A'; c.fillRect(26, 30, 130, 16); for (let i = 0; i < 9; i++) { c.fillStyle = i === 3 && k ? '#F3D58E' : '#CDBBA4'; c.fillRect(26, 74 + i * 27, i % 4 === 3 ? 130 : 200, 9); } }));
  for (const s of [-1, 1]) { add(ru, box(.31, .03, .41), C.linen, s * .157, .03, 0); add(ru, new THREE.PlaneGeometry(.3, .4), leafOf(s > 0), s * .157, .0465, 0, { r: [-Math.PI / 2, 0, 0], line: false }); } add(ru, cyl(.012, .012, .34, 8), C.mustard, .42, .02, .04, { r: [Math.PI / 2, 0, .3], line: false });

  const lf = thing('lof-filkom', -5.15, 0, 2.8); lf.rotation.y = .4; add(lf, box(.8, .3, .56), C.dark, 0, .15, 0); const crate = group(lf, 0, .3, 0);
  for (const [w, d, x, z] of [[.66, .025, 0, .21], [.66, .025, 0, -.21], [.025, .44, -.33, 0], [.025, .44, .33, 0]]) add(crate, box(w, .32, d), C.pale, x, .16, z); add(crate, box(.64, .02, .42), C.pale, 0, .02, 0); add(crate, box(.2, .012, .42), C.pale, -.42, .3, 0, { r: [0, 0, .7] }); add(crate, box(.2, .012, .42), C.pale, .42, .3, 0, { r: [0, 0, -.7] });
  add(crate, new THREE.PlaneGeometry(.36, .16), print(picture(180, 80, (c, w, h) => { c.fillStyle = '#FBF3E6'; c.fillRect(0, 0, w, h); c.fillStyle = '#2A1D15'; c.font = '700 27px Fraunces,Georgia,serif'; c.textAlign = 'center'; c.fillText('Lost + found', w / 2, 49); })), 0, .17, .2255, { line: false });
  add(crate, cyl(.055, .055, .4, 14), C.olive, -.17, .28, 0); add(crate, cyl(.03, .03, .06, 12), C.cream, -.17, .51, 0); add(crate, box(.24, .3, .12), C.rust, .13, .27, -.05, { r: [0, .3, .12] }); add(crate, cyl(.02, .02, .55, 8), C.plum, .02, .35, .1, { r: [.1, 0, -.35], line: false });

  const pk = thing('parkirku', -3.5, 0, 2.25); pk.rotation.y = -.2; add(pk, box(1.2, .06, .8), C.wood, 0, .53, 0); for (const x of [-.52, .52]) for (const z of [-.32, .32]) add(pk, box(.06, .5, .06), C.dark, x, .25, z); add(pk, box(1.06, .03, .68), C.green, 0, .575, 0); add(pk, box(.94, .012, .56), C.road, 0, .597, 0);
  for (let i = 0; i <= 5; i++) for (const z of [-.17, .17]) add(pk, box(.012, .006, .2), C.cream, -.42 + i * .168, .606, z, { line: false }); [[0, -1, 'rust'], [2, -1, 'cream'], [3, -1, 'mustard'], [1, 1, 'indigo'], [4, 1, 'rust']].forEach(([i, s, c]) => { const x = -.336 + i * .168, z = s * .17; add(pk, box(.09, .045, .17), C[c], x, .632, z); add(pk, box(.076, .036, .085), C.black, x, .67, z, { line: false }); });
  add(pk, cyl(.008, .008, .2, 6), C.black, .47, .7, .3, { line: false }); add(pk, box(.1, .1, .014), C.indigo, .47, .82, .3); for (const [x, z] of [[-.49, -.31], [-.49, .31], [.49, -.31]]) { add(pk, cyl(.01, .014, .08, 6), C.dark, x, .63, z, { line: false }); add(pk, ball(.05, 10, 8), C.maple, x, .7, z, { line: false }); }

  const site = thing('evanthe-site', 6.65, .74, -1.68); site.rotation.y = -Math.PI / 2 - .08; add(site, box(.62, .02, .4), C.cream, 0, .01, .04); add(site, box(.62, .4, .02), C.cream, 0, .2, -.2, { r: [-.22, 0, 0] });
  add(site, new THREE.PlaneGeometry(.57, .35), lit(picture(456, 280, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#FFF3F9'); g.addColorStop(1, '#F6CADF'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#3E2744'; c.textAlign = 'center'; c.font = '400 104px "Jersey 15",monospace'; c.fillText('EVANTHE', w / 2, 138); c.fillStyle = '#E07FAE'; c.beginPath(); c.roundRect(w / 2 - 66, 184, 132, 38, 19); c.fill(); }), .8), 0, .2, -.188, { r: [-.22, 0, 0], line: false });
  const gs = thing('gold-signal', 6.65, .74, -.93); gs.rotation.y = -Math.PI / 2 - .25; const tab = group(gs, 0, .01, 0); tab.rotation.x = -.3; add(tab, box(.44, .32, .02), C.black, 0, .17, 0); add(tab, new THREE.PlaneGeometry(.41, .29), lit(picture(328, 232, (c, w, h) => { c.fillStyle = '#17130A'; c.fillRect(0, 0, w, h); let y = 150; for (let i = 0; i < 15; i++) { const n = y + (noise(i * .7, 9, 256) - .6) * 60; c.fillStyle = n < y ? '#F2CF7E' : '#A8563C'; c.fillRect(18 + i * 20, Math.min(y, n), 12, Math.max(5, Math.abs(n - y))); c.fillRect(23 + i * 20, Math.min(y, n) - 12, 2, Math.abs(n - y) + 24); y = n; } }), 1.1), 0, .17, .0115, { line: false }); for (const [x, y] of [[.32, .025], [.32, .075], [.42, .025]]) add(gs, box(.09, .045, .16), C.metal, x, y, .02);

  /* a sealed envelope, propped up on the kotatsu */
  const we = thing('wedding', 5.1, .43, 1.68); we.rotation.y = -.12; we.scale.setScalar(1.3); add(we, box(.3, .025, .1), C.dark, 0, .0125, 0); const env = group(we, 0, .025, 0); env.rotation.x = -.22; add(env, box(.4, .27, .014), C.sheet, 0, .135, 0);
  add(env, new THREE.PlaneGeometry(.39, .26), print(picture(468, 312, (c, w, h) => { c.fillStyle = '#FBF8F1'; c.fillRect(0, 0, w, h); c.strokeStyle = '#C49A45'; c.lineWidth = 5; c.strokeRect(12, 12, w - 24, h - 24); c.lineWidth = 3; c.strokeStyle = '#B9AF9C'; c.beginPath(); c.moveTo(14, h - 14); c.lineTo(w * .42, h * .5); c.moveTo(w - 14, h - 14); c.lineTo(w * .58, h * .5); c.stroke(); c.fillStyle = '#EFE9DC'; c.strokeStyle = '#C49A45'; c.beginPath(); c.moveTo(14, 14); c.lineTo(w / 2, h * .6); c.lineTo(w - 14, 14); c.closePath(); c.fill(); c.stroke(); })), 0, .135, .0075, { line: false });
  add(env, cyl(.042, .046, .014, 20), C.black, 0, .12, .014, { r: [Math.PI / 2, 0, 0], line: false }); add(env, new THREE.TorusGeometry(.03, .004, 6, 24), C.metal, 0, .12, .022, { line: false }); add(env, ball(.012, 10, 8), C.metal, 0, .12, .02, { line: false });

  const mo = thing('models', -4.9, 0, -.55); add(mo, cyl(.27, .29, .34, 32), C.dark, 0, .17, 0); add(mo, cyl(.25, .25, .03, 32), C.pale, 0, .355, 0); const ham = group(mo, 0, .37, 0); ham.rotation.y = -.5; ham.scale.setScalar(1.25);
  { const g = paint('#D99A4E', 'cloth', { bump: .3 }), w = paint('#F6EBDD', 'cloth', { bump: .3 }), k = C.black, r = paint('#E8A0A0', 'cloth'); add(ham, box(.2, .19, .17), g, 0, .115, 0); add(ham, box(.13, .13, .02), w, 0, .09, .086, { line: false }); add(ham, box(.18, .13, .14), g, 0, .265, .015); add(ham, box(.1, .055, .02), w, 0, .235, .092, { line: false }); for (const s of [-1, 1]) { add(ham, box(.05, .05, .02), g, s * .075, .35, 0); add(ham, box(.022, .03, .01), k, s * .055, .285, .088, { line: false }); add(ham, box(.03, .06, .04), w, s * .055, .15, .1, { line: false }); add(ham, box(.055, .025, .08), r, s * .06, .013, .07, { line: false }); } add(ham, box(.022, .015, .01), r, 0, .255, .105, { line: false }); }
  add(ham, box(.17, .012, .012), paint('#D8503A'), .09, .02, -.17, { line: false }); add(ham, box(.012, .17, .012), paint('#6E9B3E'), 0, .1, -.17, { line: false }); add(ham, box(.012, .012, .17), paint('#4A78C8'), 0, .02, -.09, { line: false });

  const kp = thing('ketiban-proyek', HX - .04, 1.98, -1.35); kp.rotation.y = -Math.PI / 2; add(kp, box(1.24, .86, .03), C.dark, 0, 0, 0); add(kp, box(1.14, .76, .035), C.pale, 0, 0, .004); [['#F7D774', -.36, .18], ['#F3B49C', 0, .2], ['#B7D7C2', .36, .16], ['#C6C0EC', -.34, -.18], ['#F7D774', .02, -.17], ['#F3B49C', .37, -.2]].forEach(([c, x, y], i) => { add(kp, box(.24, .24, .004), paint(c, 'cloth', { bump: .2 }), x, y, .028, { r: [.03, 0, (i % 3 - 1) * .07], line: false }); add(kp, ball(.014, 8, 6), C.rust, x, y + .09, .036, { line: false }); });

  const vi = thing('visual', -HX + .03, 1.75, -.25); [['river', -1.5, 0, 1.25, .86], ['moon-shop', -.05, .3, 1.05, .6], ['cats', -.05, -.42, 1.05, .6], ['sky', 1.25, .22, 1.05, .76], ['florist', 1.25, -.5, .8, .5]].forEach(([f, z, y, w, h]) => { const d = -z + .05; add(vi, box(.05, h + .14, w + .14), C.dark, 0, y, d); add(vi, box(.052, h + .08, w + .08), C.linen, .002, y, d, { line: false }); add(vi, new THREE.PlaneGeometry(w, h), print(load(`img/evanthe/${f}.webp`)), .032, y, d, { r: [0, Math.PI / 2, 0], line: false }); });
  for (const z of [-1.2, .1, 1.55]) { add(vi, cyl(.02, .02, .5, 8), C.metal, .2, .98, z, { r: [Math.PI / 2, 0, 0], line: false }); add(vi, cyl(.008, .008, .22, 6), C.metal, .1, 1, z, { r: [0, 0, Math.PI / 2], line: false }); add(vi, box(.02, .008, .44), bulb, .2, .958, z, { line: false, cast: false }); }

  const cat = thing('about', 3.3, .02, 2.45); cat.rotation.y = .1; add(cat, cyl(.42, .44, .1, 32), C.rugA, 0, .05, 0); add(cat, cyl(.36, .36, .03, 32), C.linen, 0, .1, 0, { line: false });
  add(cat, ball(.25, 26, 18), C.fur, .06, .2, -.05, { s: [1.2, .68, .9], line: false }); add(cat, ball(.17, 20, 14), C.fur, .16, .24, -.08, { line: false }); for (let i = 0; i < 3; i++) add(cat, new THREE.TorusGeometry(.17, .014, 6, 18, 2), C.maple, .06 + i * .09, .215 - i * .01, -.05, { r: [0, Math.PI / 2, .55], s: [1, 1, 1], line: false });
  { const head = group(cat, -.17, .23, .13); add(head, ball(.135, 22, 16), C.fur, 0, 0, 0, { s: [1.1, .9, .95], line: false }); add(head, ball(.06, 14, 10), C.furW, 0, -.035, .1, { s: [1.25, .8, .8], line: false }); add(head, ball(.013, 8, 6), C.rust, 0, -.012, .15, { line: false }); for (const k of [-1, 1]) { add(head, new THREE.ConeGeometry(.05, .1, 4), C.fur, k * .085, .125, 0, { r: [0, .78, -k * .22], line: false }); add(head, new THREE.ConeGeometry(.026, .06, 4), C.rugA, k * .084, .118, .022, { r: [0, .78, -k * .22], line: false }); add(head, new THREE.TorusGeometry(.024, .006, 6, 10, Math.PI), C.black, k * .056, .022, .117, { r: [0, k * .35, Math.PI], line: false }); } }
  add(cat, new THREE.TorusGeometry(.27, .045, 10, 28, 2.5), C.fur, .05, .14, 0, { r: [Math.PI / 2, 0, -.2], s: [1, .9, 1], line: false }); add(cat, ball(.05, 12, 8), C.furW, -.17, .14, .2, { line: false });

  const post = thing('contact', -2.05, 0, -2.85); post.rotation.y = .4; add(post, box(.06, .72, .06), C.dark, 0, .36, 0); add(post, box(.3, .2, .46), C.rust, 0, .8, 0); add(post, cyl(.15, .15, .46, 24), C.rust, 0, .9, 0, { r: [Math.PI / 2, 0, 0] }); add(post, box(.02, .16, .05), C.mustard, .17, .98, -.05); add(post, box(.2, .13, .008), C.sheet, 0, .87, .25, { r: [-.3, 0, .08] });

  /* the floating city, block by block: a few thousand instances, three draws */
  const isle = thing('city', 0, .62, .3); { const B = .042, blocks = [], shine = [], put = (x, y, z, c, l = blocks) => l.push([x, y, z, c]), pick = a => a[(rnd() * a.length) | 0], solid = new Map(), R = 14;
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) { const d = Math.hypot(x, z * 1.15) / R + (noise(x * .35 + 9, z * .35 + 9, 256) - .5) * .28; if (d > 1) continue; const depth = Math.round((1 - d) ** .6 * 11 * (.7 + noise(x * .5, z * .5, 256) * .6)) + 1; for (let y = 0; y < depth; y++) if (d > .8 || y < 1 || y > depth - 3 || noise(x, z + y, 256) > .1) put(x, -y, z, y ? pick(['#9A93A8', '#8A8399', '#A9A2B5']) : Math.abs(x + Math.sin(z * .4) * 2) < 1.2 ? pick(['#E9D6D0', '#D9BFC0']) : pick(['#C9A8E6', '#BB97DC', '#D3B6EC'])); solid.set(x + ',' + z, d); }
    const house = (x, z, w, d, c) => { for (let i = 0; i < w; i++) for (let k = 0; k < d; k++) for (let y = 1; y < 4; y++) { const rim = !i || !k || i === w - 1 || k === d - 1; if (rim) put(x + i, y, z + k, y === 1 ? '#D8C6B8' : (i === 0 || i === w - 1) && (k === 0 || k === d - 1) ? '#4A2C22' : '#F3E1D3'); if (rim && y === 2 && k === d - 1 && i % 2) put(x + i, y, z + k + .06, '#FFD36B', shine); } for (let r = 0; r <= w / 2; r++) for (let k = -1; k <= d; k++) for (let i = r - 1; i <= w - r; i++) if (i === r - 1 || i === w - r || k === -1 || k === d) put(x + i, 4 + r, z + k, c); };
    house(-9, -6, 5, 4, '#C96C8E'); house(4, -7, 5, 5, '#7B66C4'); house(-10, 2, 4, 4, '#A85A48'); house(5, 2, 5, 4, '#D584A6');
    for (let y = 1; y < 12; y++) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) put(-1 + i, y, -9 + k, y % 4 ? '#EBD9D2' : '#5A3830'); for (let r = 0; r < 4; r++) for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) put(i, 15 - r, -8 + k, '#7B5CC0'); put(0, 9, -5.95, '#FFD36B', shine);
    [[-4, 6], [2, 8], [10, -1], [-12, -1], [-4, -10], [1, 1], [9, 7], [-7, 9]].forEach(([x, z]) => { if (!solid.has(x + ',' + z)) return; for (let y = 1; y < 5; y++) put(x, y, z, '#6B4636'); for (let i = -2; i <= 2; i++) for (let j = 0; j < 4; j++) for (let k = -2; k <= 2; k++) if (Math.hypot(i, (j - 1.2) * 1.2, k) < 2.5 && rnd() > .12) put(x + i, 5 + j, z + k, pick(['#F5A9CB', '#EE8DB9', '#FBC7DD'])); });
    for (let a = -1.9; a < 1.9; a += .16) for (let t = 0; t < 2.4; t += .8) { const x = -Math.cos(a) * (3.6 - t * .55) + 1, y = 15 + Math.sin(a) * 3.6; if (t < 2.4 * Math.cos(a / 1.25)) put(x + 11, y - 3, -4, '#FFF0B8', shine); }
    for (let y = 1; y > -13; y--) for (let i = 0; i < 2; i++) put(-6 + i, y, 11.5, pick(['#A9C9FF', '#C5DBFF', '#8FB6F5']));
    const cube = box(B, B, B), make = (l, m) => { const im = own(new THREE.InstancedMesh(cube, m, l.length)); l.forEach(([x, y, z, c], i) => { dummy.position.set(x * B, y * B, z * B); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, new THREE.Color(c)); }); im.castShadow = im.receiveShadow = true; isle.add(im); };
    make(blocks, C.blossom); const m = paint('#ffffff', null, { emissive: '#FFC65C', emissiveIntensity: 1 }); m.userData.shine = 1; make(shine, m); isle.userData.lamp = m; add(isle, new THREE.PlaneGeometry(.01, .01), C.sheet, 0, -.5, 0, { line: false, cast: false }); }

  /* ---------- me, walking around in it ---------- */
  const me = createMe(THREE, { paint, add, box, cyl, ball, group, picture, maps, noise, own, lite }, scene, things, { onOpen: id => { v.copy(things[id].userData.mid).project(camera); onOpen(id, (v.x + 1) / 2 * W, (1 - v.y) / 2 * Hh); }, onNear: id => { heat(id); onNear(id); } }); own(me.mark);

  await beat(0.3);
  /* ---------- merge static parts: one draw per material and moving group ---------- */
  const merge = (list, base) => { const names = ['position', 'normal', 'uv'].filter(n => list.every(o => o.geometry.attributes[n])), out = new THREE.BufferGeometry(), inv = base.matrixWorld.clone().invert();
    const parts = list.map(o => (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inv.clone().multiply(o.matrixWorld)));
    for (const n of names) { const all = new Float32Array(parts.reduce((t, g) => t + g.attributes[n].array.length, 0)); let i = 0; for (const g of parts) { all.set(g.attributes[n].array, i); i += g.attributes[n].array.length; } out.setAttribute(n, new THREE.BufferAttribute(all, parts[0].attributes[n].itemSize)); } return out; };
  scene.updateMatrixWorld(true);
  for (const id in things) { const b = new THREE.Box3().setFromObject(things[id], id !== 'visual' && id !== 'city' ? true : false); things[id].userData.box = b; things[id].userData.mid = b.getCenter(V()); things[id].userData.top = b.max.y; }
  things.shelf.userData.top = 1.25;
  const roots = [...Object.values(things), room, garden, ...shell, pendant, deskTop, ...me.parts];
  for (const base of roots) { const sets = new Map(); const gather = o => { for (const c of o.children) { if (roots.includes(c) || keep.has(c)) continue; if (c.geometry) { const k = c.type + c.material.uuid + c.castShadow; sets.has(k) ? sets.get(k).push(c) : sets.set(k, [c]); } gather(c); } }; gather(base);
    const made = [...sets.values()].map(l => { const o = l[0], g = merge(l, base), m = o.isMesh ? new THREE.Mesh(g, o.material) : new THREE.LineSegments(g, o.material); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; return m; });
    for (const c of [...base.children]) if (!roots.includes(c) && !keep.has(c)) base.remove(c); base.add(...made); }

  await beat(0.35);
  /* ---------- air: leaves, dust and shafts of light ---------- */
  const N = lite ? 18 : 46, leaves = new THREE.InstancedMesh(leafGeo, paint('#ffffff', null, { side: THREE.DoubleSide }, .9), N); leaves.frustumCulled = false; scene.add(leaves);
  const L = [...Array(N)].map((_, i) => { leaves.setColorAt(i, cols[i % 4]); return { t: rnd(), v: .04 + rnd() * .05, x: (rnd() - .5) * 3, dx: (rnd() - .5) * 6, s: .7 + rnd() * .7, r: rnd() * 6 }; });
  const sunAt = V(-4.4, 7.6, -10.2), ray0 = V(0, .02, .3).sub(sunAt).normalize(), beams = group(scene), air = [];
  const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uC: { value: new THREE.Color() }, uA: { value: 0 } },
    vertexShader: 'varying vec2 q;varying vec3 w;void main(){q=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec2 q;varying vec3 w;uniform float uTime,uA;uniform vec3 uC;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){float a=smoothstep(0.,.3,q.x)*smoothstep(1.,.7,q.x)*pow(clamp(1.-q.y,0.,1.),1.3)*smoothstep(0.,.06,q.y);a*=.45+.75*n(w*2.2+vec3(uTime*.12,-uTime*.07,uTime*.05));gl_FragColor=vec4(uC*a*uA,1.);}` });
  for (const x of [-1.05, 0, 1.05]) for (let k = 0; k < 8; k++) { const y = .35 + k * .26, g = new THREE.BufferGeometry(), a = V(x - .5, y, -HZ), b = V(x + .5, y, -HZ), l = Math.min(4.6, y / -ray0.y), c = b.clone().addScaledVector(ray0, l), d = a.clone().addScaledVector(ray0, l); g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap(p => p.toArray()), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); beams.add(new THREE.Mesh(g, beamMat)); }
  const motes = new THREE.BufferGeometry(); motes.setAttribute('position', new THREE.Float32BufferAttribute([...Array(lite ? 90 : 260)].flatMap(() => { const p = V((rnd() - .5) * 3.6, .3 + rnd() * 2.2, -HZ).addScaledVector(ray0, rnd() * 4.4); return [p.x, Math.max(.05, p.y), p.z]; }), 3));
  const dust = new THREE.Points(motes, new THREE.PointsMaterial({ size: .014, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#FFDFA8' })); scene.add(dust); air.push(beams, dust, leaves, gobo);

  /* ---------- light ---------- */
  const hemi = new THREE.HemisphereLight('#fff', '#A4744A', 1.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#FFD9A0', 3.4); sun.position.copy(sunAt); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 1536 : 3072); sun.shadow.bias = -.0004; sun.shadow.normalBias = .025; sun.shadow.radius = 3; Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8.5, bottom: -7, near: 1, far: 28 }); scene.add(sun); U.uSun.value.copy(sunAt).normalize();
  const fill = new THREE.DirectionalLight('#FFF1DE', .9); fill.position.set(2, 4, 7); scene.add(fill);
  const lampA = new THREE.PointLight('#FFB05A', 0, 5, 1.6); lampA.position.set(6.1, DY + .5, -2.95); const lampB = new THREE.PointLight('#FFB868', 0, 8, 1.4); lampB.position.set(4.6, 2.3, 1.5); const lampC = new THREE.PointLight('#C9A5FF', 0, 3, 1.6); lampC.position.set(0, 1.25, .9); const lampD = new THREE.PointLight('#FFC98A', 0, 7, 1.4); lampD.position.set(-5, 2.6, -.9); const lampE = new THREE.PointLight('#FFB868', 0, 7, 1.5); lampE.position.set(0, 2.5, -1); scene.add(lampA, lampB, lampC, lampD, lampE);

  /* ---------- floor mirror ---------- */
  const mirror = lite ? null : new Reflector(new THREE.PlaneGeometry(HX * 2, HZ * 2), { textureWidth: 1152, textureHeight: 640, multisample: 0 });
  if (mirror) { mirror.rotation.x = -Math.PI / 2; mirror.position.y = .002; mirror.updateMatrixWorld(true); const t = mirror.getRenderTarget().texture; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; U2.uMirror.value = t; }
  const texAt = new THREE.Matrix4(), half = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const reflect = () => { const hide = [floor, paper, under, deskTop, ...air], was = hide.map(o => o.visible), fog = scene.fog; hide.forEach(o => o.visible = false); mirror.onBeforeRender(renderer, scene, camera); hide.forEach((o, i) => o.visible = was[i]); U2.uMirrorAt.value.copy(mirror.material.uniforms.textureMatrix.value).multiply(texAt.copy(mirror.matrixWorld).invert()); };

  await beat(0.4);
  /* ---------- post: ambient occlusion, bloom, ACES, colour grade ---------- */
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 2 : 4 }), composer = new EffectComposer(renderer, target); composer.addPass(new RenderPass(scene, camera));
  let ao = null; if (!lite) { ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: .32, distanceExponent: 1.4, thickness: 1, scale: 1, samples: 12 }); ao.updatePdMaterial({ samples: 8, radius: 6 }); ao.blendIntensity = 1;
    const hide = ao.overrideVisibility.bind(ao), back2 = ao.restoreVisibility.bind(ao); let was = []; const extra = [...air, outside]; ao.overrideVisibility = () => { hide(); was = extra.map(o => o.visible); extra.forEach(o => o.visible = false); }; ao.restoreVisibility = () => { back2(); extra.forEach((o, i) => o.visible = was[i]); }; composer.addPass(ao); }
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .35, .6, 1); composer.addPass(bloom); composer.addPass(new OutputPass());
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uShade: { value: new THREE.Color() }, uLight: { value: new THREE.Color() }, uK: { value: 0 } }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;uniform vec3 uShade,uLight;uniform float uT,uK;varying vec2 q;void main(){vec3 c=texture2D(tDiffuse,q).rgb;float l=dot(c,vec3(.2126,.7152,.0722));vec3 g=c+(uShade-.5)*(1.-smoothstep(0.,.55,l))*.3+(uLight-.5)*smoothstep(.4,1.,l)*.16;g=mix(g,g*g*(3.-2.*g),.1);g=mix(vec3(l),g,1.08);c=mix(c,g,uK);float d=distance(q,vec2(.5));c*=1.-uK*.42*smoothstep(.42,.95,d);c+=(fract(sin(dot(q*913.+uT,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;gl_FragColor=vec4(c,1.);}' }); composer.addPass(grade);

  /* ---------- camera ---------- */
  const path = [{ p: 0, at: [0, 26.5, 2.2], to: [0, 0, .9] }, { p: .12, at: [0, 25, 3], to: [0, 0, .8] }, { p: .46, at: [8, 12.5, 14.5], to: [0, .9, -1] }, { p: .8, at: [1.5, 4.6, 12.6], to: [0, 1.4, -1.2] }, { p: 1, at: [0, 3, 11.9], to: [0, 1.95, -1.2] }];
  const at = V(), to = V(), a = V(), b = V(); const aim = p => { let i = 0; while (i < path.length - 2 && p > path[i + 1].p) i++; const k = step(path[i].p, path[i + 1].p, p); at.fromArray(path[i].at).lerp(a.fromArray(path[i + 1].at), k); to.fromArray(path[i].to).lerp(b.fromArray(path[i + 1].to), k); };
  let W = 0, Hh = 0; const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h || (w === W && h === Hh)) return; W = w; Hh = h; renderer.setSize(W, Hh, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, Hh); camera.aspect = W / Hh; };
  resize(); new ResizeObserver(resize).observe(canvas);

  /* ---------- pointer: drag to look, click to open ---------- */
  const mouse = { x: 0, y: 0 }, ray = new THREE.Raycaster(), at2 = new THREE.Vector2(), hitAt = V(); let hot = null, shown = progress(), pan = 0, panTo = 0, drag = null, dragged = 0;
  const pick = e => { if (shown < .88) return null; const r = canvas.getBoundingClientRect(); at2.set((e.clientX - r.left) / W * 2 - 1, 1 - (e.clientY - r.top) / Hh * 2); ray.setFromCamera(at2, camera); let best = null, near = 1e9; for (const id in things) if (ray.ray.intersectBox(things[id].userData.box, hitAt)) { const d = hitAt.distanceTo(camera.position); if (d < near) { near = d; best = id; } } return best; };
  const heat = id => { if (hot === id) return; hot = id; for (const k in links) links[k].classList.toggle('on', k === id); canvas.style.cursor = id ? 'pointer' : ''; };
  stage.addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; if (!e.buttons) drag = null; if (drag !== null) { const d = e.clientX - drag; drag = e.clientX; dragged += Math.abs(d); if (shown > .88) { if (me.wide) panTo = clamp(panTo - d / W * (small.matches ? 2.4 : 1.6), -1, 1); else me.look(-d / W * 2.4); } } else if (e.target === canvas) heat(pick(e)); });
  /* only the main button: a right-click menu swallows the release, and the drag would never end */
  canvas.addEventListener('contextmenu', e => { e.preventDefault(); drag = null; }); canvas.addEventListener('pointerdown', e => { if (e.button) return; drag = e.clientX; dragged = 0; canvas.setPointerCapture(e.pointerId); }); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => drag = null);
  /* hold the right button to look around; the menu stays away unless it was a plain right click on a label */
  let looking = null; stage.addEventListener('mousedown', e => { if (e.button !== 2 || shown < .88 || !me.ready()) return; looking = { x: e.clientX, y: e.clientY, far: 0 }; });
  addEventListener('mousemove', e => { if (!looking) return; if (!(e.buttons & 2)) { looking = null; canvas.style.cursor = ''; return; } const dx = e.clientX - looking.x, dy = e.clientY - looking.y; looking.x = e.clientX; looking.y = e.clientY; looking.far += Math.abs(dx) + Math.abs(dy); if (looking.far > 4 && me.ready()) { canvas.style.cursor = 'grabbing'; me.look(-dx * .005, dy * .004); } });
  addEventListener('contextmenu', e => { if (looking?.far > 4) e.preventDefault(); looking = null; canvas.style.cursor = ''; });
  canvas.addEventListener('pointerleave', () => { if (drag === null) heat(me.near); });
  /* click a thing and I walk over and open it, click the floor and I just walk there */
  const flat = new THREE.Plane(V(0, 1, 0), 0); canvas.addEventListener('click', e => { if (dragged > 8 || shown < .88) return; const id = pick(e); if (id) return me.visit(id); if (ray.ray.intersectPlane(flat, hitAt) && Math.abs(hitAt.x) < HX && hitAt.z < HZ && hitAt.z > -HZ - 1.2) me.walkTo(hitAt.x, hitAt.z); });
  document.getElementById('objs').addEventListener('click', e => { const l = e.target.closest('[data-obj]'); if (!l || !e.detail || e.ctrlKey || e.metaKey || e.shiftKey || !me.ready()) return; e.preventDefault(); e.stopPropagation(); me.visit(l.dataset.obj); }, true);
  for (const id in links) { const l = links[id]; for (const t of ['pointerenter', 'focus']) l.addEventListener(t, () => { heat(id); if (t === 'focus' && l.matches(':focus-visible')) me.overview(true), panTo = clamp(things[id].userData.mid.x / HX, -1, 1) * (small.matches ? 1 : .6); }); for (const t of ['pointerleave', 'blur']) l.addEventListener(t, () => heat(me.near)); }

  /* ---------- day and night ---------- */
  const day = { paper: '#F6EEDF', ink: '#21150D', red: '#B5321A', bg: '#F3EADB', clay: '#EADBC6', line: '#4A372A', sky: '#FFE6BE', hill: '#A98A58', far: '#C9A98C', sun: '#FFD29A', hemi: '#FFF1DE', rim: '#3a2a18', shade: '#6d7f8c', light: '#99805e', beam: '#FFCF8A' };
  const dark = { paper: '#263350', ink: '#CFE0FF', red: '#FF9A7A', bg: '#14213F', clay: '#6E7FA8', line: '#CFE0FF', sky: '#26305F', hill: '#151B3C', far: '#1D2549', sun: '#9FB0E8', hemi: '#A79CC0', rim: '#1c2450', shade: '#74799a', light: '#a08058', beam: '#6D83D8' };
  for (const o of [day, dark]) for (const k in o) o[k] = new THREE.Color(o[k]); const isNight = () => document.documentElement.dataset.theme === 'night' ? 1 : 0; let night = isNight(); const mixc = (c, k) => c.lerpColors(day[k], dark[k], night);

  /* ---------- frame ---------- */
  stage.classList.remove('seen'); const v = V(); let mx = 0, my = 0, cast = -1, time = 0, odd = 0, level = 0;
  function draw(dt) {
    if (!W) return; time += dt; U.uTime.value = time; shown += (progress() - shown) * (1 - Math.exp(-dt * 9)); if (Math.abs(progress() - shown) < .0004) shown = progress(); night += (isNight() - night) * (1 - Math.exp(-dt * 4)); pan += (panTo - pan) * (1 - Math.exp(-dt * 6));
    const p = shown, fold = step(.16, .46, p), colour = step(.42, .78, p), solid = step(.1, .24, p);
    back.rotation.x = -(1 - fold) * Math.PI / 2; left.rotation.z = (1 - fold) * Math.PI / 2; right.rotation.z = -(1 - fold) * Math.PI / 2; for (const s of shell) s.position.y = (1 - fold) * -.04; for (const s of shell) s.visible = p > .1; floor.visible = p > .1; room.visible = p > .02;
    room.scale.y = Math.max(.002, step(.24, .5, p)); pendant.visible = p > .4; pendant.position.y = (1 - step(.4, .58, p)) * 2; deskTop.visible = p < .75; gobo.visible = p < .3; outside.visible = p > .7; round.visible = me.blend > .6; garden.visible = p > .44; garden.scale.y = Math.max(.002, step(.44, .64, p));
    U.uSweep.value = -8.6 + colour * 19; mixc(U.uClay.value, 'clay'); for (const m of mats) { m.opacity = solid; const t = solid < 1; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } }
    mixc(ink.color, 'line'); ink.opacity = (small.matches ? .5 : .8) * (1 - colour) + .02; ink.visible = colour < .98;
    mixc(PU.uPaper.value, 'paper'); mixc(PU.uInk.value, 'ink'); mixc(PU.uRed.value, 'red'); mixc(scene.background, 'bg'); under.material.color.copy(scene.background); scene.fog.color.copy(scene.background);
    mixc(sky.color, 'sky').multiplyScalar(1.02 - night * .1); sky.opacity = hill.opacity = far.opacity = step(.72, .9, p); mixc(hill.color, 'hill'); mixc(far.color, 'far');
    mixc(hemi.color, 'hemi'); hemi.intensity = 2.5 - colour * (1.05 + night * .55); mixc(sun.color, 'sun'); sun.intensity = 2.6 + colour * (3.4 - night * 4.4); fill.intensity = 1.1 - night * colour * .85 - colour * .25; U.uSunColor.value.copy(sun.color).multiplyScalar(.55 - night * .35); mixc(U.uRim.value, 'rim').multiplyScalar(.6 + colour * .6);
    lampA.intensity = colour * (.9 + night * 4); lampB.intensity = colour * (2 + night * 7); lampC.intensity = colour * night * 2.4; lampD.intensity = colour * (2.4 + night * 5); lampE.intensity = colour * (.6 + night * 4); C.shoji.emissiveIntensity = colour * (.3 + night * .32); ember.emissiveIntensity = colour * (.8 + night * 3); glow.emissiveIntensity = colour * (.75 + night * 1.1); bulb.emissiveIntensity = colour * (1.6 + night * 3); isle.userData.lamp.emissiveIntensity = colour * (.5 + night * 1.5);
    renderer.toneMappingExposure = 1.12 + colour * .1 + night * .06; grade.uniforms.uT.value = time % 10; grade.uniforms.uK.value = .25 + colour * .75; mixc(grade.uniforms.uShade.value, 'shade'); mixc(grade.uniforms.uLight.value, 'light'); bloom.strength = .12 + colour * (.2 + night * .22); U2.uGloss.value = mirror ? colour : 0;
    beams.visible = dust.visible = colour > .02; mixc(beamMat.uniforms.uC.value, 'beam'); beamMat.uniforms.uA.value = colour * (.06 - night * .02); dust.material.opacity = colour * .55; dust.position.set(Math.sin(time * .13) * .12, Math.sin(time * .2) * .08, Math.cos(time * .11) * .1);

    stage.classList.toggle('seen', p > .85); stage.classList.toggle('far', me.wide); aim(p); const narrow = Math.max(1, 1.62 / camera.aspect), end = step(.72, .95, p); at.sub(to).multiplyScalar(1 + (narrow - 1) * (narrow > 1.3 ? .5 + .2 * step(.12, .46, p) * (1 - end) - .4 * end : .86)).add(to);
    mx += (mouse.x - mx) * (1 - Math.exp(-dt * 4)); my += (mouse.y - my) * (1 - Math.exp(-dt * 4)); const reach = narrow > 1.3 ? 4.6 : 1.9; const px = (pan * reach + (lite ? 0 : mx * .4)) * end; to.x += px * (narrow > 1.3 ? .95 : .7); camera.position.set(at.x + px * (narrow > 1.3 ? .95 : 1.4), at.y - (lite ? 0 : my * .2 * end), at.z);
    { const f = me.update(dt, p > .93, camera.aspect); camera.position.lerp(f.at, me.blend); to.lerp(f.to, me.blend); me.lens(camera.position, to, camera.aspect); } camera.lookAt(to);
    /* fog starts just behind the room, however far the camera had to step back */
    scene.fog.near = camera.position.distanceTo(to) + 11 - colour * 6.5; scene.fog.far = scene.fog.near + 34 - colour * 8;
    const off = 1 - step(.1, .42, p); if (small.matches) camera.setViewOffset(W, Hh, 0, -Hh * (.32 * off - .02 * (1 - off)), W, Hh); else camera.setViewOffset(W, Hh, -W * .235 * off, 0, W, Hh); camera.updateMatrixWorld();

    for (const id in things) { const g = things[id], u = g.userData; u.lift += ((hot === id ? 1 : 0) - u.lift) * (1 - Math.exp(-dt * 10)); g.position.y = u.y + u.lift * .07 + (id === 'city' ? Math.sin(time * .8) * .025 : 0); if (id === 'city') g.rotation.y = Math.sin(time * .16) * .3 - .2 + pan * .5; if (id === 'about') g.scale.y = 1 + Math.sin(time * 1.6) * .012;
      if (!small.matches && p > .85) { v.set(u.mid.x, id === 'city' ? 1.42 : Math.min(u.top + .06, 2.72), u.mid.z).project(camera); const l = links[id], w = l.offsetWidth, x = clamp((v.x + 1) / 2 * W - w / 2, 12, W - w - 12), y = clamp((1 - v.y) / 2 * Hh - l.offsetHeight / 2, 84, Hh - 90); l.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; const gone = Math.abs(v.x) > 1.02 || v.z > 1 || me.acting; l.style.opacity = gone ? 0 : 1; l.style.pointerEvents = gone ? 'none' : ''; } }
    leaves.visible = p > .55; if (leaves.visible) { L.forEach((f, i) => { f.t += f.v * dt; if (f.t > 1) f.t -= 1; const t = f.t; dummy.position.set(f.x + f.dx * t + Math.sin(t * 14 + f.r) * .14, 2.6 - t * 2.56, -6.6 + t * 9); dummy.rotation.set(t * 9 + f.r, t * 6, t * 11); dummy.scale.setScalar(f.s * colour * Math.min(1, t * 12, (1 - t) * 12)); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix); }); leaves.instanceMatrix.needsUpdate = true; }
    /* slower machines redraw the shadow and the reflection in turns */
    const turn = level ? ++odd % 2 : 2; if (Math.abs(p - cast) > .0002 || (p > .85 && turn)) { cast = p; renderer.shadowMap.needsUpdate = true; } renderer.info.reset(); if (mirror && colour > .02 && turn !== 1) reflect(); composer.render(dt);
  }

  /* ---------- loop, with a quality step-down for slower machines ---------- */
  let on = false, raf = 0, last = 0, dead = false, slow = 0, count = 0;
  const ease = () => { level++; if (level === 1) { renderer.setPixelRatio(1); if (ao) ao.enabled = false; } else { U2.uGloss.value = 0; } W = 0; resize(); };
  const loop = now => { raf = requestAnimationFrame(loop); const raw = now - last, dt = Math.min(.05, raw / 1000 || .016); last = now; draw(dt); if (raw < 250) { slow += raw; if (++count === 45) { if (slow / count > 24 && level < 1) ease(); slow = count = 0; } } };
  const toggle = () => { const go = on && !document.hidden && !dead; if (go && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } else if (!go) { cancelAnimationFrame(raf); raf = 0; } };
  /* the room is drawn into the composer's buffer, so compile for that: the screen would need other shaders */
  for (const t of [false, true]) { mats.forEach(m => { m.transparent = t; m.needsUpdate = true; }); renderer.setRenderTarget(composer.readBuffer); const made = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); await made; await beat(t ? .6 : .5); }
  /* draw each stage of the build once behind the loading screen, so the first scroll is smooth */
  const gl = renderer.getContext(); for (const k of [.06, .2, .5, .8, 1]) { shown = k; draw(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); await beat(.6 + k * .4); }
  shown = progress(); draw(.016);
  new IntersectionObserver(es => { on = es[0].isIntersecting; toggle(); }).observe(stage); document.addEventListener('visibilitychange', toggle); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; toggle(); onLost(); });
  return me;
}
