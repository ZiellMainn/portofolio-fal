/* A small me who walks around the studio: the body, the way around the furniture,
   the third-person camera, and the walk-up-and-open move that leads into a project. */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
const ease = k => k * k * (3 - 2 * k), turnTo = (a, b) => ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;

/* ---------- where feet can go ---------- */
const R = .2, WEST = -6.7, EAST = 6.7, NORTH = -4.4, SOUTH = 3.35;
const ROUND = [[2.72, -2.25, .27], [-6.55, -2.15, .26], [-5.15, 2.8, .46], [-3.5, 2.25, .62], [-4.9, -.55, .3], [3.3, 2.45, .44], [-2.05, -2.85, .26], [0, .3, .62], [-2.6, -.4, .1], [2.6, -.4, .1], [6.55, .15, .15], [-6.6, 2.2, .15], [-2.25, -2.1, .14]];
/* walls first, then furniture; the gap in the north wall leads to the veranda */
const BLOCK = [[-9, -1.5, -9, -3.5], [1.5, 9, -9, -3.5], [-9, -4.7, -4, -2.78], [-4.5, -2.55, -4, -3.1], [-2.66, -2.54, -4, -2.5], [2.54, 2.66, -4, -2.5], [3.1, 6.4, -4, -2.42], [6.42, 9, -2.24, -.46], [3.85, 5.55, .72, 2.18], [-4.98, -4.52, .55, 1.95]];
/* where I stand to open each thing */
const SPOT = { shelf: [-3.65, -2.6], evanthe: [-5.9, -2.3], 'coffee-kos': [3.6, -2.05], 'kkb-hub': [4.75, -2.05], 'ruang-uas': [5.6, -2.05], lamp: [6.15, -2.05], 'evanthe-panel': [2.8, -1.65], 'evanthe-site': [6.05, -1.65], 'gold-signal': [6.05, -.85], wedding: [5.3, 2.5],
  'ketiban-proyek': [5.6, -1.3], visual: [-5.75, -.1], models: [-4.7, .1], parkirku: [-2.95, 3.2], about: [2.75, 3.05], city: [0, 1.35], 'lof-filkom': [-5.9, 2.75], contact: [-1.55, -2.5] };

const free = (x, z, pad = R - .01) => x >= WEST && x <= EAST && z >= NORTH && z <= SOUTH && ROUND.every(([a, b, r]) => Math.hypot(x - a, z - b) >= r + pad) && BLOCK.every(([a, b, c, d]) => x < a - pad || x > b + pad || z < c - pad || z > d + pad);
/* push a point out of whatever it is standing in */
export const slide = (x, z) => { for (let i = 0; i < 6; i++) { for (const [a, b, r] of ROUND) { const dx = x - a, dz = z - b, d = Math.hypot(dx, dz) || .001; if (d < r + R) { x = a + dx / d * (r + R); z = b + dz / d * (r + R); } }
  for (const [a, b, c, d] of BLOCK) if (x > a - R && x < b + R && z > c - R && z < d + R) { const out = [x - a + R, b + R - x, d + R - z, z - c + R], k = out.indexOf(Math.min(...out)); if (k === 0) x = a - R; else if (k === 1) x = b + R; else if (k === 2) z = d + R; else z = c - R; }
  x = clamp(x, WEST, EAST); z = clamp(z, NORTH, SOUTH); } return [x, z]; };
