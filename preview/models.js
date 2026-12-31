/* The 3D stage: Blockbench models played back in the browser, plus the Blender turntables. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (s, r = document) => r.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* look: [camera distance, camera height, height it looks at], in model units (16 = one block) */
const MODELS = {
  hamster: { name: 'Hamster', text: 'A pet that rides in your hand, on your shoulder or on your head. It stuffs its cheeks with seeds.', look: [62, 20, 8], first: 'sit_beg', swaps: 1 },
  cat: { name: 'Ragdoll cat', text: 'A round, sleepy cat you can brush, feed and hug. It picks its own spot on the furniture.', look: [80, 28, 11] },
  duskfall: { name: 'Duskfall', text: 'A void scythe with its own way of fighting. Hold it, swing it, or sit on it and fly.', look: [104, 38, 15] },
  frostbite: { name: 'Frostbite', text: 'An ice greatsword for the winter season. The ultimate grows wings and drops a field of ice.', look: [108, 40, 14] },
  mace: { name: 'Cupid mace', text: 'A heavy heart on a chain. Every swing leaves a cloud of pink.', look: [108, 40, 14] },
  twinblade: { name: 'Twinblade', text: 'Two swords, one black and one void, with a spin that never quite stops.', look: [106, 40, 14] },
  emotes: { name: 'Emotes', text: 'One character, 119 moves. The arms bend at the elbow and the legs at the knee.', look: [92, 32, 14], first: '050_dance' }
};
const NAMES = { void_pegang: 'Hold', pegang: 'Hold' };
const label = n => NAMES[n] || (n = n.replace(/^animation\.hamster\.|^void_|^\d+_(trend_)?/, '').replace(/(\D)(\d)$/, '$1 $2').replace(/_+/g, ' ').replace(/ult$/, 'ultimate'), n[0].toUpperCase() + n.slice(1));

/* ---------- building ---------- */
const CORNERS = [ // north east south west up down: top-left, top-right, bottom-left, bottom-right (0 = from, 1 = to)
  [[1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]], [[1, 1, 1], [1, 1, 0], [1, 0, 1], [1, 0, 0]], [[0, 1, 1], [1, 1, 1], [0, 0, 1], [1, 0, 1]],
  [[0, 1, 0], [0, 1, 1], [0, 0, 0], [0, 0, 1]], [[0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1]], [[0, 0, 1], [1, 0, 1], [0, 0, 0], [1, 0, 0]]];
const rad = r => new THREE.Euler(...r.map(THREE.MathUtils.degToRad), 'ZYX');
function materials(tex) {
  return tex.map(t => { if (!t) return null; const im = new Image(), map = new THREE.Texture(im); im.onload = () => { map.needsUpdate = true; draw(); }; im.src = t.s;
    map.magFilter = map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; map.colorSpace = THREE.SRGBColorSpace; map.flipY = false;
    const glow = /light|glow|efek|shadow/.test(t.n), fx = glow || /fx|boom|wings/.test(t.n);
    return fx ? new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: .02, depthWrite: !glow, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ map, alphaTest: .4, side: THREE.DoubleSide }); });
}
function buildModel(data) {
  const root = new THREE.Group(), mats = materials(data.tex), v = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const bones = data.bones.map(b => {
    const g = new THREE.Group(), up = b.p < 0 ? [0, 0, 0] : data.bones[b.p].o; g.rotation.order = 'ZYX';
    g.userData = { p: b.o.map((n, i) => n - up[i]), r: (b.r || [0, 0, 0]).map(THREE.MathUtils.degToRad) };
    const parts = {};
    for (const e of b.e) {
      const mesh = !Array.isArray(e), o = mesh ? e.o : e[3], r = mesh ? e.r : e[4];
      if (r || mesh) m4.makeRotationFromEuler(rad(r || [0, 0, 0])).setPosition(o[0] - b.o[0], o[1] - b.o[1], o[2] - b.o[2]); else m4.makeTranslation(-b.o[0], -b.o[1], -b.o[2]);
      const off = !mesh && r ? o : [0, 0, 0], part = t => parts[t] ||= { p: [], u: [], i: [] };
      if (mesh) { for (const [t, vs, uv] of e.m) { const q = part(t), n = q.p.length / 3; vs.forEach(k => { v.set(...e.v[k]).applyMatrix4(m4); q.p.push(v.x, v.y, v.z); }); q.u.push(...uv);
        if (vs.length === 4) { const P = vs.map(k => new THREE.Vector3(...e.v[k])), side = (a, b, c, d) => P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a])).dot(P[b].clone().sub(P[a]).cross(P[d].clone().sub(P[a]))) < 0;
          // the corners are not always stored in order, so find the real diagonal
          const [a, b, c, d] = side(0, 1, 2, 3) ? [0, 2, 1, 3] : side(0, 2, 1, 3) ? [0, 1, 2, 3] : [0, 1, 3, 2]; q.i.push(n + a, n + b, n + c, n + a, n + c, n + d); } else q.i.push(n, n + 1, n + 2); } continue; }
      e[2].forEach((f, s) => { if (!f) return; const q = part(f[0]), n = q.p.length / 3;
        for (const c of CORNERS[s]) { v.set(e[c[0]][0] - off[0], e[c[1]][1] - off[1], e[c[2]][2] - off[2]).applyMatrix4(m4); q.p.push(v.x, v.y, v.z); }
        let uv = [[f[1], f[2]], [f[3], f[2]], [f[1], f[4]], [f[3], f[4]]]; for (let k = f[5] || 0; k > 0; k -= 90) uv = [uv[2], uv[0], uv[3], uv[1]]; q.u.push(...uv.flat()); q.i.push(n, n + 2, n + 1, n + 2, n + 3, n + 1); });
    }
    for (const [t, q] of Object.entries(parts)) { let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); geo.setIndex(q.i); geo.computeVertexNormals();
      const me = new THREE.Mesh(geo, mats[t]); me.castShadow = !!mats[t].isMeshLambertMaterial; g.add(me); }
    return g; });
  bones.forEach((g, i) => (data.bones[i].p < 0 ? root : bones[data.bones[i].p]).add(g));
  return { root, bones, mats, data };
}

