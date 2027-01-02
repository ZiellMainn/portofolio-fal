/* Project pages told in chapters: a maple branch grows beside the text while the demo stays in view and keeps up.
   The chapters work on their own. GSAP adds the movement and is only fetched once someone leaves the studio. */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, wide = matchMedia('(min-width:981px) and (min-height:560px)');

/* in the order of the demo screens, where a page has them */
const TALES = {
  'coffee-kos': [['Open your own room', 'Every tenant has a room of their own in the app. It shows which months are paid, which one is due, and when.'],
    ['Scan, and it confirms itself', 'Rent is paid by QRIS and the payment confirms itself. Press the button on the screen to try it.'],
    ['Ten rooms at a glance', 'The owner watches all ten rooms from one dashboard, and resets a room when the tenant changes.']],
  'lof-filkom': [['The telling detail stays hidden', 'The catalog says what was found and where. The details only the owner would know are locked.'],
    ['Describe it to claim it', 'You chat with staff and describe what is hidden. If it matches, you pick it up at the front desk.'],
    ['Handing something in', 'Whoever finds an item fills in a short form. The hidden details go to staff only.']],
  'kkb-hub': [['Clock in, and Discord knows', 'Staff start and stop their duty here, and each change posts itself to the right channel.'],
    ['One form to ask for leave', 'Two dates and a reason, then the request goes to Discord for approval.'],
    ['Pay stays private', 'Doctors see their own hours. Leaders see everyone\'s.']],
  'parkirku': [['How many spots are left?', 'Sensors detect the empty slots and the app counts them for each zone.'],
    ['Pick a zone, see every slot', 'The map changes while you look at it. Press A, B or C to compare the zones.'],
    ['Ride straight to it', 'The app names one free spot and tells you where it is.']],
  'ruang-uas': [['The chapter in plain words', 'Every course has its own tab, with chapter summaries in everyday language.'],
    ['Type it to remember it', 'A calm typing drill for the key terms. A mistake never flashes at you.'],
    ['Then a quick quiz', 'Pick an answer and it explains why. You can try it on the screen.']],
  'evanthe': [['Eight skills to grow', 'They level up as you play, all the way to 100.'],
    ['Make a wish', 'The wish system hands out weapon skins that come with their own animations.'],
    ['The scythe, move by move', 'Three attacks of the Duskfall scythe, one of the weapons I modelled.'],
    ['A season to follow', 'The battle pass runs in seasons. This one is called Echo of the Warden.'],
    ['Something to do today', 'Daily quests, and a weekly boss for the brave.'],
    ['And hamsters', 'There are pets too. These live in the birch forest.']],
  'evanthe-site': [['Three languages', 'Players can read it in Malay, Indonesian or English.'],
    ['Find that one chair', 'Every piece of furniture and every skin is in a catalog with filters.'],
    ['Joining, step by step', 'The guide covers both Java and Bedrock, one step at a time.']],
  'evanthe-panel': [['Build it like a poster', 'Pick a colour and write your text. The preview changes as you type.'],
    ['Buttons that do something', 'They can hand out a role or open a support ticket. Press "Get role" in the preview.']],
  'gold-signal': [['One question first', 'Is there anything to do right now? The app answers that before anything else.'],
    ['What is still missing', 'It checks eight conditions and lists the missing ones in plain language.'],
    ['Phone or desktop', 'Each has its own layout, and there are six colour themes to pick from.']],
  'wedding': [['Break the seal', 'The invitation starts closed, with the guest\'s name on it. Press the wax seal and the silk curtains open.'],
    ['Cross the lake', 'Every part sits in one painted lake. Keep scrolling and the day slowly turns into night.'],
    ['Say you are coming', 'The day, the dress colours and the countdown come first. Then a paper scroll unrolls with the RSVP form.']],
  'ketiban-proyek': [['A list for each role', 'Everyone opens the board and sees what is theirs to do.'],
    ['One tick, every phone', 'Progress is shared as it happens. Tick something here and watch the bar move.'],
    ['Talk next to the work', 'Chat, photos and documents sit beside the checklist.']]
};
const leaf = '<svg class="lf" viewBox="0 0 32 32" aria-hidden="true"><use href="#maple"/></svg>';
for (const id in TALES) {
  const v = document.getElementById(id), side = v.lastElementChild, ol = document.createElement('ol');
  ol.className = 'tale'; ol.setAttribute('aria-label', 'The story, in order');
  ol.innerHTML = '<svg class="twig" aria-hidden="true"><path/></svg>' + TALES[id].map(([t, p]) => `<li>${leaf}<div><h4>${t}</h4><p>${p}</p></div></li>`).join('') + `<li>${leaf}<div><h4>What I learned</h4><p data-learned="${id}"></p><a class="plink" href="#contact">Want a website too? Ask me</a></div></li>`;
  const cue = document.createElement('button'); cue.className = 'cue'; cue.innerHTML = `${leaf}Scroll for the story`;
  cue.onclick = () => (wide.matches ? $('li', ol) : side).scrollIntoView({ behavior: still ? 'instant' : 'smooth', block: 'center' });
  side.classList.add('side'); $('.info', v).append(cue); v.append(ol); v.classList.add('tale-on');
}