const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .05); for (let i = 1; i < n; i++) if (!free(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, R - .03)) return false; return true; };
/* shortest way over a 10 cm grid, then pulled straight */
const STEP = .1, NX = Math.round((EAST - WEST) / STEP) + 1, NZ = Math.round((SOUTH - NORTH) / STEP) + 1;
const open = Array.from({ length: NX * NZ }, (_, i) => free(WEST + i % NX * STEP, NORTH + Math.floor(i / NX) * STEP));
const cell = ([x, z]) => { let best = 0, near = 1e9; open.forEach((o, i) => { if (!o) return; const d = Math.hypot(WEST + i % NX * STEP - x, NORTH + Math.floor(i / NX) * STEP - z); if (d < near) { near = d; best = i; } }); return best; };
export function route(from, goal) {
  goal = slide(...goal); if (!free(...goal, R - .03)) { const i = cell(goal); goal = [WEST + i % NX * STEP, NORTH + Math.floor(i / NX) * STEP]; } if (clear(from, goal)) return [goal];
  const end = cell(from), start = cell(goal), cost = new Float32Array(NX * NZ).fill(1e9), next = new Int32Array(NX * NZ).fill(-1), queue = [start]; cost[start] = 0;
  for (let n = 0; n < queue.length; n++) { const i = queue[n], x = i % NX, z = Math.floor(i / NX); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const u = x + a, w = z + b, j = w * NX + u; if ((!a && !b) || u < 0 || w < 0 || u >= NX || w >= NZ || !open[j]) continue; const c = cost[i] + Math.hypot(a, b); if (c < cost[j] - 1e-4) { cost[j] = c; next[j] = i; queue.push(j); } } }
  const way = []; for (let i = end; i !== -1; i = next[i]) way.push([WEST + i % NX * STEP, NORTH + Math.floor(i / NX) * STEP]); way.push(goal);
  const path = []; let at = from; for (let i = 0; i < way.length;) { let far = i; for (let j = way.length - 1; j > i; j--) if (clear(at, way[j])) { far = j; break; } at = way[far]; path.push(at); i = far + 1; } return path;
}