/* ---------- playing: each key is [time, 0 linear | 1 curve | 2 hold, x, y, z, (x, y, z after the key)] ---------- */
const at = (k, n, late) => k[(late && k.length > 5 ? 5 : 2) + n];
function sample(ks, t, n) {
  let i = ks.length - 1; while (i > 0 && ks[i][0] > t) i--;
  const a = ks[i], b = ks[i + 1]; if (!b || a[1] === 2 || t <= a[0]) return at(a, n, t >= a[0]);
  const k = (t - a[0]) / (b[0] - a[0]), p1 = at(a, n, 1), p2 = at(b, n); if (a[1] !== 1 && b[1] !== 1) return p1 + (p2 - p1) * k;
  const p0 = i ? at(ks[i - 1], n, 1) : p1, p3 = ks[i + 2] ? at(ks[i + 2], n) : p2, m1 = (p2 - p0) / 2, m2 = (p3 - p1) / 2;
  return (2 * p1 - 2 * p2 + m1 + m2) * k ** 3 + (-3 * p1 + 3 * p2 - 2 * m1 - m2) * k * k + m1 * k + p1;
}
function pose({ bones }, clip, t) {
  bones.forEach((g, i) => { const { p, r } = g.userData, k = clip.t[i] || {}, s = (c, n, d) => k[c] ? sample(k[c], t, n) : d, d = THREE.MathUtils.degToRad;
    g.position.set(p[0] + s('p', 0, 0), p[1] + s('p', 1, 0), p[2] + s('p', 2, 0)); g.rotation.set(r[0] + d(s('r', 0, 0)), r[1] + d(s('r', 1, 0)), r[2] + d(s('r', 2, 0)));
    const x = s('s', 0, 1), y = s('s', 1, 1), z = s('s', 2, 1); g.visible = Math.abs(x) + Math.abs(y) + Math.abs(z) > .01; g.scale.set(x || 1e-4, y || 1e-4, z || 1e-4); });
}

