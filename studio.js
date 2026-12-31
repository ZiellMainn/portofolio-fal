/* The opening room: a floor plan that folds up into a studio, then becomes the project menu.
   Everything is built from code. One number (scroll progress, 0 to 1) drives it all. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export function start({ progress, onLost }) {
  const canvas = document.getElementById('room');
  const links = Object.fromEntries([...document.querySelectorAll('.objs a')].map(a => [a.dataset.obj, a]));
  const small = matchMedia('(max-width:980px)');
  const lite = small.matches || matchMedia('(pointer:coarse)').matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lite ? 1.5 : 1.75));
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 60);

  /* ---------- materials: clay first, then colour sweeps in from the left ---------- */
  const uSweep = { value: -9 }, uClay = { value: new THREE.Color() };
  const mats = [];
  const paint = (color, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: .85, transparent: true, ...extra });
    m.onBeforeCompile = s => {
      s.uniforms.uSweep = uSweep; s.uniforms.uClay = uClay;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvAt=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;uniform float uSweep;uniform vec3 uClay;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat painted=1.-smoothstep(uSweep-.5,uSweep,vAt.x+vAt.y*.25);\ndiffuseColor.rgb=mix(uClay,diffuseColor.rgb,painted);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=painted;');
    };
    mats.push(m); return m;
  };
  const ink = new THREE.LineBasicMaterial({ transparent: true }), shellInk = ink.clone();
  const C = { wood: paint('#A8683C'), dark: paint('#5B3522'), wall: paint('#EBCFA8', { side: THREE.DoubleSide }), floor: paint('#C08A55'),
    rust: paint('#B4472A'), mustard: paint('#D99A2B'), olive: paint('#5E6B34'), plum: paint('#6B2C35'), cream: paint('#FBF3E6'),
    black: paint('#241912'), card: paint('#C99A63'), green: paint('#7DA35C'), road: paint('#6C6A66'), indigo: paint('#2A2440') };

  const add = (parent, geo, mat, x = 0, y = 0, z = 0, opt = {}) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    if (opt.r) m.rotation.set(...opt.r);
    m.castShadow = m.receiveShadow = true;
    if (opt.line !== false) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), opt.ink || ink));
    parent.add(m); return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n);
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const picture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const screen = t => paint('#ffffff', { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .55 });

  /* ---------- shell: walls lie flat on the paper and hinge up ---------- */
  const H = 3, HX = 3, HZ = 2.25;
  add(scene, box(HX * 2, .08, HZ * 2), C.floor, 0, -.04, 0, { ink: shellInk });
  for (let x = -2.5; x < 3; x += .5) add(scene, box(.012, .004, HZ * 2), C.dark, x, .001, 0, { line: false });
  const back = group(scene, 0, 0, -HZ), left = group(scene, -HX, 0, 0), right = group(scene, HX, 0, 0);

  const wall = new THREE.Shape([[-HX, 0], [HX, 0], [HX, H], [-HX, H]].map(p => new THREE.Vector2(...p)));
  const WX = 1.35, W0 = 1.3, W1 = 2.62;
  wall.holes.push(new THREE.Path([[-WX, W0], [-WX, W1], [WX, W1], [WX, W0]].map(p => new THREE.Vector2(...p))));
  add(back, new THREE.ExtrudeGeometry(wall, { depth: .08, bevelEnabled: false }), C.wall, 0, 0, -.08, { ink: shellInk });
  for (const x of [-WX, -.45, .45, WX]) add(back, box(.06, W1 - W0, .1), C.dark, x, (W0 + W1) / 2, -.03, { ink: shellInk });
  for (const y of [W0, 2.18, W1]) add(back, box(WX * 2 + .06, .06, .1), C.dark, 0, y, -.03, { ink: shellInk });
  add(back, box(WX * 2 + .3, .05, .22), C.dark, 0, W0 - .05, .06, { ink: shellInk });
  add(left, box(.08, H, HZ * 2), C.wall, -.04, H / 2, 0, { ink: shellInk });
  add(right, box(.08, H, HZ * 2), C.wall, .04, H / 2, 0, { ink: shellInk });

  /* the view outside: sky and a maple */
  const sky = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
  const outside = group(scene, 0, 0, -HZ - .5);
  outside.add(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.9), sky)); outside.children[0].position.set(0, 1.77, -.6);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dummy = new THREE.Object3D();
  const leafShape = new THREE.Shape(); leafShape.moveTo(0, -.07); leafShape.quadraticCurveTo(.06, 0, 0, .07); leafShape.quadraticCurveTo(-.06, 0, 0, -.07);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 5);
  const cols = ['#B4472A', '#D99A2B', '#C9772F', '#6B2C35'].map(c => new THREE.Color(c));
  const treeMat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide });
  const crown = new THREE.InstancedMesh(leafGeo, treeMat, 420); outside.add(crown);
  for (let i = 0; i < 420; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()), k = i % 3;
    dummy.position.set([1.25, .45, 1.7][k] + Math.cos(a) * r * [.75, .5, .5][k], [2.55, 2.75, 1.95][k] + Math.sin(a) * r * [.42, .3, .34][k], -.4 + rnd() * .3);
    dummy.rotation.set(rnd() - .5, rnd() - .5, rnd() * 6.3); dummy.scale.setScalar(1.2 + rnd() * 1.1); dummy.updateMatrix(); if (dummy.position.y > 2.6) dummy.matrix.makeScale(0, 0, 0); crown.setMatrixAt(i, dummy.matrix); crown.setColorAt(i, cols[(rnd() * 3) | 0]); }

  /* ---------- furniture: grows out of the plan ---------- */
  const room = group(scene);
  add(room, cyl(1.35, 1.35, .02, 48), C.plum, 0, .015, .55);
  add(room, cyl(1.12, 1.12, .022, 48), C.mustard, 0, .017, .55);
  const DY = .82;
  add(room, box(3.3, .08, 1.05), C.wood, 0, DY - .04, -1.6);
  for (const x of [-1.5, 1.5]) for (const z of [-2.02, -1.18]) add(room, box(.09, DY - .08, .09), C.dark, x, (DY - .08) / 2, z);
  add(room, cyl(.27, .24, .07), C.rust, .55, .55, -.35);
  for (const a of [.5, 2.6, 4.7]) add(room, cyl(.025, .03, .52, 8), C.dark, .55 + Math.cos(a) * .17, .26, -.35 + Math.sin(a) * .17);

  /* shelf and frames on the side walls */
  add(room, box(.3, .05, 1.5), C.dark, -HX + .15, 1.75, -1.1);
  ['rust', 'olive', 'mustard', 'plum', 'cream', 'rust', 'mustard'].forEach((c, i) => add(room, box(.2, .3 + (i % 3) * .05, .085), C[c], -HX + .14, 1.94 + (i % 3) * .025, -1.7 + i * .1));
  const pot = (p, x, z, s) => { add(p, cyl(.2 * s, .14 * s, .32 * s, 14), C.rust, x, .16 * s, z); };
  pot(room, 2.55, -1.8, 1.3);
  add(room, cyl(.025, .045, 1.5, 7), C.dark, 2.55, 1.0, -1.8, { r: [.05, 0, .08], line: false });
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * .42;
    add(room, new THREE.OctahedronGeometry(.09 + rnd() * .08), [C.rust, C.mustard, C.rust][i % 3], 2.46 + Math.cos(a) * r * .9, 1.75 + (rnd() - .5) * .75, -1.72 + Math.sin(a) * r, { r: [a, a, 0], line: false }); }
  [['olive', -.55, .5], ['rust', .25, .42]].forEach(([c, z, h]) => { add(room, box(.03, h + .1, .5), C.dark, HX - .02, 1.95, z); add(room, box(.02, h, .4), C[c], HX - .04, 1.95, z); });

  /* desk lamp and hanging lamp */
  const glow = paint('#FFD9A8', { emissive: '#FF9A3C' });
  add(room, cyl(.12, .13, .03), C.black, 1.38, DY + .015, -1.88);
  add(room, cyl(.014, .014, .5, 8), C.black, 1.38, DY + .27, -1.88, { line: false });
  add(room, cyl(.07, .17, .18), C.mustard, 1.38, DY + .56, -1.86);
  add(room, new THREE.SphereGeometry(.07, 16, 12), glow, 1.38, DY + .47, -1.86, { line: false });
  const pendant = group(scene, -1.75, 0, -.2);
  add(pendant, cyl(.008, .008, .9, 6), C.black, 0, 2.95, 0, { line: false });
  add(pendant, new THREE.SphereGeometry(.24, 20, 14), glow, 0, 2.35, 0, { line: false }).castShadow = false;

  /* ---------- the five projects ---------- */
  const things = {};
  const thing = (id, x, y, z, top) => { const g = group(room, x, y, z); g.userData = { id, y, top, lift: 0 }; things[id] = g; return g; };

  const ck = thing('coffee-kos', -1.12, DY, -1.36, .5);
  const phone = group(ck, 0, .02, 0); phone.rotation.x = -.28;
  add(phone, box(.23, .44, .025), C.black, 0, .22, 0);
  add(phone, new THREE.PlaneGeometry(.205, .41), screen(picture(205, 410, (c, w, h) => {
    c.fillStyle = '#FBF5EE'; c.fillRect(0, 0, w, h); c.fillStyle = '#C9A27E'; c.beginPath(); c.roundRect(16, 60, w - 32, 140, 20); c.fill();
    c.fillStyle = '#fff'; c.font = '700 24px Fraunces,Georgia,serif'; c.textAlign = 'center'; c.fillText('Coffee Kos', w / 2, 138);
    for (let i = 0; i < 8; i++) { c.fillStyle = i === 2 ? '#5B3522' : '#EADBC9'; c.beginPath(); c.roundRect(16 + (i % 4) * 45, 222 + (i >> 2) * 46, 38, 38, 9); c.fill(); }
    c.fillStyle = '#5B3522'; c.beginPath(); c.roundRect(16, 338, w - 32, 44, 14); c.fill(); })), 0, .22, .0135, { line: false });
  add(ck, box(.2, .03, .16), C.dark, 0, .015, -.03);
  add(ck, cyl(.085, .065, .13), C.cream, .28, .065, .06);
  add(ck, cyl(.074, .074, .01), C.dark, .28, .127, .06, { line: false });
  add(ck, new THREE.TorusGeometry(.042, .012, 8, 16), C.cream, .375, .07, .06, { line: false });

  const kk = thing('kkb-hub', 0, DY, -1.8, .82);
  add(kk, cyl(.17, .19, .025), C.black, 0, .0125, 0);
  add(kk, box(.06, .2, .04), C.black, 0, .12, -.02);
  add(kk, box(1.02, .62, .04), C.black, 0, .5, 0);
  add(kk, new THREE.PlaneGeometry(.96, .56), screen(picture(768, 448, (c, w, h) => {
    c.fillStyle = '#1F1B33'; c.fillRect(0, 0, w, h); c.fillStyle = '#2A2440'; c.fillRect(0, 0, 170, h);
    c.fillStyle = '#E5484D'; c.fillRect(74, 34, 14, 44); c.fillRect(59, 49, 44, 14);
    for (let i = 0; i < 5; i++) { c.fillStyle = i === 0 ? '#E5484D' : '#4A4368'; c.beginPath(); c.roundRect(28, 116 + i * 52, 114, 26, 8); c.fill(); }
    c.fillStyle = '#fff'; c.font = '700 44px Fraunces,Georgia,serif'; c.fillText('KKB-HUB', 206, 78);
    for (let i = 0; i < 3; i++) { c.fillStyle = '#332D50'; c.beginPath(); c.roundRect(206 + i * 180, 112, 162, 96, 14); c.fill(); }
    for (let i = 0; i < 4; i++) { c.fillStyle = '#332D50'; c.beginPath(); c.roundRect(206, 230 + i * 50, 522, 38, 9); c.fill(); c.fillStyle = ['#7DB35C', '#7DB35C', '#D99A2B', '#E5484D'][i]; c.beginPath(); c.arc(228, 249 + i * 50, 8, 0, 7); c.fill(); } })), 0, .5, .022, { line: false });
  add(kk, box(.62, .02, .2), C.cream, 0, .01, .46);

  const ru = thing('ruang-uas', .98, DY, -1.34, .16); ru.rotation.y = -.16;
  add(ru, box(.66, .015, .44), C.plum, 0, .008, 0);
  const page = (side) => screen(picture(256, 340, (c, w, h) => { c.fillStyle = '#FFFBF2'; c.fillRect(0, 0, w, h); c.fillStyle = side ? '#D99A2B' : '#B4472A'; c.fillRect(26, 30, 130, 16);
    for (let i = 0; i < 9; i++) { c.fillStyle = i === 3 && side ? '#F3D58E' : '#CDBBA4'; c.fillRect(26, 74 + i * 27, i % 4 === 3 ? 130 : 200, 9); } }));
  add(ru, box(.31, .03, .41), C.cream, -.157, .03, 0); add(ru, box(.31, .03, .41), C.cream, .157, .03, 0);
  add(ru, new THREE.PlaneGeometry(.3, .4), page(0), -.157, .0465, 0, { r: [-Math.PI / 2, 0, 0], line: false });
  add(ru, new THREE.PlaneGeometry(.3, .4), page(1), .157, .0465, 0, { r: [-Math.PI / 2, 0, 0], line: false });
  add(ru, cyl(.012, .012, .34, 8), C.mustard, .42, .02, .04, { r: [Math.PI / 2, 0, .3], line: false });

  const lf = thing('lof-filkom', -2.05, 0, .0, 1.0); lf.rotation.y = .35;
  add(lf, box(.8, .36, .56), C.dark, 0, .18, 0);
  const crate = group(lf, 0, .36, 0);
  for (const [w, d, x, z] of [[.66, .025, 0, .21], [.66, .025, 0, -.21], [.025, .44, -.33, 0], [.025, .44, .33, 0]]) add(crate, box(w, .32, d), C.card, x, .16, z);
  add(crate, box(.64, .02, .42), C.card, 0, .02, 0);
  add(crate, box(.2, .012, .42), C.card, -.42, .3, 0, { r: [0, 0, .7] }); add(crate, box(.2, .012, .42), C.card, .42, .3, 0, { r: [0, 0, -.7] });
  add(crate, box(.3, .14, .006), C.cream, 0, .17, .225);
  add(crate, cyl(.055, .055, .4, 14), C.olive, -.17, .28, 0); add(crate, cyl(.03, .03, .06, 12), C.cream, -.17, .51, 0);
  add(crate, box(.24, .3, .12), C.rust, .13, .27, -.05, { r: [0, .3, .12] });
  add(crate, cyl(.02, .02, .55, 8), C.plum, .02, .35, .1, { r: [.1, 0, -.35], line: false });

  const pk = thing('parkirku', 1.98, 0, .1, .85); pk.rotation.y = -.42;
  add(pk, box(1.2, .06, .8), C.wood, 0, .53, 0);
  for (const x of [-.52, .52]) for (const z of [-.32, .32]) add(pk, box(.06, .5, .06), C.dark, x, .25, z);
  add(pk, box(1.06, .03, .68), C.green, 0, .575, 0); add(pk, box(.94, .012, .56), C.road, 0, .597, 0);
  for (let i = 0; i <= 5; i++) for (const z of [-.17, .17]) add(pk, box(.012, .006, .2), C.cream, -.42 + i * .168, .606, z, { line: false });
  [[0, -1, 'rust'], [2, -1, 'cream'], [3, -1, 'mustard'], [1, 1, 'indigo'], [4, 1, 'rust']].forEach(([i, s, c]) => { const x = -.336 + i * .168, z = s * .17;
    add(pk, box(.09, .045, .17), C[c], x, .632, z); add(pk, box(.076, .036, .085), C.black, x, .67, z, { line: false }); });
  add(pk, cyl(.008, .008, .2, 6), C.black, .47, .7, .3, { line: false }); add(pk, box(.1, .1, .014), C.indigo, .47, .82, .3);

  /* ---------- merge: one mesh per material and moving part, instead of hundreds ---------- */
  const merge = (list, root, make) => { const names = ['position', 'normal', 'uv'].filter(n => list[0].geometry.attributes[n]), out = new THREE.BufferGeometry(), inv = root.matrixWorld.clone().invert();
    const parts = list.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); return g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); });
    for (const n of names) { const size = parts[0].attributes[n].itemSize, all = new Float32Array(parts.reduce((t, g) => t + g.attributes[n].array.length, 0)); let i = 0; for (const g of parts) { all.set(g.attributes[n].array, i); i += g.attributes[n].array.length; } out.setAttribute(n, new THREE.BufferAttribute(all, size)); }
    return make(out, list[0]); };
  scene.updateMatrixWorld(true);
  const parts = [...Object.values(things), room, back, left, right, pendant, scene];
  for (const root of parts) { const sets = new Map();
    const gather = o => { for (const c of o.children) { if (parts.includes(c) || c === outside) continue; if (c.geometry) { const k = c.type + c.material.uuid + c.castShadow; sets.has(k) ? sets.get(k).push(c) : sets.set(k, [c]); } gather(c); } };
    gather(root);
    const made = [...sets.values()].map(l => merge(l, root, (g, o) => { const m = o.isMesh ? new THREE.Mesh(g, o.material) : new THREE.LineSegments(g, o.material); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; return m; }));
    for (const c of [...root.children]) if (!parts.includes(c) && c !== outside) root.remove(c);
    root.add(...made); }

  /* ---------- leaves drifting in through the window ---------- */
  const N = lite ? 16 : 44;
  const leafMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, roughness: .8 });
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, N); leaves.frustumCulled = false; scene.add(leaves);
  const L = [...Array(N)].map((_, i) => { leaves.setColorAt(i, cols[i % 4]); return { t: rnd(), v: .045 + rnd() * .05, x: (rnd() - .5) * 2.2, dx: (rnd() - .5) * 3.4, s: .7 + rnd() * .7, r: rnd() * 6 }; });

  /* ---------- light ---------- */
  const hemi = new THREE.HemisphereLight('#fff', '#B98A5E', 1.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#FFD9A0', 3.4); sun.position.set(-2.6, 5.2, -5); sun.castShadow = !lite;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: .5, far: 16 }); scene.add(sun);
  const fill = new THREE.DirectionalLight('#FFF1DE', .9); fill.position.set(2, 4, 6); scene.add(fill);
  const lampA = new THREE.PointLight('#FFB65C', 0, 5, 1.6); lampA.position.set(1.36, DY + .42, -1.7); scene.add(lampA);
  const lampB = new THREE.PointLight('#FFB65C', 0, 7, 1.4); lampB.position.set(-1.75, 2.1, -.2); scene.add(lampB);

  /* ---------- camera path ---------- */
  const path = [
    { p: 0, at: [0, 10.4, .6], to: [0, 0, 0] },
    { p: .15, at: [0, 10.2, .9], to: [0, 0, 0] },
    { p: .48, at: [3.4, 6.4, 7.2], to: [0, .7, -.3] },
    { p: .78, at: [.25, 2.35, 5.7], to: [0, 1.05, -.7] },
    { p: 1, at: [0, 2.05, 5.0], to: [0, 1.08, -.8] }];
  const at = new THREE.Vector3(), to = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const aim = p => { let i = 0; while (i < path.length - 2 && p > path[i + 1].p) i++; const k = step(path[i].p, path[i + 1].p, p);
    at.fromArray(path[i].at).lerp(a.fromArray(path[i + 1].at), k); to.fromArray(path[i].to).lerp(b.fromArray(path[i + 1].to), k); };

  let W = 1, Hh = 1;
  const resize = () => { W = canvas.clientWidth; Hh = canvas.clientHeight; renderer.setSize(W, Hh, false); camera.aspect = W / Hh; };
  resize(); new ResizeObserver(resize).observe(canvas);

  /* ---------- pointer ---------- */
  const mouse = { x: 0, y: 0 }, ray = new THREE.Raycaster(), at2 = new THREE.Vector2(); let hot = null, shown = progress();
  const pick = e => { if (shown < .78) return null; const r = canvas.getBoundingClientRect(); at2.set((e.clientX - r.left) / W * 2 - 1, 1 - (e.clientY - r.top) / Hh * 2); ray.setFromCamera(at2, camera);
    let o = ray.intersectObjects(Object.values(things), true).find(h => h.object.isMesh)?.object; while (o && !o.userData.id) o = o.parent; return o ? o.userData.id : null; };
  const heat = id => { if (hot === id) return; hot = id; for (const k in links) links[k].classList.toggle('on', k === id); canvas.style.cursor = id ? 'pointer' : ''; };
  const stage = canvas.parentElement;
  stage.addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; if (e.target === canvas) heat(pick(e)); });
  canvas.addEventListener('pointerleave', () => heat(null));
  canvas.addEventListener('click', e => { const id = pick(e); if (id) links[id].click(); });
  for (const id in links) { links[id].addEventListener('pointerenter', () => heat(id)); links[id].addEventListener('focus', () => heat(id)); links[id].addEventListener('pointerleave', () => heat(null)); links[id].addEventListener('blur', () => heat(null)); }

  /* ---------- day and night ---------- */
  const day = { clay: '#E9D8C2', ink: '#4A372A', sky: '#F6DDB4', sun: '#FFD9A0', hemi: '#FFF4E4' }, dark = { clay: '#4A382D', ink: '#D9C3A8', sky: '#1B2140', sun: '#7F93D6', hemi: '#8A86B8' };
  for (const o of [day, dark]) for (const k in o) o[k] = new THREE.Color(o[k]);
  const isNight = () => document.documentElement.dataset.theme === 'night' ? 1 : 0; let night = isNight();

  /* ---------- frame ---------- */
  const v = new THREE.Vector3(); let mx = 0, my = 0, cast = -1;
  function draw(dt) {
    shown += (progress() - shown) * (1 - Math.exp(-dt * 9)); if (Math.abs(progress() - shown) < .0004) shown = progress();
    night += (isNight() - night) * (1 - Math.exp(-dt * 4));
    const p = shown, fold = step(.17, .46, p), colour = step(.44, .76, p), solid = step(.13, .27, p);

    back.rotation.x = -(1 - fold) * Math.PI / 2; left.rotation.z = (1 - fold) * Math.PI / 2; right.rotation.z = -(1 - fold) * Math.PI / 2;
    room.scale.y = Math.max(.002, step(.24, .5, p)); pendant.visible = p > .4; pendant.position.y = (1 - step(.4, .56, p)) * 2;
    uSweep.value = -4.2 + colour * 9; uClay.value.lerpColors(day.clay, dark.clay, night);
    for (const m of mats) { m.opacity = solid; const t = solid < 1; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } }
    ink.color.lerpColors(day.ink, dark.ink, night * (1 - colour)); ink.opacity = Math.min(.85 - colour * .62, small.matches ? .3 + fold : 1); shellInk.color.copy(ink.color); shellInk.opacity = Math.min(ink.opacity, .1 + fold);
    sky.color.lerpColors(day.sky, dark.sky, night); sky.opacity = colour; treeMat.opacity = colour; treeMat.color.setScalar(1 - night * .6);

    hemi.color.lerpColors(day.hemi, dark.hemi, night); hemi.intensity = 1.6 - night * colour * 1.15;
    sun.color.lerpColors(day.sun, dark.sun, night); sun.intensity = 3.2 - night * 2.5; fill.intensity = .9 - night * .75;
    lampA.intensity = colour * (.8 + night * 3.4); lampB.intensity = colour * (.8 + night * 7); glow.emissiveIntensity = .35 + night * .75;

    aim(p);
    const narrow = Math.max(1, 1.6 / camera.aspect); at.sub(to).multiplyScalar(1 + (narrow - 1) * .86).add(to);
    const free = step(.7, .95, p) * (lite ? 0 : 1); mx += (mouse.x - mx) * (1 - Math.exp(-dt * 4)); my += (mouse.y - my) * (1 - Math.exp(-dt * 4));
    camera.position.set(at.x + mx * .35 * free, at.y - my * .18 * free, at.z); camera.lookAt(to);
    const off = 1 - step(.12, .46, p);
    if (small.matches) camera.setViewOffset(W, Hh, 0, -Hh * (.36 * off - .06 * (1 - off)), W, Hh); else camera.setViewOffset(W, Hh, -W * .235 * off, 0, W, Hh);
    camera.updateMatrixWorld();

    for (const id in things) { const g = things[id], u = g.userData; u.lift += ((hot === id ? 1 : 0) - u.lift) * (1 - Math.exp(-dt * 10)); g.position.y = u.y + u.lift * .07;
      if (!small.matches && p > .7) { v.set(0, u.top + .1, 0); g.localToWorld(v); v.project(camera); const l = links[id], w = l.offsetWidth;
        const x = clamp((v.x + 1) / 2 * W - w / 2, 12, W - w - 12), y = clamp((1 - v.y) / 2 * Hh - l.offsetHeight, 90, Hh - 80); l.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }

    leafMat.opacity = step(.55, .75, p); leaves.visible = p > .55;
    if (leaves.visible) { L.forEach((f, i) => { f.t += f.v * dt; if (f.t > 1) f.t -= 1; const t = f.t;
      dummy.position.set(f.x + f.dx * t + Math.sin(t * 14 + f.r) * .14, 2.5 - t * 2.48, -2.6 + t * 4.4); dummy.rotation.set(t * 9 + f.r, t * 6, t * 11); dummy.scale.setScalar(f.s * Math.min(1, t * 12, (1 - t) * 12)); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix); }); leaves.instanceMatrix.needsUpdate = true; }
    const moved = p + Object.values(things).reduce((t, g) => t + g.userData.lift, 0);
    if (Math.abs(moved - cast) > .0002) { cast = moved; renderer.shadowMap.needsUpdate = true; }
    renderer.render(scene, camera);
  }

  let on = false, raf = 0, last = 0, dead = false;
  const loop = now => { raf = requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; draw(dt); };
  const toggle = () => { const go = on && !document.hidden && !dead; if (go && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } else if (!go) { cancelAnimationFrame(raf); raf = 0; } };
  new IntersectionObserver(es => { on = es[0].isIntersecting; toggle(); }).observe(stage);
  document.addEventListener('visibilitychange', toggle);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; toggle(); onLost(); });
  for (const t of [false, true]) { mats.forEach(m => { m.transparent = t; m.needsUpdate = true; }); renderer.compile(scene, camera); }
  draw(.016);
}