/* ---------- the body, dressed like the photo on the About page ---------- */
function body(THREE, { paint, add, box, cyl, ball, group, picture, maps, noise, own, lite }, scene) {
  /* every cloth gets its own noise-made colour, height and roughness maps, and its height map also shades the hollows */
  const grain = (kind, u, v) => Object.fromEntries(Object.entries(maps[kind]).map(([k, t]) => { const c = t.clone(); c.repeat.set(u, v); c.needsUpdate = true; return [k, c]; }));
  const wear = (color, kind, u, v, { bump = 1, rim = 3, through = 0, flesh = false, ...rest } = {}) => { const m = paint(color, null, { roughness: 1, ...grain(kind, u, v), bumpScale: bump, ...rest }, through); m.userData.key = 'me' + rim + flesh;
    m.userData.patch = s => { s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance+=uRim*pow(1.-clamp(dot(nonPerturbedNormal,toEye),0.,1.),4.);', `totalEmissiveRadiance+=uRim*${rim.toFixed(1)}*pow(1.-clamp(dot(nonPerturbedNormal,toEye),0.,1.),2.8);` + (flesh ? 'float lean=dot(nonPerturbedNormal,sunV);totalEmissiveRadiance+=vec3(.5,.13,.07)*uSunColor*smoothstep(-.4,.05,lean)*(1.-smoothstep(.05,.5,lean))*.42*painted;' : '') + `totalEmissiveRadiance+=diffuseColor.rgb*${flesh ? '.19' : '.07'}*painted;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(' + (flesh ? '.97,1.03' : '.72,1.06') + ',texture2D(bumpMap,vBumpMapUv).r);'); }; return m; };
  const skin = wear('#EDB994', 'skin', 3, 2, { bump: .08, rim: 2, through: .55, flesh: true }), veil = wear('#74293B', 'crepe', 5, 3, { bump: .7, rim: 4, through: .35, side: THREE.DoubleSide }), tee = wear('#54392F', 'crepe', 4, 2, { bump: .7 }), jeans = wear('#5874A4', 'denim', 3, 2, { bump: 1.1, through: .05 });
  const white = wear('#F4F0E8', 'crepe', 3, 2, { bump: .5, rim: 2 }), dark = paint('#1C1513', null, { roughness: .22 }), lip = paint('#B5605A', null, { roughness: .4 }, .4), thread = paint('#D9A049', null, { roughness: .6 }), pearl = paint('#FFF6E6', null, { roughness: .2 }, .4);
  const striped = picture(256, 64, (c, w, h) => { c.fillStyle = '#FBF9F4'; c.fillRect(0, 0, w, h); c.fillStyle = '#8FA0BC'; for (let x = 4; x < w; x += 16) c.fillRect(x, 0, 3, h); }); striped.wrapS = striped.wrapT = THREE.RepeatWrapping;
  const shirt = wear('#ffffff', 'crepe', 5, 3, { bump: .6, through: .4, side: THREE.DoubleSide, map: striped }), glow = paint('#FFE0A0', null, { emissive: '#FFB84D', emissiveIntensity: 2.6 }), screen = paint('#0D2230', null, { emissive: '#58D6FF', emissiveIntensity: 1.5 });
  /* cloth that hangs: push the surface in and out along its normals */
  const fold = (geo, f) => { const p = geo.attributes.position, n = geo.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = f(x, y, z); p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d); } geo.computeVertexNormals(); return geo; };
  const wob = (x, y, f = 9) => noise(x * f + 40, y * f + 40, 256), fine = lite ? .6 : 1, drape = (r, w = 72, h = 48) => ball(r, Math.round(w * fine), Math.round(h * fine)).rotateY(Math.PI / 2);
  const o = { line: false }, root = group(scene), hips = group(root, 0, .47, 0), chest = group(hips, 0, .02, 0), head = group(chest, 0, .43, 0);
  add(hips, ball(.15, 26, 18), jeans, 0, 0, 0, { ...o, s: [1.05, .62, .8] });
  add(chest, fold(new THREE.CylinderGeometry(.125, .155, .36, 48, 20), (x, y, z) => Math.sin(y * 46 + x * 22 + wob(x, y) * 5) * .0035), tee, 0, .17, 0, { ...o, s: [1, 1, .74] });
  add(chest, fold(new THREE.CylinderGeometry(.155, .212, .43, 64, 18, true, .5, TAU - 1), (x, y, z) => Math.sin(Math.atan2(x, z) * 9 + wob(x + z, y, 6) * 3) * .011 * (.5 - y / .43)), shirt, 0, .135, -.005, { ...o, s: [1, 1, .84] });
  add(chest, fold(drape(.17), (x, y, z) => Math.sin(y * 105 + x * 16 + wob(x, z) * 5) * .0075), veil, 0, .335, .005, { ...o, s: [1.08, .5, .88] }); add(chest, fold(drape(.12, 56, 40), (x, y) => Math.sin(y * 88 - x * 46 + wob(x, y) * 4) * .006), veil, -.035, .25, .065, { ...o, s: [1.05, .95, .62], r: [0, 0, .35] });
  /* folds run round the face, and soften towards the back */
  add(head, fold(drape(.205, 96, 64), (x, y, z) => { const a = Math.acos(clamp(z / .205, -1, 1)); return Math.sin(a * 21 + wob(x, y, 11) * 6) * .0058 * Math.exp(-((a - 1.15) ** 2) * 1.5) + Math.sin(x * 74 + wob(x, y, 7) * 5) * .005 * clamp(-z * 9, 0, 1); }), veil, 0, .17, -.02, { ...o, s: [1, 1.07, 1] }); add(head, fold(drape(.15, 48, 32), (x, y) => Math.sin(x * 74 + wob(x, y, 7) * 5) * .006), veil, 0, .05, -.07, { ...o, s: [1.05, .9, .95] });
  add(head, ball(.165, 44, 30), skin, 0, .165, .042, o); add(head, fold(new THREE.TorusGeometry(.138, .02, 14, 90), (x, y) => Math.sin(Math.atan2(y, x) * 15) * .0016), veil, 0, .168, .132, { ...o, s: [1, 1.07, 1] });
  const blush = paint('#E39A84', null, { roughness: .9 }, .4);
  for (const s of [-1, 1]) { add(head, ball(.0165, 16, 12), dark, s * .054, .165, .2, { ...o, s: [1, 1.35, .5] }); add(head, ball(.005, 8, 6), pearl, s * .054 + .005, .174, .209, o); add(head, ball(.024, 14, 10), blush, s * .085, .118, .182, { ...o, s: [1, .6, .3], r: [0, s * .45, 0] });
    add(head, new THREE.TorusGeometry(.047, .0052, 10, 40), dark, s * .056, .163, .215, { ...o, r: [0, s * .12, 0] }); add(head, box(.006, .006, .1), dark, s * .108, .175, .165, { ...o, r: [0, s * .25, 0] }); add(head, box(.036, .007, .006), dark, s * .056, .228, .194, { ...o, r: [-.25, 0, s * -.1] }); }
  add(head, box(.022, .005, .005), dark, 0, .17, .218, o); add(head, ball(.011, 12, 10), skin, 0, .135, .208, o); add(head, ball(.018, 14, 10), lip, 0, .092, .194, { ...o, s: [1.1, .42, .4] });
  /* lenses are only a fresnel glint, so the eyes stay clear */
  const glass = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n,e;varying vec2 q;void main(){q=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;varying vec2 q;void main(){float f=pow(1.-abs(dot(n,e)),2.);float s=smoothstep(.07,.0,abs(q.x+q.y-.72-dot(n,e)*.25))*.1;gl_FragColor=vec4(vec3(1.,.93,.8)*(f*.5+s),1.);}' });
  for (const s of [-1, 1]) { const l = own(new THREE.Mesh(new THREE.CircleGeometry(.045, 28), glass)); l.position.set(s * .056, .163, .2165); l.rotation.y = s * .12; head.add(l); }
  /* a little crescent pin from Evanthe, bright enough to bloom */
  const moon = new THREE.Shape(); moon.absarc(0, 0, .021, .6, TAU - .6, false); moon.absarc(.011, 0, .0145, TAU - .9, .9, true); add(chest, new THREE.ExtrudeGeometry(moon, { depth: .005, bevelEnabled: false, curveSegments: 14 }), glow, .075, .285, .135, { ...o, r: [0, .35, .5], cast: false });
  const limb = s => { const arm = group(chest, s * .165, .315, 0), fore = group(arm, 0, -.17, 0), leg = group(hips, s * .078, -.03, 0), shin = group(leg, 0, -.2, 0), crease = k => (x, y, z) => Math.sin(y * 95 + Math.atan2(x, z) * 2 + wob(x + s, y, 12) * 4) * k;
    add(arm, ball(.062, 20, 14), shirt, 0, 0, 0, o); add(arm, fold(new THREE.CylinderGeometry(.056, .07, .18, 30, 16), crease(.003)), shirt, 0, -.085, 0, o); add(fore, cyl(.073, .067, .05, 28), shirt, 0, .0, 0, o); add(fore, cyl(.036, .031, .15, 20), skin, 0, -.085, 0, o); add(fore, ball(.04, 20, 14), skin, 0, -.175, .004, { ...o, s: [.85, 1.1, 1] }); add(fore, ball(.016, 12, 10), skin, -s * .028, -.16, .022, { ...o, s: [.9, 1.5, .9] });
    if (s > 0) { add(fore, cyl(.036, .036, .03, 20), dark, 0, -.13, 0, o); add(fore, box(.006, .026, .028), dark, .037, -.13, 0, o); add(fore, box(.003, .02, .022), screen, .041, -.13, 0, { ...o, cast: false }); }
    add(leg, fold(new THREE.CylinderGeometry(.082, .08, .22, 32, 16), crease(.0026)), jeans, 0, -.1, 0, o); add(shin, fold(new THREE.CylinderGeometry(.08, .102, .2, 32, 18), (x, y, z) => crease(.004)(x, y, z) * (1 - y * 4)), jeans, 0, -.09, 0, o); add(shin, ball(.07, 24, 16), white, 0, -.2, .035, { ...o, s: [.95, .62, 1.55] }); add(shin, box(.12, .025, .2), white, 0, -.2275, .035, o); return { arm, fore, leg, shin }; };
  const a = limb(-1), b = limb(1);
  /* seams, buttons and laces: one small bead, drawn many times */
  const bead = new THREE.CapsuleGeometry(.0016, .007, 3, 6), dot = cyl(.0068, .0068, .004, 14), d = new THREE.Object3D(), many = (to, geo, mat, list) => { const m = own(new THREE.InstancedMesh(geo, mat, list.length)); list.forEach(([x, y, z, rx = 0, ry = 0, rz = 0], i) => { d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.castShadow = false; m.receiveShadow = true; to.add(m); };
  const around = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU));
  for (const l of [a, b]) { many(l.shin, bead, thread, [...around(40, t => [Math.sin(t) * .1035, -.172, Math.cos(t) * .1035, 0, t, Math.PI / 2])]); many(l.shin, bead, pearl, [-1, 0, 1].map(i => [0, -.163 + i * -.006, .075 + i * .02, 0, 0, Math.PI / 2])); many(l.fore, bead, thread, around(24, t => [Math.sin(t) * .0725, -.018, Math.cos(t) * .0725, 0, t, Math.PI / 2])); }
  many(chest, dot, pearl, [0, 1, 2, 3].map(i => [.092 + i * .0045, .27 - i * .085, .137 + i * .0085, Math.PI / 2 - .12, 0, -.55]));
  return { root, hips, chest, head, a, b, parts: [hips, chest, head, ...Object.values(a), ...Object.values(b)] };
}