/* ---------- the stage ---------- */
let renderer, scene, camera, orbit, floor, current, clip, time = 0, playing = !still, raf = 0, last = 0, seen = false, wanted;
const box = $('#stage3d'), canvas = $('canvas', box), list = $('#mlist'), clips = $('#mclips'), bar = $('#mbar'), play = $('#mplay'), note = $('#mnote'), swaps = $('#mswaps'), cache = {};
const draw = () => { if (renderer && !raf) raf = requestAnimationFrame(tick); };
function tick(now) {
  raf = 0; const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (current && clip) { if (playing) { time += dt; if (time >= clip.d) { if (clip.l) time %= clip.d; else return choose(current.data.anims[0], true); } bar.value = time / clip.d * 1000; } pose(current, clip, time); }
  const moving = orbit.update(); renderer.render(scene, camera); if (seen && (playing || moving)) draw();
}
const icon = () => { play.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor">${playing ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>'}</svg>`; play.setAttribute('aria-label', playing ? 'Pause' : 'Play'); };
function choose(c, auto) { clip = c; time = 0; if (!auto) playing = true; icon(); [...clips.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.n === c.n)); draw(); }
async function show(id) {
  wanted = id; const m = MODELS[id]; [...list.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); box.classList.add('busy'); note.innerHTML = `<b>${m.name}</b> ${m.text}`;
  try { cache[id] ||= buildModel(await fetch(`models/${id}.json`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); })); } catch (e) { if (wanted === id) note.textContent = 'This model did not load. Pick it again to retry.'; return; }
  if (wanted !== id) return;
  if (current) scene.remove(current.root); current = cache[id]; scene.add(current.root); box.classList.remove('busy');
  const far = m.look[0] * (camera.aspect < 1 ? 1 / camera.aspect ** .6 : 1); camera.position.set(-far * .42, m.look[1], -far * .9); orbit.target.set(0, m.look[2], 0); orbit.minDistance = far * .4; orbit.maxDistance = far * 2; floor.scale.setScalar(m.look[0] / 100);
  const a = current.data.anims; clips.replaceChildren(...a.map(c => { const b = document.createElement('button'); b.dataset.n = c.n; b.textContent = label(c.n); b.onclick = () => choose(c); return b; })); clips.scrollLeft = 0;
  swaps.replaceChildren(...(m.swaps ? current.data.tex.map((t, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', t.n.replace('hamster_', '') + ' fur'); b.style.background = { golden: '#D99A4E', white: '#F6F1EA', gray: '#8F8F96', panda: 'linear-gradient(90deg,#222 50%,#fff 50%)', cream: '#EFD9B4', brown: '#7A4E31', orange: '#E07B34', winter: '#BFD9EC' }[t.n.slice(8)]; b.onclick = () => { current.root.traverse(o => { if (o.isMesh) o.material = current.mats[i]; }); [...swaps.children].forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); }; b.setAttribute('aria-pressed', !i); return b; }) : []));
  const keep = playing; choose(a.find(c => c.n.endsWith(m.first || '\0')) || a[0]); playing = keep; icon(); const on = $('[aria-pressed="true"]', clips); clips.scrollLeft = on.offsetLeft - clips.offsetLeft - 20;
}
function size() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); }

function stage() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(32, 1, 1, 2000);
  scene.add(new THREE.HemisphereLight('#FFF3E4', '#6B5C93', 1.5)); const sun = new THREE.DirectionalLight('#FFE9CC', 1.7); sun.position.set(-50, 90, -60); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 260 }); sun.shadow.bias = -.002; sun.shadow.normalBias = .3; scene.add(sun);
  floor = new THREE.Group(); const disc = new THREE.Mesh(new THREE.CylinderGeometry(34, 36, 3, 72), new THREE.MeshLambertMaterial({ color: '#4B3A78' })); disc.position.y = -1.56; disc.receiveShadow = true; floor.add(disc);
  const ring = new THREE.Mesh(new THREE.RingGeometry(30.5, 31.1, 72), new THREE.MeshBasicMaterial({ color: '#C9A5F0' })); ring.rotation.x = -Math.PI / 2; ring.position.y = .02; floor.add(ring); scene.add(floor);
  orbit = new OrbitControls(camera, canvas); orbit.enablePan = false; orbit.enableZoom = false; orbit.enableDamping = true; orbit.maxPolarAngle = 1.62; orbit.minPolarAngle = .3; orbit.addEventListener('change', draw); canvas.style.touchAction = 'pan-y';
  $('#mzoom').onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = camera.position.clone().sub(orbit.target); d.setLength(Math.min(orbit.maxDistance, Math.max(orbit.minDistance, d.length() * +b.value))); camera.position.copy(orbit.target).add(d); draw(); };
  canvas.addEventListener('keydown', e => { const d = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const v = camera.position.clone().sub(orbit.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), d * .2); camera.position.copy(orbit.target).add(v); draw(); });
  play.onclick = () => { playing = !playing; icon(); draw(); }; bar.oninput = () => { playing = false; time = bar.value / 1000 * clip.d; icon(); draw(); }; bar.addEventListener('keydown', e => e.stopPropagation());
  list.replaceChildren(...Object.entries(MODELS).map(([id, m]) => { const b = document.createElement('button'); b.dataset.id = id; b.textContent = m.name; b.onclick = () => show(id); return b; }));
  new ResizeObserver(size).observe(box); new IntersectionObserver(e => { seen = e[0].isIntersecting; last = performance.now(); if (seen) draw(); }).observe(box); size(); show('hamster');
}

/* ---------- Blender: 24 angles on one sheet, 8 across ---------- */
document.querySelectorAll('.turn').forEach(el => {
  let f = 0, x = null; const set = n => { f = (n % 24 + 24) % 24; const k = Math.floor(f); el.style.backgroundPosition = `${(k % 8) / 7 * 100}% ${Math.floor(k / 8) / 2 * 100}%`; el.setAttribute('aria-valuenow', k * 15); };
  el.addEventListener('pointerdown', e => { x = e.clientX; el.setPointerCapture(e.pointerId); }); el.addEventListener('pointermove', e => { if (x === null) return; set(f - (e.clientX - x) / 14); x = e.clientX; });
  ['pointerup', 'pointercancel'].forEach(n => el.addEventListener(n, () => x = null));
  el.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); set(Math.floor(f) + d); } }); set(0);
  let near = false; new IntersectionObserver(e => { near = e[0].isIntersecting; if (near && !still) requestAnimationFrame(spin); }).observe(el); let was = 0;
  function spin(t) { if (!near) { was = 0; return; } if (was && x === null && !el.matches(':hover,:focus')) set(f + Math.min(60, t - was) / 260); was = t; requestAnimationFrame(spin); }
});
/* film shots: play while on screen, never on their own when motion is reduced */
const films = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting: on }) => on && !still ? v.play().catch(() => {}) : v.pause()), { threshold: .3 });
document.querySelectorAll('#models video').forEach(v => { if (still) v.controls = true; films.observe(v); });

try { stage(); } catch (e) { console.warn('3D stage unavailable', e); box.closest('.stagebox').classList.add('off'); }