/* the branch: a wavering line through every leaf */
function branch(ol) {
  const top = ol.getBoundingClientRect().top, pts = $$('li', ol).map(l => { const r = l.getBoundingClientRect(); return r.top - top + (wide.matches ? r.height / 2 : 16); });
  let d = 'M26 0', y = 0; pts.forEach((to, n) => { const s = n % 2 ? 20 : -20, h = (to - y) / 3; d += `C${26 + s} ${y + h} ${26 - s} ${to - h} 26 ${to}`; y = to; });
  const svg = $('.twig', ol), path = $('path', svg); svg.style.height = y + 4 + 'px'; path.setAttribute('d', d); return path;
}

/* chapters move the demo along, on screens where both are in view */
let now = null, ctx = null, step = -1, turn = () => {};
const eye = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting || !now?.contains(e.target)) return;
  const all = $$('.tale li', now), n = all.indexOf(e.target), demo = $('.demo', now); all.forEach((l, k) => l.classList.toggle('on', k === n));
  if (!demo || !wide.matches) return;
  const to = Math.min(n, demo.querySelectorAll('.screen').length - 1);
  if (to !== step) { if (step >= 0) turn(to > step ? 1 : -1); step = to; demo.show(to); }
}), { rootMargin: '-45% 0px -45% 0px' });
$$('.tale li').forEach(l => eye.observe(l));

/* ---------- movement ---------- */
const CDN = 'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/';
const script = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = CDN + f + '.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
let kit = null;
const fetchKit = () => kit ||= script('gsap').then(() => Promise.all([script('ScrollTrigger'), script('SplitText')])).then(() => { gsap.registerPlugin(ScrollTrigger, SplitText); return true; }).catch(() => false);

function move(v, title) {
  ctx = gsap.context(() => {
    if (title) { const t = SplitText.create($('h3', v), { type: 'words,chars' }); gsap.from(t.chars, { yPercent: 70, rotation: 14, opacity: 0, duration: .7, ease: 'back.out(2)', stagger: .04, onComplete: () => t.revert() }); }
    const ol = $('.tale', v);
    if (ol) {
      const path = branch(ol), grow = () => { const L = path.getTotalLength(); path.style.strokeDasharray = L; return L; };
      gsap.fromTo(path, { strokeDashoffset: grow }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: $('.twig', ol), start: 'top 72%', end: 'bottom 60%', scrub: .5, invalidateOnRefresh: true } });
      $$('li', ol).forEach((li, n) => {
        const when = { trigger: li, start: wide.matches ? 'center 66%' : 'top 76%', toggleActions: 'play none none reverse' };
        gsap.timeline({ scrollTrigger: when }).from($('.lf', li), { scale: 0, rotation: -160, duration: .7, ease: 'back.out(2.2)' }).from($('div', li).children, { x: 36, opacity: 0, duration: .55, ease: 'power3.out', stagger: .08 }, .08);
      });
    }
    $$('.msec', v).forEach(m => gsap.from(m.children, { y: 56, opacity: 0, duration: .8, ease: 'power3.out', stagger: .1, scrollTrigger: { trigger: m, start: 'top 82%', once: true } }));
  }, v);
  const box = $('.phone,.browser,.game', v);
  turn = d => box && gsap.fromTo(box, { rotationY: d * 18, scale: .96, transformPerspective: 1000 }, { rotationY: 0, scale: 1, duration: .8, ease: 'power3.out', overwrite: true, clearProps: 'transform' });
}

/* anything that changes the height of a page moves the chapters, so measure again */
let size = '', soon;
new ResizeObserver(() => { if (!now) return; const s = now.offsetWidth + 'x' + now.offsetHeight; if (s === size) return; size = s; clearTimeout(soon); soon = setTimeout(() => { const ol = now && $('.tale', now); if (ol) branch(ol); if (ctx) ScrollTrigger.refresh(); }, 150); }).observe($('main'));

addEventListener('page', async e => {
  const v = e.detail; ctx?.revert(); ctx = null; turn = () => {}; step = -1; size = ''; now = v.classList.contains('project') ? v : null;
  $$('.tale li.on').forEach(l => l.classList.remove('on'));
  if (still) return;
  if (!now) { if (v.id !== 'room') fetchKit(); return; }
  v.classList.add('wait'); const late = setTimeout(() => v.classList.remove('wait'), 1400);
  const ok = await fetchKit(); clearTimeout(late); const title = v.classList.contains('wait'); v.classList.remove('wait');
  if (ok && now === v && !ctx) move(v, title);
});
})();