/* ---------- walking, looking and opening ---------- */
export function createMe(THREE, kit, scene, things, { onOpen, onNear }) {
  const me = body(THREE, kit, scene), { root } = me, V = (...a) => new THREE.Vector3(...a); root.scale.setScalar(.001); root.visible = false;
  const mark = new THREE.Mesh(new THREE.RingGeometry(.13, .17, 40), new THREE.MeshBasicMaterial({ color: '#FFF3DC', transparent: true, opacity: 0, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.y = .035; scene.add(mark);
  /* soft contact shade under the shoes, and dust that each step kicks up */
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(.62, .62), new THREE.MeshBasicMaterial({ map: kit.picture(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(38,18,8,.75)'); g.addColorStop(.45, 'rgba(38,18,8,.35)'); g.addColorStop(1, 'rgba(38,18,8,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }), transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = .031; scene.add(shade);
  const PUFF = 24, puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.03, 1), new THREE.MeshLambertMaterial({ color: '#F3DDBB', transparent: true, opacity: .4, depthWrite: false }), PUFF), fly = Array.from({ length: PUFF }, () => ({ t: 1 })), bit = new THREE.Object3D(); puffs.frustumCulled = false; scene.add(puffs); let puff = 0, foot = 0;
  let x = -1.5, z = 2.3, face = .25, pace = 0, phase = 0, here = 0, time = 0, follow = false, blend = 0, yaw = 0, side = 0, near = null, path = null, left = 0, goal = null, act = null, greet = 0, reach = 0, settled = 0, tilt = 0, swift = 0;
  const stick = { x: 0, y: 0 }, keys = new Set(), at = V(), to = V(), mid = V(), shot = V(), from = V();
  const halt = () => { path = null; goal = null; };
  const send = (point, id = null) => { path = route([x, z], point); let l = 0, a = [x, z]; for (const b of path) { l += Math.hypot(b[0] - a[0], b[1] - a[1]); a = b; } left = l / 3.2 + .8; goal = id; follow = true; };
  const reached = id => { halt(); act = { id, k: 0, out: false }; pace = 0; };

  const api = {
    parts: me.parts, root, mark, get blend() { return blend; }, get near() { return near; }, get spot() { return [x, z]; }, get acting() { return !!act; },
    ready: () => here > .9 && !act, stick, keys,
    /* all the way round, up to the beams and down to the floor; swift keeps the camera on the hand */
    look: (d, t = 0) => { yaw = turnTo(0, yaw + d); tilt = clamp(tilt + t, -.75, .6); swift = 1; follow = true; },
    overview: on => { follow = !on; yaw = tilt = 0; if (on) halt(); }, get wide() { return !follow; },
    walkTo: (px, pz) => { if (!api.ready()) return; send([px, pz]); mark.position.x = path.at(-1)[0]; mark.position.z = path.at(-1)[1]; mark.material.opacity = 1; },
    /* a second press on the same thing skips the walk */
    visit: id => { if (act || here < .9) return; if (goal === id) return reached(id); send(SPOT[id], id); },
    /* coming back from a page: the camera pulls out again and I wave */
    back: () => { if (act?.sent) { act.out = true; act.k = 1; greet = 1.7; } },
    pause: () => { keys.clear(); stick.x = stick.y = 0; },

    update(dt, built, aspect) {
      time += dt; const was = here; here = clamp(here + (built ? dt * 1.9 : -dt * 4), 0, 1); root.visible = here > 0; if (!built) { halt(); act = null; follow = false; settled = 0; }
      else if (was < 1 && here === 1) greet = 1.9; if (built && here === 1 && settled < 1.5) { settled += dt; if (settled >= 1.5) follow = true; }

      /* steering: keys and stick are relative to the camera */
      let sx = stick.x + (keys.has('r') - keys.has('l')), sz = stick.y + (keys.has('d') - keys.has('u')), want = 0; const size = Math.hypot(sx, sz), turned = yaw + side;
      if (size > .12 && here === 1 && !act) { halt(); follow = true; const k = Math.min(1, size) / size, c = Math.cos(turned), s = Math.sin(turned), dx = (sx * c + sz * s) * k, dz = (sz * c - sx * s) * k; want = 2.5 * Math.min(1, size); pace += (want - pace) * (1 - Math.exp(-dt * 10)); const q = slide(x + dx * pace * dt, z + dz * pace * dt); if (free(...q, R - .03)) [x, z] = q; else pace *= .5; face += turnTo(face, Math.atan2(dx, dz)) * (1 - Math.exp(-dt * 12)); }
      else if (path && !act) { want = 3.2; pace += (want - pace) * (1 - Math.exp(-dt * 9)); left -= dt; let go = pace * dt; while (go > 0 && path.length) { const [a, b] = path[0], d = Math.hypot(a - x, b - z); if (d > .01) face += turnTo(face, Math.atan2(a - x, b - z)) * (1 - Math.exp(-dt * 11)); if (d <= go) { x = a; z = b; go -= d; path.shift(); } else { x += (a - x) / d * go; z += (b - z) / d * go; go = 0; } }
        if (left < 0 && path.length) { [x, z] = path.at(-1); path = []; } if (!path.length) goal ? reached(goal) : halt(); }
      else pace += -pace * (1 - Math.exp(-dt * 12));
      mark.material.opacity = Math.max(0, mark.material.opacity - dt * (path && !goal ? .25 : 3)); mark.scale.setScalar(1 + Math.sin(time * 7) * .1);

      /* what is in reach */
      let best = null, d0 = .62; if (here === 1 && !act) for (const id in SPOT) { const d = Math.hypot(SPOT[id][0] - x, SPOT[id][1] - z); if (d < d0) { d0 = d; best = id; } }
      if (goal) best = null; if (!act && best !== near) onNear(near = best);

      /* opening: turn, reach out, and the camera leans past my shoulder into the thing */
      if (act) { const u = things[act.id].userData; mid.copy(u.mid); if (act.id === 'shelf') mid.y = 1.3; face += turnTo(face, act.out ? yaw + side : Math.atan2(mid.x - x, mid.z - z)) * (1 - Math.exp(-dt * (act.out ? 5 : 12))); act.k = clamp(act.k + dt * (act.out ? -1.15 : act.sent ? 0 : 1.25), 0, 1);
        if (!act.out && !act.sent && act.k >= (act.id === 'lamp' ? .5 : .93)) { act.sent = true; onOpen(act.id); if (act.id === 'lamp') act.out = true; } if (act.out && act.k === 0) act = null; }
      reach += ((act && !act.out ? 1 : 0) - reach) * (1 - Math.exp(-dt * 9)); greet = Math.max(0, greet - dt);

      /* pose */
      phase += pace * dt * 5.4; const m = clamp(pace / 2, 0, 1.1), s = Math.sin(phase), c = Math.cos(phase), up = clamp(greet * 4, 0, 1) * (1 - Math.min(1, m)), idle = Math.sin(time * 1.9) * (1 - Math.min(1, m));
      const pop = here < 1 ? 1 + Math.sin(here * Math.PI) * .18 : 1; root.scale.set(Math.max(.001, here) / Math.sqrt(pop), Math.max(.001, here) * pop, Math.max(.001, here) / Math.sqrt(pop)); root.position.set(x, .025 + (1 - ease(here)) * 1.1, z); root.rotation.y = face;
      me.hips.position.y = .47 + Math.abs(c) * .03 * m - .012 * m + idle * .003; me.hips.rotation.set(m * .07, s * .1 * m, 0); me.chest.rotation.set(reach * .1, -s * .16 * m, idle * .008); me.head.rotation.set(-m * .05 + reach * .1 - up * .06, s * .06 * m + Math.sin(time * .6) * .16 * (1 - m) * (1 - reach), up * Math.sin(time * 5) * .06);
      for (const [l, k] of [[me.a, 1], [me.b, -1]]) { const w = s * k; l.leg.rotation.x = -w * .72 * m; l.shin.rotation.x = Math.max(0, c * k) * 1.05 * m + .04; l.arm.rotation.set(w * .7 * m, 0, k * -(.13 + idle * .015)); l.fore.rotation.set(-.2 - .55 * m, 0, 0); }
      const r = me.a; r.arm.rotation.x += (-1.25 - r.arm.rotation.x) * reach; r.fore.rotation.x += (-.35 - r.fore.rotation.x) * reach; r.arm.rotation.z += (-2.55 - r.arm.rotation.z) * up; r.fore.rotation.z = (Math.sin(time * 11) * .42 - .1) * up;

      shade.visible = here > 0; shade.position.x = x; shade.position.z = z; shade.material.opacity = ease(here) * (1 - Math.abs(c) * .25 * m);
      const stepNo = Math.floor(phase / Math.PI); if (stepNo !== foot) { foot = stepNo; if (m > .35) for (let i = 0; i < 3; i++) { const q = fly[puff++ % PUFF], sideways = (foot % 2 ? .08 : -.08); q.t = 0; q.x = x - Math.sin(face) * .08 + Math.cos(face) * sideways; q.z = z - Math.cos(face) * .08 - Math.sin(face) * sideways; q.a = face + Math.PI + (i - 1) * .9; q.s = .6 + i * .25; } }
      fly.forEach((q, i) => { q.t = Math.min(1, q.t + dt * 1.9); const g = q.t < 1 ? Math.sin(Math.sqrt(q.t) * Math.PI) * q.s : 0; bit.position.set((q.x || 0) + Math.sin(q.a || 0) * q.t * .2, .05 + q.t * .09, (q.z || 0) + Math.cos(q.a || 0) * q.t * .2); bit.scale.setScalar(g); bit.updateMatrix(); puffs.setMatrixAt(i, bit.matrix); }); puffs.instanceMatrix.needsUpdate = true;

      /* camera: always from the open side of the room, leaning away from the city and towards the side walls */
      const tall = aspect < .8, far = tall ? 4.5 : 3.25, lean = (z < .1 && z > -2.6 ? .8 * Math.exp(-x * x / .9) : 0) - .62 * clamp((x - 5) / .9, 0, 1) * clamp((.6 - z) / 1.2, 0, 1) + .62 * clamp((-4.4 - x) / 1.1, 0, 1) * clamp((z + 2.2) / 1, 0, 1) * clamp((2.3 - z) / .7, 0, 1) + .5 * (clamp((x - 4.6) / 1.2, 0, 1) - clamp((-4.4 - x) / 1.2, 0, 1)) * clamp((z - 1.5) / .9, 0, 1); side += (lean * Math.max(0, Math.cos(yaw)) - side) * (1 - Math.exp(-dt * 2.2)); const q = yaw + side;
      /* tilting swings the camera over or under; once it is near the floor, only the gaze goes up */
      const eye = tall ? .72 : .92, rise = (tall ? 2.25 : 1.95) - eye, arm = Math.hypot(far + .5, rise), low = Math.asin((.4 - eye) / arm), raw = Math.atan2(rise, far + .5) + tilt, dip = Math.max(low, raw), back = tilt ? arm * Math.cos(dip) - .5 : far;
      const bx = clamp(x + Math.sin(q) * back, -6.72, 6.72), gate = z < -3.4 || (Math.abs(x) < 1.2 && Math.abs(bx) < 1.2); from.set(bx, tilt ? eye + arm * Math.sin(dip) : eye + rise, Math.max(z + Math.cos(q) * back, gate ? -4.8 : -3.3)); const edge = 6.7 - 1.7 * clamp((z - 1.1) / .9, 0, 1); shot.set(clamp(x - Math.sin(q) * .5, -edge, edge), from.y - Math.tan(dip) * ((tilt || Math.cos(yaw) < .4 ? Math.hypot(from.x - x, from.z - z) : back) + .5) + Math.tan(dip - raw) * arm, z - Math.cos(q) * .5); swift = Math.max(0, swift - dt * 2); const k = 1 - Math.exp(-dt * (5 + swift * 15)); if (blend < .01) { at.copy(from); to.copy(shot); } else { at.lerp(from, k); to.lerp(shot, k); }
      blend += ((follow && here > .9 ? 1 : 0) - blend) * (1 - Math.exp(-dt * 2.6)); if (blend > .999) blend = 1; if (blend < .001) blend = 0;
      /* with a wall right behind, look through my own eyes instead of the back of my head */
      if (blend > .9 && !act && Math.hypot(at.x - x, at.z - z) < .8) root.visible = false;
      return { at, to };
    },
    /* the lean-in is laid over whatever the camera was doing */
    lens(pos, aim, aspect) { if (!act) return; const u = things[act.id].userData, e = ease(act.k) * (act.id === 'lamp' ? .35 : 1), dx = x - mid.x, dz = z - mid.z, d = Math.hypot(dx, dz) || 1, wide = Math.min(.75, Math.max(u.box.max.x - u.box.min.x, u.box.max.y - u.box.min.y) / 2), off = (wide * 1.35 + .5) * (aspect < .8 ? 1.5 : 1), lift = Math.sin(e * Math.PI) * .45;
      shot.set(mid.x + dx / d * off, mid.y + .22, mid.z + dz / d * off); pos.lerp(shot, e); pos.x += dz / d * lift; pos.z -= dx / d * lift * .4; pos.x = clamp(pos.x, -6.85, 6.85); aim.lerp(mid, e); }
  };
  return api;
}
