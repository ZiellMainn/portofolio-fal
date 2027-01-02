/* Order page: a client types the code from me and sees how far their website is.
   The list lives in my Google Sheet; its script answers with that one order only. */
(() => {
const SHEET = 'https://script.google.com/macros/s/AKfycbwbsHsWcqDdUIAt3yi0dPPoUV0t-3F0QMjz9g2Kh-E5Haiy5XoMfTsM7zKqkyagxDUwiQ/exec';
const SAMPLE = { code: 'FAL-CONTOH', stage: 4, turn: 'client', link: '', updated: '2027-01-02',
  en: { project: 'Website for a sample shop', now: 'Revision 1 of 2: a new colour for the buttons', tasks: [[1, 'Send the logo and the photos'], [1, 'Approve the design'], [0, 'Try the preview and send your feedback']] },
  id: { project: 'Website toko contoh', now: 'Revisi 1 dari 2: mengganti warna tombol', tasks: [[1, 'Kirim logo dan foto'], [1, 'Setujui desain'], [0, 'Coba tampilannya dan kirim masukan']] } };
const SAY = {
  en: { steps: ['Agreed', 'Content', 'Design', 'Build', 'Getting ready', 'Live'], done: 'done', current: 'current stage', now: 'Right now', turn: 'Whose turn', client: 'Yours', me: 'Mine', over: 'All done', tasks: 'What I need from you', try: 'Try the website', note: 'This is a preview with sample data, so nothing you type in it is kept.', chat: 'Send feedback on WhatsApp', msg: c => `Hi Falisha, about my order ${c}: `, upd: 'Updated', sample: 'This is a sample order.',
    wait: 'Looking for your order...', none: 'I could not find that code. Check the letters, or ask me on WhatsApp.', fail: 'The order list did not answer. Check your connection and try again in a moment.', ask: 'Ask on WhatsApp', soon: 'Order checking opens soon. For now, only the sample code works.' },
  id: { steps: ['Sepakat', 'Bahan', 'Desain', 'Bangun', 'Persiapan', 'Online'], done: 'selesai', current: 'tahap sekarang', now: 'Sekarang', turn: 'Giliran siapa', client: 'Anda', me: 'Saya', over: 'Selesai', tasks: 'Yang saya perlukan dari Anda', try: 'Coba website', note: 'Ini tampilan percobaan dengan data contoh, jadi yang Anda ketik di sana tidak disimpan.', chat: 'Kirim masukan lewat WhatsApp', msg: c => `Halo Falisha, soal pesanan saya ${c}: `, upd: 'Diperbarui', sample: 'Ini contoh pesanan.',
    wait: 'Mencari pesanan Anda...', none: 'Kode itu tidak ditemukan. Periksa lagi hurufnya, atau tanya saya lewat WhatsApp.', fail: 'Daftar pesanan tidak menjawab. Periksa koneksi Anda, lalu coba lagi sebentar lagi.', ask: 'Tanya lewat WhatsApp', soon: 'Cek pesanan segera dibuka. Untuk sekarang, baru kode contoh yang bisa dipakai.' } };
const page = document.getElementById('order'), form = page.querySelector('form'), field = form.querySelector('input'), slip = document.getElementById('slip');
const tidy = t => t.toUpperCase().replace(/[^A-Z0-9]/g, ''), safe = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), wa = t => 'https://wa.me/6281229546788?text=' + encodeURIComponent(t);
document.getElementById('toOrder').hidden = !SHEET;
let state = null, turn = 0;

function draw() {
  if (!state) { slip.innerHTML = ''; return; }
  const l = page.lang === 'id' ? 'id' : 'en', T = SAY[l];
  if (state.say) { slip.innerHTML = `<p class="os-say">${T[state.say]}</p>` + (state.say === 'none' || state.say === 'fail' ? `<a class="btn line" href="${wa(T.msg(field.value.trim()))}" target="_blank" rel="noopener">${T.ask}</a>` : ''); return; }
  const o = state === SAMPLE ? { ...SAMPLE, ...SAMPLE[l], tasks: SAMPLE[l].tasks.map(([done, text]) => ({ done, text })) } : state, last = o.turn === 'done';
  const date = o.updated && new Date(o.updated + 'T12:00').toLocaleDateString(l === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  slip.innerHTML = `<article class="os"><header><div><h3>${safe(o.project)}</h3><p>${safe(o.code)}</p></div>${date ? `<p>${T.upd} ${date}</p>` : ''}</header>
    <ol class="os-path">${T.steps.map((s, i) => { const d = i + 1 < o.stage || last, n = i + 1 === o.stage && !last; return `<li class="${d ? 'done' : n ? 'now' : ''}"${n ? ' aria-current="step"' : ''} style="--i:${i}"><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#maple"/></svg><span>${s}</span>${d || n ? `<i>, ${d ? T.done : T.current}</i>` : ''}</li>`; }).join('')}</ol>
    <div class="os-now">${o.now ? `<div><h4>${T.now}</h4><p>${safe(o.now)}</p></div>` : ''}${o.turn ? `<div class="${o.turn === 'client' ? 'yours' : ''}"><h4>${T.turn}</h4><p>${last ? T.over : T[o.turn]}</p></div>` : ''}</div>
    ${o.tasks.length ? `<h4>${T.tasks}</h4><ul>${o.tasks.map(t => `<li class="${t.done ? 'ok' : ''}">${safe(t.text)}${t.done ? `<i>, ${T.done}</i>` : ''}</li>`).join('')}</ul>` : ''}
    <div class="os-go">${/^https:\/\//i.test(o.link) ? `<a class="btn fill" href="${safe(o.link)}" target="_blank" rel="noopener">${T.try}</a>` : ''}${state === SAMPLE ? '' : `<a class="btn line" href="${wa(T.msg(o.code))}" target="_blank" rel="noopener">${T.chat}</a>`}</div>
    ${state === SAMPLE ? `<p class="os-note">${T.sample}</p>` : o.link && o.stage < 6 ? `<p class="os-note">${T.note}</p>` : ''}</article>`;
}
async function look(text) {
  const code = tidy(text), mine = ++turn; if (!code) return field.focus();
  if (code === tidy(SAMPLE.code)) state = SAMPLE;
  else if (!SHEET) state = { say: 'soon' };
  else if (!/^FAL[A-Z0-9]{8}$/.test(code)) state = { say: 'none' };
  else {
    state = { say: 'wait' }; draw(); let got;
    try { const o = await (await fetch(SHEET, { method: 'POST', body: code, signal: AbortSignal.timeout(20000) })).json(); got = o.ok ? o : { say: 'none' }; } catch (e) { got = { say: 'fail' }; }
    if (mine !== turn) return; state = got;
  }
  draw(); if (!state.say) { field.blur(); slip.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' }); }
}
form.addEventListener('submit', e => { e.preventDefault(); look(field.value); });
document.getElementById('sample').onclick = () => { field.value = SAMPLE.code; look(SAMPLE.code); };
new MutationObserver(draw).observe(page, { attributeFilter: ['lang'] });
/* a link such as #order/FAL-7K2M-9QXD opens that order at once */
const link = () => { const [id, code] = decodeURIComponent(location.hash.slice(1)).split('/'); if (id === 'order' && code) { field.value = code; look(code); } };
addEventListener('hashchange', link); link();
})();
