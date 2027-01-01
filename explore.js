/* Moving around: which page is open, the bookshelf, the city walk and the small sample tools. */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pages = $$('.view'), page = id => pages.find(p => p.id === id);

/* ---------- the books, in shelf order ---------- */
const pixels = (rows, pal) => `<svg viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${rows.map((r, y) => [...r].map((c, x) => pal[c] ? `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${pal[c]}"/>` : '').join('')).join('')}</svg>`;
const art = p => `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const BOOKS = [
  { id: 'evanthe', cat: 'Minecraft', name: 'Evanthe mod', sub: 'Skills, wishes and a scythe', c: '#3A2A5C', i: '#F1D9FF', k: '#2A1F44', w: '#C9A5F0',
    art: pixels(['..ccccc......', '.chhhhhccc...', '..ccccchhhc..', '.......bhhhc.', '......bbbhhc.', '.....bbb.chhc', '....bbb..chhc', '...bbb...chhc', '..bbb....chhc', '.bbb......chc', 'bbb.......chc', 'bb.........c.'], { c: '#8E6BD1', h: '#E9D4FF', b: '#B98A5E' }) },
  { id: 'city', cat: 'Minecraft', name: 'City of Evanthe', sub: 'A town in the clouds', c: '#4A2A66', i: '#fff', k: '#4B2A5F', w: '#F3B9DC', photo: 1, open: 'Walk in',
    text: 'A floating town I designed for the server: a guild hall, shops you can enter, a river, a stage and eight wild biomes beyond the gate. Go in and wander.', facts: [['Places', '24 to visit'], ['Residents', '20 townspeople on their own routes']] },
  { id: 'evanthe-site', cat: 'Minecraft', name: 'Evanthe website', sub: 'The front door', c: '#F3C6DA', i: '#4B1E38', k: '#5A2843', w: '#F3C6DA',
    art: pixels(['..rr...rr..', '.rwrr.rrrr.', 'rwrrrrrrrrr', 'rrrrrrrrrrr', '.rrrrrrrrr.', '..rrrrrrr..', '...rrrrr...', '....rrr....', '.....r.....'], { r: '#B83E77', w: '#fff' }) },
  { id: 'evanthe-panel', cat: 'Minecraft', name: 'Evanthe Panel', sub: 'A voice for the server', c: '#39407A', i: '#E3E6FF', k: '#22274B', w: '#A9B2F5',
    art: pixels(['.....y.....', '.....y.....', '.wwwwwwwww.', '.wbbbbbbbw.', 'wwbybbbybww', 'wwbbbbbbbww', '.wbbyyybbw.', '.wbbbbbbbw.', '.wwwwwwwww.', '...ww.ww...'], { y: '#FFD98A', w: '#C5CCFF', b: '#1C2145' }) },
  { id: 'models', cat: '3D', name: '3D and motion', sub: 'Turn it around, make it move', c: '#5B3FA0', i: '#F4E9FF', k: '#33265A', w: '#C9A5F0',
    facts: [['Blockbench', 'Pets, weapons and 119 emotes, live in 3D'], ['Blender', 'Two characters and four film shots']], open: 'Open the stage',
    art: art('<path d="M50 14 82 32v36L50 86 18 68V32zM18 32l32 18 32-18M50 50v36"/><path d="M8 50c0 26 84 26 84 0M86 44l6 6-9 4" stroke="#FFD98A"/>') },
  { id: 'coffee-kos', cat: 'Products', name: 'Coffee Kos', sub: 'Rent, without the chasing', c: '#6B3F26', i: '#F7E3CB', k: '#3A2417', w: '#D9A877',
    art: art('<path d="M22 46h46v20a18 18 0 0 1-18 18H40a18 18 0 0 1-18-18zM68 50h6a9 9 0 0 1 0 18h-7M14 90h62"/><path d="M35 36c-5-7 5-9 0-17M47 36c-5-7 5-9 0-17M59 36c-5-7 5-9 0-17" stroke="#D99A2B"/>') },
  { id: 'kkb-hub', cat: 'Products', name: 'KKB-HUB', sub: 'One hub for a medical team', c: '#EDE6F2', i: '#2A2440', k: '#2A2440', w: '#EE8B8E',
    art: art('<circle cx="50" cy="50" r="36"/><path d="M42 26h16v16h16v16H58v16H42V58H26V42h16z" fill="#E5484D" stroke="none"/><path d="M50 6v8M50 86v8M6 50h8M86 50h8"/>') },
  { id: 'gold-signal', cat: 'Products', name: 'Gold Signal', sub: 'Wait, or act?', c: '#2B2414', i: '#F2CF7E', k: '#30280F', w: '#D9AE4C',
    art: art('<path d="M10 86h80M22 72V50M22 78v-6M40 66V36M58 58V28M76 44V12"/><path d="M17 54h10v14H17zM35 42h10v18H35zM53 34h10v16H53zM71 18h10v18H71z" fill="currentColor"/><path d="m12 40 22-14 18-8 32-12" stroke="#E0714E"/>') },
  { id: 'lof-filkom', cat: 'Campus', name: 'LOF-FILKOM', sub: 'Lost, found, proven', c: '#F6E2C6', i: '#2F3F8F', k: '#43312A', w: '#F3B49C',
    art: art('<circle cx="34" cy="34" r="18"/><circle cx="34" cy="34" r="6" fill="#F26B5B" stroke="none"/><path d="m47 47 36 36M70 70l9-9M78 78l7-7"/><path d="M66 22h20M66 32h12" stroke="#F26B5B"/>') },
  { id: 'parkirku', cat: 'Campus', name: 'ParkirKu', sub: 'Straight to a free spot', c: '#3E6B4C', i: '#EAF4DF', k: '#223A2A', w: '#B4D39B',
    art: art('<path d="M16 14v72M50 14v72M84 14v72M16 50h68"/><path d="M27 22h12v20H27zM61 58h12v20H61z" fill="currentColor"/><path d="M58 40V22h8a6 6 0 0 1 0 12h-8" stroke="#F2C35B" stroke-width="4"/>') },
  { id: 'ruang-uas', cat: 'Campus', name: 'Ruang UAS', sub: 'A quiet room for finals', c: '#D99A2B', i: '#3A1F10', k: '#4A3212', w: '#F0C674',
    art: art('<path d="M50 28C40 18 24 18 12 22v56c12-4 28-4 38 6 10-10 26-10 38-6V22c-12-4-28-4-38 6zM50 28v56"/><path d="M22 36c7-1 13 0 18 3M22 50c7-1 13 0 18 3M60 39c5-3 11-4 18-3M60 53c5-3 11-4 18-3" stroke="#8A2E17"/>') },
  { id: 'ketiban-proyek', cat: 'Campus', name: 'Ketiban Proyek', sub: 'Who does what, by when', c: '#2F6F69', i: '#EAF6F2', k: '#173A38', w: '#9FD0C6',
    art: art('<path d="M20 18h60v68H20zM38 12h24v12H38z"/><path d="m30 40 5 5 9-10M30 58l5 5 9-10"/><path d="M54 42h17M54 60h17M32 75h39"/>') }
];
const WORD = { Minecraft: 'Blocks', '3D': '3D', Products: 'Products', Campus: 'Campus' };

/* ---------- pages ---------- */
const order = ['room', 'shelf', ...BOOKS.map(b => b.id), 'visual', 'about', 'contact'];
const old = { '': 'room', top: 'room', work: 'shelf', process: 'about', remote: 'about', tools: 'about' };
const where = () => { const [a, b] = decodeURIComponent(location.hash.slice(1)).split('/'), id = old[a] || a; return { id: page(id) ? id : 'room', sub: b }; };
let now = null; const showing = {};
const arrowL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg>', arrowR = arrowL.replace('m14 6-6 6 6 6', 'm10 6 6 6-6 6');
const neighbour = (id, d) => BOOKS[(BOOKS.findIndex(b => b.id === id) + d + BOOKS.length) % BOOKS.length];
function swap(id, sub) {
  pages.forEach(p => p.classList.toggle('on', p.id === id));
  const v = page(id); document.title = (id === 'room' ? '' : v.dataset.title + ' | ') + 'Falisha Quinara | UI/UX Portfolio';
  scrollTo({ top: 0, behavior: 'instant' });
  $$('.nav-links a').forEach(a => { const on = a.hash === '#' + id || (a.hash === '#shelf' && v.classList.contains('project')); a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const dock = $('#dock'), proj = v.classList.contains('project'); dock.classList.toggle('on', proj);
  if (proj) { const a = neighbour(id, -1), b = neighbour(id, 1); dock.innerHTML = `<a href="#${a.id}" aria-label="Previous: ${a.name}">${arrowL}<span>${a.name}</span></a><a href="#shelf">Shelf</a><a href="#${b.id}" aria-label="Next: ${b.name}"><span>${b.name}</span>${arrowR}</a>`; }
  document.body.classList.toggle('bare', ['room', 'shelf', 'city'].includes(id)); $('footer').hidden = document.body.classList.contains('bare');
  dispatchEvent(new Event('resize')); showing[id]?.(sub);
}
let from = null;
function go() {
  const { id, sub } = where(); closeMenu();
  if (id === now) { showing[id]?.(sub); return; }
  const was = now; now = id;
  const done = () => { swap(id, sub); if (was) { const h = $('h1,h2,h3', page(id)); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } };
  if (!was || still || !document.startViewTransition) return done();
  const a = order.indexOf(was), b = order.indexOf(id), last = BOOKS.length;
  const wrap = a === 1 + last && b === 2 ? 1 : a === 2 && b === 1 + last ? -1 : b - a;
  root.dataset.turn = was === 'room' ? 'in' : id === 'room' ? 'out' : wrap > 0 ? 'next' : 'prev';
  if (from) { root.style.setProperty('--ox', from[0] + 'px'); root.style.setProperty('--oy', from[1] + 'px'); }
  document.startViewTransition(done).finished.finally(() => delete root.dataset.turn);
}
addEventListener('click', e => { if (e.detail) from = [e.clientX, e.clientY]; }, true);
const menu = $('#menu'), links = $('#links'), closeMenu = () => { links.classList.remove('open'); menu.setAttribute('aria-expanded', false); };
menu.onclick = () => menu.setAttribute('aria-expanded', links.classList.toggle('open'));
addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeMenu(); shut(); }
  if (e.target.closest('input,textarea,[role=tablist]') || e.altKey || e.ctrlKey || e.metaKey || !/^Arrow(Left|Right)$/.test(e.key)) return;
  const d = e.key === 'ArrowRight' ? 1 : -1;
  if (now === 'shelf') turn(at + d); else if (page(now).classList.contains('project')) location.hash = neighbour(now, d).id;
});

/* ---------- bookshelf ---------- */
const shelf = $('#shelf'), wall = $('#books'), notes = $('#notes'); let at = 0;
const books = BOOKS.map((b, n) => { const el = document.createElement('button'); el.className = 'book'; el.style.cssText = `--bc:${b.c};--bi:${b.i}`; el.setAttribute('aria-label', `${b.name}: ${b.sub}`);
  el.innerHTML = `<span class="b-back"></span><span class="b-spine"></span><span class="b-edge"></span><span class="b-page b"></span><span class="b-page a"></span><span class="b-front${b.photo ? ' photo' : ''}"><small>${b.cat}</small><strong>${b.name}</strong><em>${b.sub}</em>${b.art || ''}</span>`;
  el.onclick = () => { if (moved) return; if (n !== at) turn(n); else shelf.classList.contains('open') ? shut() : open(); }; wall.append(el); return el; });
$('#cats').innerHTML = Object.keys(WORD).map(c => `<button data-c="${c}">${c}</button>`).join('');
$$('#cats button').forEach(b => b.onclick = () => turn(BOOKS.findIndex(x => x.cat === b.dataset.c)));
let word = '';
function place() {
  const wide = innerWidth > 980, w = books[0].offsetWidth || 300, isOpen = shelf.classList.contains('open');
  books.forEach((el, n) => { let d = n - at; const L = books.length; if (d > L / 2) d -= L; if (d < -L / 2) d += L; const far = Math.abs(d);
    el.classList.toggle('mid', !d); el.tabIndex = far ? -1 : 0; el.setAttribute('aria-hidden', !!far);
    el.style.transform = isOpen ? (d ? `translate3d(${d * w * 2.4}px,0,-500px)` : wide ? `translate3d(${-w * .98}px,-6%,60px) rotateY(24deg)` : `translate3d(0,-46%,-420px) rotateY(20deg)`)
      : `translate3d(${Math.sign(d) * (far ? w * .32 + far * w * .72 : 0)}px,${far * 1.5}%,${-far * 150 + (d ? 0 : 60)}px) rotateY(${d ? -Math.sign(d) * 28 : -6}deg)`;
    el.style.opacity = far > (wide ? 3 : 1) || (isOpen && d) ? 0 : 1; el.style.pointerEvents = el.style.opacity === '0' ? 'none' : ''; el.style.zIndex = 9 - far; });
}
function turn(n) { shelf.classList.remove('open'); at = (n + BOOKS.length) % BOOKS.length; const b = BOOKS[at]; shelf.style.setProperty('--k', b.k); shelf.style.setProperty('--w', b.w);
  if (word !== b.cat) { word = b.cat; const el = $('#word'); el.className = 'word' + (b.cat === 'Minecraft' ? ' px' : ''); el.innerHTML = [...WORD[b.cat]].map((c, i) => `<span style="--i:${i}">${c}</span>`).join(''); }
  $$('#cats button').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === b.cat)); $('#count').textContent = `${b.name}, book ${at + 1} of ${BOOKS.length}. Click it to open.`; place(); }
function open() { const b = BOOKS[at], p = page(b.id);
  const facts = b.facts || $$('.facts div', p).slice(0, 3).map(d => [$('dt', d).textContent, $('dd', d).textContent]);
  notes.innerHTML = `<h3>${b.name}</h3><p>${b.text || $('.lede', p).textContent}</p><ul>${facts.map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join('')}</ul><div class="row"><a class="btn fill" href="#${b.id}">${b.open || 'Open the project'}</a><button class="btn line">Put it back</button></div>`;
  $('button', notes).onclick = () => { shut(); books[at].focus({ preventScroll: true }); }; shelf.classList.add('open'); $('#count').textContent = ''; place(); setTimeout(() => $('a', notes)?.focus({ preventScroll: true }), 250); }
function shut() { if (shelf.classList.contains('open')) turn(at); }
$('#bprev').onclick = () => turn(at - 1); $('#bnext').onclick = () => turn(at + 1);
let sx = null, moved = false, rest = 0;
wall.addEventListener('pointerdown', e => { sx = e.clientX; moved = false; });
addEventListener('pointerup', e => { if (sx === null) return; const d = e.clientX - sx; sx = null; if (now === 'shelf' && Math.abs(d) > 45 && !shelf.classList.contains('open')) { moved = true; turn(at + (d < 0 ? 1 : -1)); setTimeout(() => moved = false, 60); } });
shelf.addEventListener('wheel', e => { if (shelf.classList.contains('open')) return; e.preventDefault(); const t = performance.now(), d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (t < rest || Math.abs(d) < 12) return; rest = t + 420; turn(at + Math.sign(d)); }, { passive: false });
addEventListener('resize', () => now === 'shelf' && place());
showing.models = () => import('./models.js').catch(e => { console.warn('3D stage unavailable', e); $('.stagebox').classList.add('off'); });
showing.shelf = () => { const i = BOOKS.findIndex(b => b.id === last); if (i >= 0) at = i; word = ''; turn(at); };
let last = null; const remember = () => { const id = where().id; if (BOOKS.some(b => b.id === id)) last = id; };

/* ---------- the city: every place leads to another. [target, sign, x%, y%] ---------- */
const CITY = {
  sky: ['City of Evanthe', 'A town that floats above the clouds. Pick a sign to land somewhere.', [['guild', 'Guild', 60, 21], ['street', 'Shop street', 43, 49], ['river', 'Moon river', 51, 34], ['stage', 'Stage', 74, 40]]],
  guild: ['The guild', 'Where every adventure starts: quests, ranks and a starter pack for new players.', [['guild-hall', 'Go inside', 47, 63], ['boss', 'Boss gate', 87, 50], ['river', 'Down to the river', 24, 88]]],
  'guild-hall': ['Guild hall', 'The quest board, the hall of heroes and the rank desk, with room to sit between fights.', [['biome-puncak', 'Wild Gate', 50, 42], ['guild', 'Back outside', 50, 86]]],
  boss: ['Weekly boss', 'Team up, step through, and face the Ender Dragon. It resets every week.', [['guild', 'Back to the guild', 14, 40], ['biome-jamur', 'Into the wild', 55, 45]]],
  river: ['Moon river', 'Lanterns, boats and a moon that lights the whole town.', [['guild', 'Guild', 27, 24], ['stage', 'Stage', 78, 40], ['market', 'Market street', 9, 62]]],
  street: ['Shop street', 'Wisteria over the road, bakery on the left.', [['bakery', 'Bakery', 12, 66], ['cafe-street', 'Walk on', 52, 50]]],
  'cafe-street': ['Cafe corner', 'Flower carts and striped awnings.', [['cafe', 'Evanthe Cafe', 47, 56], ['homes', 'Walk on', 87, 60], ['street', 'Back', 8, 88]]],
  cafe: ['Evanthe Cafe', 'Every machine works: brew coffee, churn gelato, fill the display case.', [['cafe-street', 'Back outside', 8, 58], ['bakery', 'Bakery next door', 88, 48]]],
  bakery: ['Bakery', 'Bread at the back, a strawberry cake in the middle.', [['street', 'Back outside', 5, 50], ['cafe', 'Cafe next door', 90, 62]]],
  homes: ['Lantern lane', 'Garden boxes, birdhouses and a quiet door to the library.', [['library', 'Library', 7, 62], ['market', 'Market street', 62, 47], ['cafe-street', 'Back', 40, 92]]],
  library: ['Library', 'Guides for new players, and a chair to read them in.', [['homes', 'Back outside', 92, 60]]],
  market: ['Market street', 'Follow the blossom.', [['cats', 'Cat house', 24, 60], ['florist', 'Florist', 80, 62], ['river', 'Moon river', 52, 38]]],
  cats: ['Cat house', 'Come in, sit down, get chosen by a cat.', [['market', 'Back outside', 7, 40]]],
  florist: ['Florist', 'Tulips by the window, wreaths on the wall.', [['market', 'Back outside', 9, 42]]],
  stage: ['The stage', 'Events happen here, under the moon.', [['moon-shop', 'Moon shop', 20, 48], ['river', 'Moon river', 60, 75], ['sky', 'Fly up', 50, 9]]],
  'moon-shop': ['Moon shop', 'Where wishes are made. The crystal ball knows your odds.', [['stage', 'Back outside', 91, 62]]],
  'biome-puncak': ['Arch Peaks', 'Tall mountains and a stone gate. Rowan the climber lives here.', [['biome-jamur', 'Keep walking', 80, 50]]],
  'biome-jamur': ['Mushroom Forest', 'Giant glowing caps and pastel frogs. Home of Mimi.', [['biome-salju', 'Keep walking', 82, 58]]],
  'biome-salju': ['Crystal Snow', 'Blue trees and ice wolves, and a warm light at Neve\'s house.', [['biome-lavender', 'Keep walking', 80, 45]]],
  'biome-lavender': ['Lavender Fields', 'Purple cows, purple chickens and Lila.', [['biome-pantai', 'Keep walking', 84, 60]]],
  'biome-pantai': ['Tropical Beach', 'Pick a coconut, then visit Koko\'s stall.', [['biome-rawa', 'Keep walking', 80, 40]]],
  'biome-rawa': ['Amber Swamp', 'Orange frogs under orange trees. Ember lives nearby.', [['biome-danau', 'Keep walking', 80, 55]]],
  'biome-danau': ['Rainbow Lake', 'Chickens in every colour, looked after by Old Finn.', [['biome-onsen', 'Keep walking', 78, 40]]],
  'biome-onsen': ['Hot Springs', 'Steam between the trees. Yuna will save you a spot.', [['sky', 'Fly back to the city', 50, 30]]]
};
const scene = $('#scene'), card = $('#place'), seen = new Set(); let spotNow = null;
showing.city = sub => { const id = CITY[sub] ? sub : 'sky'; if (id === spotNow) return; const [name, text, ways] = CITY[id], first = !spotNow; spotNow = id; seen.add(id);
  const prev = $('img:not(.gone)', scene), img = new Image(); img.alt = ''; img.draggable = false; img.src = `img/evanthe/${id}.webp`; if (!first) img.className = 'soon';
  $$('.spot', scene).forEach(s => s.remove());
  img.decode().catch(() => {}).then(() => { if (spotNow !== id) return; scene.prepend(img); void img.offsetWidth; img.classList.remove('soon'); if (prev) { prev.classList.add('gone'); setTimeout(() => prev.remove(), 1100); }
    ways.forEach(([to, label, x, y]) => { const s = document.createElement('a'); s.className = 'spot'; s.href = '#city/' + to; s.textContent = label; s.style.left = x + '%'; s.style.top = y + '%'; s.onclick = () => { const i = $('img:not(.gone)', scene); if (i) i.style.transformOrigin = `${x}% ${y}%`; }; scene.append(s); });
    ways.forEach(([to]) => { new Image().src = `img/evanthe/${to}.webp`; });
    const pan = $('#pan'); pan.scrollTo({ left: (scene.offsetWidth - pan.clientWidth) / 2, behavior: 'instant' }); });
  card.innerHTML = `<h2>${name}</h2><p>${text}</p><div class="go">${ways.map(([to, label]) => `<a href="#city/${to}">${label}</a>`).join('')}${id === 'sky' ? '<a class="quiet" href="#evanthe">About the mod</a>' : '<a class="quiet" href="#city/sky">City map</a>'}</div><div class="seen">${seen.size} of ${Object.keys(CITY).length} places visited${seen.size === Object.keys(CITY).length ? '. You have seen it all!' : ''}</div>`;
  if (!first) { const h = $('h2', card); h.tabIndex = -1; h.focus({ preventScroll: true }); } };
{ const pan = $('#pan'); let x0 = null, l0 = 0; pan.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.target.closest('a')) { x0 = e.clientX; l0 = pan.scrollLeft; } }); addEventListener('pointermove', e => { if (x0 !== null) pan.scrollLeft = l0 + x0 - e.clientX; }); addEventListener('pointerup', () => x0 = null); }

/* ---------- live sites inside a page: loaded only when asked ---------- */
$$('.demo-live').forEach(box => { const { src, url, name, pages: list } = box.dataset;
  box.innerHTML = `<div class="bbar"><i></i><i></i><i></i><span class="url">${url}</span></div><div class="live-in"><div class="live-go"><b>${name}</b><button class="btn fill">Start it here</button></div></div>`;
  const inside = $('.live-in', box), W = 1180; const fit = () => { const f = $('iframe', inside); if (!f || !inside.clientWidth) return; const w = inside.clientWidth < 420 ? 400 : W, k = inside.clientWidth / w; f.style.width = w + 'px'; f.style.height = inside.clientHeight / k + 'px'; f.style.transform = `scale(${k})`; };
  const load = to => { let f = $('iframe', inside); if (!f) { f = document.createElement('iframe'); f.title = name; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-forms'); inside.innerHTML = `<p class="live-go">Loading ${name}</p>`; inside.append(f); } f.src = src + to; fit(); };
  $('button', inside).onclick = () => { load(''); if (list) { const bar = document.createElement('div'); bar.className = 'live-tabs'; bar.innerHTML = list.split(';').map((p, n) => { const [t, f] = p.split('|'); return `<button data-f="${f}" aria-pressed="${!n}">${t}</button>`; }).join(''); $('.bbar', box).after(bar); $$('button', bar).forEach(b => b.onclick = () => { $$('button', bar).forEach(x => x.setAttribute('aria-pressed', x === b)); load(b.dataset.f); }); } };
  addEventListener('resize', fit); });

/* ---------- message builder ---------- */
{ const T = $('#mkT'), B = $('#mkB'), R = $('#mkR'), P = $('#mkP'), L = $('#mkL'); let color = '#F3B9DC';
  const make = () => { const d = document.createElement('div'); d.className = 'msg'; d.style.setProperty('--c', color); const t = document.createElement('b'); t.textContent = T.value || 'Untitled'; d.append(t, B.value); if (R.checked) { const b = document.createElement('button'); b.textContent = 'Get role'; b.onclick = () => { b.textContent = b.classList.toggle('got') ? 'Role added' : 'Get role'; }; d.append(document.createElement('br'), b); } return d; };
  const draw = () => P.replaceChildren(make());
  $('#mkC').innerHTML = [['#F3B9DC', 'Pink'], ['#8FB8FF', 'Blue'], ['#8FD694', 'Green'], ['#FFD166', 'Yellow'], ['#FF7B6B', 'Red']].map(([c, n], i) => `<button style="background:${c}" data-c="${c}" aria-label="${n}" aria-pressed="${!i}"></button>`).join('');
  $$('#mkC button').forEach(b => b.onclick = () => { color = b.dataset.c; $$('#mkC button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  [T, B, R].forEach(x => x.addEventListener('input', draw)); $('#mkS').onclick = () => { const m = make(); m.classList.add('pop'); L.append(m); L.scrollTop = L.scrollHeight; }; draw(); }

/* ---------- checklist ---------- */
{ const all = $$('#board input'), draw = () => { const n = all.filter(x => x.checked).length; $('#bdN').textContent = `${n} of ${all.length}`; $('#bdB').style.transform = `scaleX(${n / all.length})`; $('#bdD').textContent = n === all.length ? 'Everything done. Go and pitch it.' : ''; }; all.forEach(x => x.addEventListener('change', draw)); draw(); }

/* ---------- the studio: p goes from 0 (blueprint) to 1 (finished room) ---------- */
const studio = $('#room'), intro = $('#intro'), objs = $('#objs'), chapter = $('#chapter'); let p = 0, tour = 0;
const NAMES = [[.0, 'The plan'], [.14, 'Walls go up'], [.42, 'Colour arrives'], [.74, 'Lights on']];
const sync = () => { if (!root.classList.contains('room3d')) return; const o = 1 - Math.min(1, Math.max(0, (p - .05) / .12)); intro.style.opacity = o; intro.style.visibility = o ? '' : 'hidden'; intro.style.transform = `translateX(${(o - 1) * 60}px)`;
  objs.classList.toggle('open', p > .9); const done = p > .9; chapter.classList.toggle('done', done); $('span', chapter).textContent = done ? (matchMedia('(pointer:coarse)').matches ? 'Swipe to look around, tap anything' : 'Drag to look around, click anything') : NAMES.filter(n => p >= n[0]).pop()[1]; $('b', chapter).style.transform = `scaleX(${p})`; };
const stop = () => { cancelAnimationFrame(tour); tour = 0; };
const build = (ms, keyboard) => { stop(); const a = p, t0 = performance.now(); const f = t => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); p = a + (1 - a) * (k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2); sync(); if (k < 1) tour = requestAnimationFrame(f); else { tour = 0; if (keyboard) objs.firstElementChild.focus({ preventScroll: true }); } }; tour = requestAnimationFrame(f); };
$('#enter').onclick = e => build(6500, !e.detail); $('button', chapter).onclick = e => build(500, !e.detail);
/* until the room is ready the hamster answers every scroll, so nobody thinks the page is stuck */
const loading = $('#loading'), hamster = $('.hamster', loading), seeds = $$('.seeds i', loading), say = $('p', loading), SAYS = ['Unpacking the studio', 'Putting up the walls', 'Hanging the lights', 'Cheeks full, come in']; let fed = 0, target = 0, poked = 0;
seeds.forEach((s, i) => s.style.setProperty('--x', (3.5 - i) * 25 + 'px'));
const busy = () => root.classList.contains('busy');
const talk = () => { if (!poked) say.textContent = SAYS[fed === 8 ? 3 : fed > 5 ? 2 : fed > 3 ? 1 : 0]; };
const poke = () => { if (poked || fed === 8) return; say.textContent = 'One moment, mouth full'; hamster.animate({ transform: ['none', 'rotate(-7deg)', 'rotate(7deg)', 'rotate(-4deg)', 'none'] }, 420); poked = setTimeout(() => { poked = 0; talk(); }, 1400); };
const feed = () => { if (fed >= target) return; seeds[fed++].classList.add('eaten'); talk(); $('img', hamster).style.setProperty('--row', fed < 2 ? 0 : fed < 5 ? 1 : fed < 8 ? 2 : 3); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const nudge = d => { if (busy()) return poke(); stop(); p = Math.min(1, Math.max(0, p + d)); sync(); };
studio.addEventListener('wheel', e => { if (root.classList.contains('room3d')) { e.preventDefault(); nudge(e.deltaY / 3200); } }, { passive: false });
{ let y = null; studio.addEventListener('touchstart', e => y = e.touches[0].clientY, { passive: true }); studio.addEventListener('touchmove', e => { if (y === null || p > .9) return; nudge((y - e.touches[0].clientY) / 900); y = e.touches[0].clientY; }, { passive: true }); }
$('[data-obj="lamp"]').onclick = () => $('#theme').click();
const fallback = () => { stop(); root.classList.remove('room3d', 'ready', 'busy'); intro.removeAttribute('style'); $$('#objs>*').forEach(a => a.removeAttribute('style')); };
sync();
if (root.classList.contains('room3d')) { let begun = false; showing.room = () => { if (begun) return; begun = true; let slow = setTimeout(fallback, 20000); const meal = setInterval(feed, 130), nibble = setInterval(() => target < 4 && target++, 450);
  import('./studio.js?v=2').then(async m => { if (!root.classList.contains('room3d')) return; clearTimeout(slow); slow = setTimeout(fallback, 20000); clearInterval(nibble);
    await m.start({ progress: () => p, onLost: fallback, onStep: k => target = Math.max(target, 4 + Math.floor(k * 4)) }); clearTimeout(slow); target = 8; while (fed < 8) await wait(50);
    await wait(380); clearInterval(meal); clearTimeout(poked); poked = 0; talk(); $('img', hamster).style.setProperty('--row', 4); hamster.classList.add('full'); root.classList.add('ready'); await wait(900); root.classList.remove('busy'); }).catch(e => { clearTimeout(slow); clearInterval(meal); clearInterval(nibble); console.warn('3D studio unavailable, showing the drawing', e); fallback(); }); }; }

addEventListener('hashchange', () => { remember(); go(); }); remember(); go();
})();
