{
const YEAR = 2027, KEY = 'azimut-troskovi';
const M = ['Januar','Februar','Mart','April','Maj','Jun','Jul','Avgust','Septembar','Oktobar','Novembar','Decembar'];
const GROUPS = [
  { g:'dob', t:'Dobavljači', add:'Dodaj dobavljača', name:'Naziv dobavljača', empty:'Upiši dobavljače jednom i ostaju za sve mesece. Posle samo dodaješ iznose porudžbina.' },
  { g:'fix', t:'Fiksni troškovi', add:'Dodaj fiksni trošak', name:'Naziv troška', empty:'Troškovi koji su isti svakog meseca, na primer zakup.' },
  { g:'var', t:'Varijabilni troškovi', add:'Dodaj varijabilni trošak', name:'Naziv troška', empty:'Troškovi koji se menjaju iz meseca u mesec, na primer struja.' },
];
const $ = id => document.getElementById(id);
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const digits = s => { s = s.replace(/,\d{0,2}\s*(rsd|din\.?)?\s*$/i, '').replace(/\D/g, '').slice(0, 10); return s ? +s : 0; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const mk = i => `${YEAR}-${String(i + 1).padStart(2, '0')}`;

// Mali graditelj elemenata: tekst uvek ide kao tekst, nikad kao HTML.
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v);
  e.append(...kids.filter(k => k != null));
  return e;
}

const ICONS = { edit: 'M4 20l1-4.5L16.5 4a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19 4 20zM14.5 6l3.5 3.5', x: 'M6 6l12 12M18 6L6 18', grip: 'M5 8h14M5 12h14M5 16h14' };
function iconBtn(icon, label, onclick) {
  const b = el('button', { type: 'button', className: `icon ${icon}`, ariaLabel: label, onclick });
  b.innerHTML = `<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
  return b;
}

/* ---------- podaci ---------- */
// { v, items:[{id,g,n}], e:{ '2027-01': { itemId:[{id,a,d}] } } }
// on = datum porudžbine 'YYYY-MM-DD' (samo dobavljači), d = trenutak unosa
const isDate = v => typeof v === 'string' && new RegExp(`^${YEAR}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$`).test(v);
// paid = plaćeno; due = rok iz starije verzije, čuva se ali se ne prikazuje
const isDay = v => typeof v === 'string' && /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v);
const showDate = v => { const [y, m, d] = v.split('-').map(Number); return `${d}. ${m}. ${y}.`; };
function fresh() {
  const it = (g, ...ns) => ns.map((n, i) => ({ id: g + i, g, n }));
  return { v: 1, items: [...it('fix', 'Zakup', 'Plate', 'Knjigovođa', 'Internet i telefon'), ...it('var', 'Struja', 'Voda i komunalije', 'Popravke', 'Ostalo')], e: {} };
}
function valid(d) {
  return d && Array.isArray(d.items) && d.items.every(i => i && typeof i.id === 'string' && typeof i.n === 'string' && GROUPS.some(x => x.g === i.g))
    && d.e && typeof d.e === 'object' && Object.values(d.e).every(m => m && typeof m === 'object' && Object.values(m).every(l => Array.isArray(l) && l.every(x => x && Number.isFinite(x.a) && (x.on == null || isDate(x.on)) && (x.due == null || isDay(x.due)))));
}
// Podaci kao ravan spisak zapisa, kako stoje u bazi: 'i/<id>' stavke, 'e/<id>' unosi.
function flatten(d) {
  const f = {};
  d.items.forEach((i, o) => { f['i/' + i.id] = { g: i.g, n: i.n, o }; });
  for (const [m, by] of Object.entries(d.e)) for (const [i, l] of Object.entries(by)) for (const x of l)
    f['e/' + x.id] = { i, m, a: x.a, d: x.d || 0, on: x.on || null, due: x.due || null, paid: !!x.paid };
  return f;
}
function unflatten(f) {
  const d = { v: 1, items: [], e: {} }, all = Object.entries(f);
  for (const [k, x] of all) if (k[0] === 'i' && typeof x.n === 'string' && GROUPS.some(G => G.g === x.g)) d.items.push({ id: k.slice(2), g: x.g, n: x.n, o: +x.o || 0 });
  d.items.sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1)).forEach(i => delete i.o);
  for (const [k, x] of all.filter(([k]) => k[0] === 'e').sort((a, b) => (a[1].d || 0) - (b[1].d || 0) || (a[0] < b[0] ? -1 : 1)))
    if (Number.isFinite(x.a) && /^\d{4}-\d{2}$/.test(x.m) && typeof x.i === 'string')
      ((d.e[x.m] ||= {})[x.i] ||= []).push({ id: k.slice(2), a: x.a, d: +x.d || 0, paid: !!x.paid, ...(isDate(x.on) && { on: x.on }), ...(isDay(x.due) && { due: x.due }) });
  return d;
}
const same = (a, b) => !!a && !!b && Object.keys({ ...a, ...b }).every(k => a[k] === b[k]);
function diff(a, b) { const ops = {}; for (const k in { ...a, ...b }) if (!same(a[k], b[k])) ops[k] = b[k] || null; return ops; }
function apply(f, ops) { const r = { ...f }; for (const k in ops) ops[k] ? r[k] = ops[k] : delete r[k]; return r; }
function clean(d) { // svaki unos mora da ima svoj, jedinstven id
  const seen = new Set();
  for (const m of Object.values(d.e)) for (const l of Object.values(m)) for (const x of l) { if (typeof x.id !== 'string' || !x.id || x.id.includes('/') || seen.has(x.id)) x.id = uid(); seen.add(x.id); }
  return d;
}
function load() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (valid(d)) return clean(d); } catch {} return fresh(); }
// Kada je sačuvana poslednja kopija; važi za ovaj telefon i ne ide u samu kopiju.
const META = 'azimut-kopija';
let meta = {}; try { meta = JSON.parse(localStorage.getItem(META)) || {}; } catch {}
function readJson(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function writeJson(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
function setMeta(m) { Object.assign(meta, m); try { localStorage.setItem(META, JSON.stringify(meta)); } catch {} }
let account = readJson('azimut-nalog');
let data = load(), saveFailed = false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); saveFailed = false; setMeta({ dirty: true }); } catch { saveFailed = true; } }

const entries = (m, id) => data.e[mk(m)]?.[id] || [];
const itemSum = (m, id) => entries(m, id).reduce((s, x) => s + x.a, 0);
const items = g => data.items.filter(i => i.g === g);
const groupSum = (m, g) => items(g).reduce((s, i) => s + itemSum(m, i.id), 0);
const monthSum = m => GROUPS.reduce((s, x) => s + groupSum(m, x.g), 0);
const yearSum = f => M.reduce((s, _, m) => s + f(m), 0);
const unpaid = id => M.flatMap((_, m) => entries(m, id)).filter(x => !x.paid);
function addEntry(m, id, a, extra) {
  ((data.e[mk(m)] ||= {})[id] ||= []).push({ id: uid(), a, d: Date.now(), ...extra });
}

/* ---------- prikaz ---------- */
const now = new Date();
let month = now.getFullYear() === YEAR ? now.getMonth() : 0, view = 'mesec', supId = null;

const warning = () => saveFailed ? [el('p', { className: 'err' }, 'Podaci se ne čuvaju na ovom uređaju. Proveri da li je uključeno privatno pregledanje.')] : [];

function render() {
  const sup = view === 'dobavljac' && data.items.find(i => i.id === supId && i.g === 'dob');
  if (view === 'dobavljac' && !sup) { view = 'mesec'; history.replaceState(null, ''); }
  $('brand').hidden = !!sup; $('back').hidden = !sup; $('total-label').className = sup ? 'big' : '';
  if (sup) {
    $('tab-mesec').setAttribute('aria-pressed', false); $('tab-godina').setAttribute('aria-pressed', false);
    $('months').hidden = true;
    $('total-label').textContent = sup.n;
    $('total').replaceChildren(fmt(yearSum(m => itemSum(m, sup.id))), el('small', {}, `RSD u ${YEAR}.`));
    $('main').replaceChildren(...warning(), ...supplierView(sup));
    return;
  }
  const y = view === 'godina';
  $('tab-mesec').setAttribute('aria-pressed', !y);
  $('tab-godina').setAttribute('aria-pressed', y);
  $('months').hidden = y;
  $('total-label').textContent = y ? 'Ukupno u 2027.' : 'Ukupno za mesec';
  $('total').replaceChildren(fmt(y ? yearSum(monthSum) : monthSum(month)), el('small', {}, 'RSD'));
  $('pick').firstElementChild.textContent = `${M[month]} ${YEAR}`; $('prev').disabled = !month; $('next').disabled = month === 11;
  $('main').replaceChildren(...warning(), ...(y ? yearView() : monthView()));
}

const DAY = 864e5;
function backupNotice() {
  if (self !== top || account || meta.dirty === false || Date.now() < (meta.snooze || 0)) return null;
  const times = Object.values(data.e).flatMap(m => Object.values(m).flat()).map(x => x.d || Date.now());
  if (!times.length) return null;
  const days = Math.floor((Date.now() - (meta.t || Math.min(...times))) / DAY);
  if (days < (meta.t ? 30 : 7)) return null;
  return el('section', { className: 'notice', ariaLabel: 'Rezervna kopija' },
    el('b', {}, meta.t ? `Poslednja kopija je od ${showDate(stamp(new Date(meta.t)))}` : 'Još nemaš rezervnu kopiju'),
    el('p', {}, 'Ako izgubiš telefon, gubiš i podatke. Sačuvaj kopiju van telefona, na primer na iCloud ili u mejl.'),
    el('div', {}, el('button', { type: 'button', className: 'primary', onclick: backup }, 'Sačuvaj kopiju'),
      el('button', { type: 'button', className: 'quiet', onclick: () => { setMeta({ snooze: Date.now() + 3 * DAY }); render(); } }, 'Podseti me kasnije')));
}
async function backup() {
  if (await give(`azimut-kopija-${stamp()}.json`, JSON.stringify(data), 'application/json')) { setMeta({ t: Date.now(), dirty: false, snooze: 0 }); render(); }
}

function monthView() {
  return [backupNotice(), speakBtn(), chartCard(false), ...groupsView()].filter(Boolean);
}
function groupsView() {
  return GROUPS.map(G => {
    const list = items(G.g), prev = month - 1;
    const canCopy = G.g === 'fix' && month > 0 && !groupSum(month, 'fix') && groupSum(prev, 'fix') > 0;
    return el('section', {},
      el('div', { className: 'sh' }, el('h2', {}, G.t), el('b', {}, fmt(groupSum(month, G.g)))),
      list.length ? null : el('p', { className: 'empty' }, G.empty),
      canCopy ? el('button', { type: 'button', className: 'copy', onclick: copyFixed }, `Prepiši iznose za ${M[prev].toLowerCase()} (${fmt(groupSum(prev, 'fix'))})`) : null,
      ...list.map(i => {
        const n = entries(month, i.id).length;
        return el('div', { className: 'item', id: `item-${i.id}` }, grip(i, G.g),
          el('button', { type: 'button', className: 'row', onclick: () => G.g === 'dob' ? openSupplier(i.id) : openItem(i.id) },
            el('span', {}, i.n), n ? el('span', { className: 'amt' }, fmt(itemSum(month, i.id))) : el('span', { className: 'none' }, 'Upiši')),
          iconBtn('edit', `Promeni naziv: ${i.n}`, () => openName(G, i)),
          iconBtn('x', `Ukloni: ${i.n}`, () => openDelete(i)));
      }),
      el('div', { className: 'under' },
        el('button', { type: 'button', className: 'add', onclick: () => openName(G) }, `+ ${G.add}`),
        abc(list).some((i, k) => i !== list[k]) ? el('button', { type: 'button', className: 'quiet', ariaLabel: `Poređaj po abecedi: ${G.t}`, onclick: () => reorder(G.g, abc(list).map(i => i.id), 'Poređano po abecedi') }, 'Poređaj A–Ž') : null));
  });
}

/* ---------- prevlačenje gore-dole ---------- */
const abc = list => [...list].sort((a, b) => a.n.localeCompare(b.n, 'sr-Latn', { sensitivity: 'base', numeric: true }));
function reorder(g, ids, msg) {
  const at = i => { const k = ids.indexOf(i.id); return k < 0 ? 1e6 : k; };
  const sorted = items(g).sort((a, b) => at(a) - at(b));
  let k = 0;
  change(() => { data.items = data.items.map(i => i.g === g ? sorted[k++] : i); }, msg);
}
function grip(it, g) {
  const b = iconBtn('grip', `Pomeri: ${it.n}. Prevuci ili koristi strelice gore i dole.`, null);
  b.onkeydown = e => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!step) return;
    e.preventDefault();
    const ids = items(g).map(i => i.id), at = ids.indexOf(it.id), to = at + step;
    if (to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ids.splice(at, 1)[0]); reorder(g, ids);
    $(`item-${it.id}`).firstElementChild.focus();
  };
  b.onpointerdown = e => {
    if (e.button || !e.isPrimary) return;
    e.preventDefault();
    const row = b.parentElement, pid = e.pointerId, grab = e.clientY + scrollY - row.offsetTop, order = () => items(g).map(i => $(`item-${i.id}`));
    let y = e.clientY, raf;
    b.setPointerCapture(pid); row.classList.add('drag');
    const near = (r, way) => { const s = r[way]; return s?.classList.contains('item') ? s : null; };
    // Pomeraju se susedi oko reda koji se vuče, da prst ne izgubi hvat.
    const place = () => {
      const top = y + scrollY - grab; let s;
      while ((s = near(row, 'previousElementSibling')) && top < s.offsetTop + s.offsetHeight / 2) row.after(s);
      while ((s = near(row, 'nextElementSibling')) && top + row.offsetHeight > s.offsetTop + s.offsetHeight / 2) row.before(s);
      const rows = order(), min = Math.min(...rows.map(r => r.offsetTop)), max = Math.max(...rows.map(r => r.offsetTop + r.offsetHeight)) - row.offsetHeight;
      row.style.transform = `translateY(${Math.max(min, Math.min(max, top)) - row.offsetTop}px)`;
    };
    const tick = () => { const d = y < 70 ? -8 : y > innerHeight - 70 ? 8 : 0; if (d) { scrollBy(0, d); place(); } raf = requestAnimationFrame(tick); };
    const move = ev => { if (ev.pointerId === pid) { y = ev.clientY; place(); } };
    const end = ev => {
      if (ev.pointerId !== pid) return;
      cancelAnimationFrame(raf); b.onpointermove = b.onpointerup = b.onpointercancel = null;
      const ids = order().sort((p, q) => p.offsetTop - q.offsetTop).map(r => r.id.slice(5));
      if (ev.type === 'pointerup' && ids.join() !== items(g).map(i => i.id).join()) reorder(g, ids); else render();
    };
    b.onpointermove = move; b.onpointerup = b.onpointercancel = end;
    raf = requestAnimationFrame(tick);
  };
  return b;
}

/* ---------- unos glasom ---------- */
const MIC = '<svg class="mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
function speakBtn() {
  const b = el('button', { type: 'button', className: 'primary speak', onclick: () => openVoice() });
  b.innerHTML = MIC; b.append('Reci trošak'); return b;
}
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Na iPhone-u mikrofon sa stranice ne radi pouzdano kad je aplikacija otvorena sa početnog ekrana; tada se diktira preko tastature.
let micOk = !!Speech && !(apple && (navigator.standalone || matchMedia('(display-mode: standalone)').matches));
let stopMic = () => {};
function openVoice() {
  let parse = null, item = '', rec = null, timer;
  const txt = el('textarea', { id: 'voice-text', placeholder: 'Mlekara osamnaest hiljada, plaćeno', autocomplete: 'off', spellcheck: false });
  const note = el('p', { className: 'note', role: 'status' }), out = el('div', {});
  const mic = el('button', { type: 'button', className: 'primary speak', hidden: !micOk }); mic.style.margin = 0;
  const label = on => { mic.innerHTML = MIC; mic.append(on ? 'Slušam… dodirni za kraj' : 'Pričaj'); mic.classList.toggle('on', on); };
  const keys = () => { micOk = false; mic.hidden = true; note.textContent = apple
    ? 'Dodirni polje, pa mikrofon na tastaturi. Ako reči ispadnu pogrešno, u Settings → General → Keyboard dodaj hrvatsku tastaturu (Croatian) i uključi Enable Dictation, pa diktiraj sa nje. Hrvatski diktat razume većinu srpskih reči.'
    : 'Dodirni polje, pa mikrofon na tastaturi. Možeš i da ukucaš.'; };
  stopMic = () => { clearTimeout(timer); const r = rec; rec = null; if (r) { r.onend = r.onerror = r.onresult = null; try { r.abort(); } catch {} } label(false); };
  const listen = () => {
    stopMic(); const r = rec = new Speech(); let heard = false;
    r.lang = apple ? 'hr-HR' : 'sr-RS'; r.interimResults = true;
    r.onresult = e => { heard = true; clearTimeout(timer); txt.value = [...e.results].map(x => x[0].transcript).join(' ').trim(); read(); };
    r.onend = () => { stopMic(); if (!heard) note.textContent = 'Ništa se nije čulo. Probaj ponovo ili ukucaj.'; };
    r.onerror = e => { stopMic();
      if (e.error === 'no-speech' || e.error === 'aborted') note.textContent = 'Ništa se nije čulo. Probaj ponovo ili ukucaj.';
      else if (e.error === 'not-allowed') { keys(); note.textContent = 'Mikrofon nije dozvoljen. Dozvoli ga u podešavanjima pregledača, ili diktiraj preko tastature.'; }
      else if (e.error === 'network') note.textContent = 'Za mikrofon treba internet. Možeš da ukucaš.';
      else keys(); };
    timer = setTimeout(() => { stopMic(); keys(); }, 12000); // neki telefoni upale mikrofon, a nikad ne jave rezultat
    note.textContent = 'Reci ko, koliko i da li je plaćeno.'; label(true);
    try { r.start(); } catch { stopMic(); keys(); }
  };
  mic.onclick = () => { if (rec) { const r = rec; label(false); r.stop(); } else listen(); };
  const read = () => { if (!parse) return; if (!txt.value.trim()) { out.replaceChildren(); return; } const r = parse(txt.value, data.items, YEAR); item = r.item || ''; form(r); };
  function form(r) {
    const it = data.items.find(i => i.id === item);
    const pick = el('select', { id: 'voice-item', onchange: () => { item = pick.value; form({ ...r, amount: digits($('voice-amount')?.value || '') || r.amount }); } },
      el('option', { value: '' }, 'Izaberi sa spiska'),
      ...GROUPS.map(G => { const g = el('optgroup', {}, ...items(G.g).map(i => el('option', { value: i.id }, i.n))); g.label = G.t; return g; }));
    pick.value = item;
    const kids = [el('div', {}, el('label', { htmlFor: pick.id }, 'Za šta'), pick)];
    const done = (msg, fn) => { sheet.close(); change(fn, msg); };
    if (!it) kids.push(el('p', { className: 'note' }, 'Naziv nije na spisku. Izaberi ga, ili ga prvo dodaj na početnom ekranu.'));
    else if (it.g === 'dob') {
      if (r.on && !isDate(r.on)) kids.push(el('p', { className: 'err' }, `Datum ${showDate(r.on)} nije u ${YEAR}. Izaberi drugi.`));
      kids.push(orderForm('voice', { a: r.amount, on: r.on ? (isDate(r.on) ? r.on : '') : orderDate(), paid: r.paid }, 'Dodaj', (a, extra) => {
        lastDate = extra.on; done(`${it.n}: dodato ${fmt(a)}, ${showDate(extra.on)}`, () => addEntry(+extra.on.slice(5, 7) - 1, it.id, a, extra)); }));
    } else {
      const m = r.on && isDate(r.on) ? +r.on.slice(5, 7) - 1 : month, inp = moneyInput('voice-amount'), err = amountError(inp);
      if (r.amount) inp.value = fmt(r.amount);
      kids.push(el('form', { onsubmit: e => { e.preventDefault(); const a = digits(inp.value); if (!a) { err.hidden = false; inp.focus(); return; }
        done(`${it.n}: dodato ${fmt(a)}, ${M[m].toLowerCase()}`, () => addEntry(m, it.id, a)); } },
        el('label', { htmlFor: inp.id }, `Iznos za ${M[m].toLowerCase()} (RSD)`), el('div', { className: 'line' }, inp, el('button', { className: 'primary' }, 'Dodaj')), err));
    }
    out.replaceChildren(...kids);
  }
  txt.oninput = read;
  open('Reci trošak', 'Proveri pre dodavanja', el('div', { className: 'voice' }, mic, el('label', { htmlFor: txt.id, hidden: true }, 'Tekst'), txt, note, out));
  import('./voice.js').then(v => { parse = v.parseVoice; read(); }, () => { note.textContent = 'Otvaranje nije uspelo. Proveri internet i probaj ponovo.'; });
  label(false);
  if (micOk) listen(); else { keys(); txt.focus(); }
}

/* ---------- grafikon: 12 meseci, složeni po grupama ---------- */
function niceMax(v) { const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(k => k * p >= v) * p; }
function short(n) { const f = (x, u) => `${String(Math.round(x * 10) / 10).replace('.', ',')} ${u}`; return n >= 1e6 ? f(n / 1e6, 'mil.') : n >= 1e3 ? f(n / 1e3, 'hilj.') : fmt(n); }
function chartCard(year) {
  const top = Math.max(...M.map((_, m) => monthSum(m))); if (!top) return null;
  const max = niceMax(top), names = ['Dobavljači', 'Fiksni', 'Varijabilni'];
  const part = g => year ? yearSum(m => groupSum(m, g)) : groupSum(month, g), all = year ? yearSum(monthSum) : monthSum(month);
  const col = (n, m) => {
    const segs = GROUPS.map(G => [G.g, groupSum(m, G.g)]).filter(x => x[1] > 0);
    const text = `${n}: ${fmt(monthSum(m))} RSD` + segs.map(([g, s]) => `\n${names[GROUPS.findIndex(G => G.g === g)]} ${fmt(s)}`).join('');
    const stack = el('span', { className: 'stack' }, ...segs.map(([g, s]) => { const i = el('i', { className: `c-${g}` }); i.style.flexGrow = s; return i; }).reverse());
    stack.style.height = `${monthSum(m) / max * 100}%`;
    const b = el('button', { type: 'button', title: text, ariaLabel: text.replace(/\n/g, ', '), onclick: () => { month = m; year ? go('mesec') : render(); } },
      el('span', { className: 'plot' }, stack), el('span', { className: 'x' }, n.slice(0, 3)));
    if (!year && m === month) b.setAttribute('aria-current', 'true');
    return b;
  };
  return el('section', { className: `chart${year ? ' tall' : ''}`, ariaLabel: 'Troškovi po mesecima' },
    el('h2', {}, year ? 'Troškovi po mesecima' : `Pregled za ${M[month].toLowerCase()}`),
    el('div', { className: 'cols' }, el('span', { className: 'grid' }, short(max)), el('span', { className: 'grid half' }), ...M.map(col)),
    el('div', { className: 'legend' }, ...GROUPS.map((G, k) => el('div', {}, el('span', {}, el('i', { className: `c-${G.g}` }), names[k]),
      el('b', {}, fmt(part(G.g))), el('small', {}, all ? `${Math.round(part(G.g) / all * 100)}%` : '–')))));
}

function yearView() {
  const cols = GROUPS.map(x => x.g), cell = n => el('td', {}, n ? fmt(n) : '–');
  const table = el('table', {},
    el('thead', {}, el('tr', {}, ...['Mesec', 'Dobavljači', 'Fiksni', 'Varijab.', 'Ukupno'].map(t => el('th', { scope: 'col' }, t)))),
    el('tbody', {}, ...M.map((n, m) => el('tr', { className: m === month ? 'now' : '' },
      el('th', { scope: 'row' }, el('button', { type: 'button', ariaLabel: `Otvori ${n.toLowerCase()}`, onclick: () => { month = m; go('mesec'); } }, n.slice(0, 3))),
      ...cols.map(g => cell(groupSum(m, g))), cell(monthSum(m))))),
    el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, 'Zbir'), ...cols.map(g => cell(yearSum(m => groupSum(m, g)))), cell(yearSum(monthSum)))));
  const tops = items('dob').map(i => ({ id: i.id, n: i.n, s: yearSum(m => itemSum(m, i.id)) })).filter(x => x.s).sort((a, b) => b.s - a.s);
  const out = [chartCard(true), el('section', {}, el('h2', {}, 'Tabela'), table)].filter(Boolean);
  out.push(el('section', {}, el('div', { className: 'sh' }, el('h2', {}, 'Dobavljači za celu godinu')),
    ...(tops.length ? tops.map(x => { const i = el('i'); i.style.width = `${Math.max(1, x.s / tops[0].s * 100)}%`; return el('button', { type: 'button', className: 'bar', onclick: () => openSupplier(x.id) }, el('span', {}, el('span', {}, x.n), el('b', {}, fmt(x.s))), i); })
      : [el('p', { className: 'empty' }, 'Ovde će stajati koliko si ukupno poručio od svakog dobavljača.')])));
  if (self === top) { // preuzimanje fajlova ne radi unutar okvira
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'restore-file', onchange: e => { restore(e.target.files[0]); e.target.value = ''; } });
    out.push(el('section', {}, el('div', { className: 'sh' }, el('h2', {}, 'Rezervna kopija')),
      el('p', { className: 'note' }, account ? 'Podaci su sačuvani na nalogu. Kopija ti treba samo ako želiš svoj primerak, za slučaj da neko nešto obriše greškom.' : 'Podaci stoje samo na ovom telefonu. Sačuvaj kopiju jednom mesečno, da ih ne izgubiš ako promeniš telefon.'),
      el('p', { className: 'note' }, meta.t ? `Poslednja kopija: ${showDate(stamp(new Date(meta.t)))}` : 'Još nema sačuvane kopije.'),
      el('div', { className: 'tools' },
        el('button', { type: 'button', onclick: backup }, 'Sačuvaj kopiju'),
        el('button', { type: 'button', onclick: () => give(`azimut-${YEAR}.csv`, csv(), 'text/csv') }, 'Izvezi tabelu za Excel'),
        el('button', { type: 'button', onclick: () => file.click() }, 'Vrati iz kopije'), file)));
  }
  return out;
}

// Stranica dobavljača: unos i sve porudžbine u godini, najnoviji mesec prvi.
function supplierView(it) {
  // Započet unos ostaje i kad se tabela ispod promeni.
  const form = supForm?.id === it.id ? supForm.form : orderForm('new', { on: orderDate() }, 'Dodaj', (a, extra) => {
    const { on } = extra; lastDate = on; supForm = null;
    change(() => addEntry(+on.slice(5, 7) - 1, it.id, a, extra), `${it.n}: dodato ${fmt(a)}, ${showDate(on)}`);
    history.state?.sup ? history.back() : go('mesec'); // nazad odakle je dobavljač otvoren
  });
  supForm = { id: it.id, form };
  const owed = unpaid(it.id);
  let last = month; M.forEach((_, m) => { if (m > last && entries(m, it.id).length) last = m; });
  const table = el('table', { className: 'hist' });
  for (let m = last; m >= 0; m--) {
    const list = entries(m, it.id);
    table.append(el('tbody', {},
      el('tr', {}, el('th', { scope: 'rowgroup', colSpan: 2 }, M[m]), el('td', { className: 'm' }, list.length ? fmt(itemSum(m, it.id)) : '–'), el('td')),
      ...[...list].sort((a, b) => (b.on || '').localeCompare(a.on || '') || (b.d || 0) - (a.d || 0)).map(x => el('tr', {}, el('td', { className: 'd' }, el('button', { type: 'button', ariaLabel: `Izmeni porudžbinu ${fmt(x.a)}`, onclick: () => openOrder(it, m, x) }, x.on ? showDate(x.on) : 'Upiši datum')),
        el('td', { className: 'p' }, paidBox(`paid-${x.id}`, !!x.paid, v => change(() => { x.paid = v; }, v ? `Plaćeno ${fmt(x.a)}` : `Nije plaćeno ${fmt(x.a)}`))), el('td', {}, fmt(x.a)),
        el('td', {}, iconBtn('x', `Obriši ${fmt(x.a)}, ${M[m].toLowerCase()}`, () =>
          change(() => { data.e[mk(m)][it.id] = entries(m, it.id).filter(y => y.id !== x.id); }, `Obrisano ${fmt(x.a)}`)))))));
  }
  return [
    el('section', { className: 'order' }, form), el('section', {}, el('div', { className: 'sh' }, el('h2', {}, 'Sve porudžbine'),
      owed.length > 1 ? el('button', { type: 'button', className: 'allpaid', onclick: () => change(() => owed.forEach(x => { x.paid = true; }), 'Sve je označeno kao plaćeno') }, 'Sve plaćeno') : null), table)];
}

function paidBox(id, checked, onchange) {
  const c = el('input', { type: 'checkbox', id, checked }); c.onchange = () => onchange?.(c.checked);
  return el('label', { className: 'paid' }, c, 'Plaćeno');
}

// Ponuđeni datum: poslednji upisani, pa današnji; ako nijedan nije u izabranom mesecu, bira se ručno.
let lastDate = '', supForm = null;
function orderDate() { return [lastDate, stamp()].find(v => v.startsWith(mk(month))) || ''; }
function orderForm(pre, x, button, ok) {
  const inp = moneyInput(`${pre}-amount`), day = el('input', { type: 'date', id: `${pre}-date`, min: `${YEAR}-01-01`, max: `${YEAR}-12-31`, value: x.on || '' });
  const paid = paidBox(`${pre}-paid`, !!x.paid);
  if (x.a) inp.value = fmt(x.a);
  const err = el('p', { className: 'err', hidden: true, role: 'alert' });
  const fail = (msg, f) => { err.textContent = msg; err.hidden = false; f.focus(); };
  for (const f of [inp, day, paid]) f.addEventListener('input', () => err.hidden = true);
  return el('form', { noValidate: true, onsubmit: e => {
    e.preventDefault(); const a = digits(inp.value);
    if (!a) return fail('Upiši iznos veći od nule.', inp);
    if (!isDate(day.value)) return fail(day.value ? `Datum mora biti u ${YEAR}. godini.` : 'Izaberi datum porudžbine.', day);
    ok(a, { on: day.value, paid: paid.firstChild.checked });
  } }, el('div', { className: 'stackline' },
    el('div', {}, el('label', { htmlFor: inp.id }, 'Iznos (RSD)'), inp),
    el('div', {}, el('label', { htmlFor: day.id }, 'Datum'), day),
    paid,
    el('button', { className: 'primary' }, button)), err);
}
function openOrder(it, m, x) {
  open('Izmeni porudžbinu', it.n, orderForm('edit', x, 'Sačuvaj', (a, extra) => {
    sheet.close();
    change(() => { // datum iz drugog meseca premešta porudžbinu u taj mesec
      data.e[mk(m)][it.id] = entries(m, it.id).filter(y => y.id !== x.id);
      ((data.e[extra.on.slice(0, 7)] ||= {})[it.id] ||= []).push({ ...x, a, ...extra });
    }, 'Porudžbina je izmenjena');
  }));
}
const entered = x => { if (!x.d) return ''; const d = new Date(x.d); return `uneto ${d.getDate()}. ${d.getMonth() + 1}.`; };
function moneyInput(id = 'amount') {
  const inp = el('input', { type: 'text', id, className: 'money', inputMode: 'numeric', autocomplete: 'off', placeholder: '0' });
  inp.oninput = () => { const v = digits(inp.value); inp.value = v ? fmt(v) : ''; };
  return inp;
}
function amountError(inp) {
  const err = el('p', { className: 'err', hidden: true, role: 'alert' }, 'Upiši iznos veći od nule.');
  inp.addEventListener('input', () => err.hidden = true);
  return err;
}
let backTo = { view: 'mesec', y: 0 };
function openSupplier(id) {
  backTo = { view, y: scrollY }; supForm = null;
  history.pushState({ sup: id }, ''); supId = id; view = 'dobavljac'; $('toast').hidden = true; render(); scrollTo(0, 0);
}
$('back').onclick = () => history.back();
// Radi i sa prevlačenjem unazad na telefonu.
addEventListener('popstate', e => {
  if (sheet.open) sheet.close();
  if (e.state?.sup) { supId = e.state.sup; view = 'dobavljac'; render(); scrollTo(0, 0); }
  else if (view === 'dobavljac') { go(backTo.view); scrollTo(0, backTo.y); }
});

function go(v) { if (history.state?.sup) history.replaceState(null, ''); view = v; render(); scrollTo(0, 0); }
const setMonth = m => { month = m; render(); };
$('prev').onclick = () => setMonth(month - 1);
$('next').onclick = () => setMonth(month + 1);
$('pick').onclick = () => open('Izaberi mesec', String(YEAR), el('div', { className: 'pick' }, ...M.map((n, i) => {
  const s = monthSum(i), b = el('button', { type: 'button', onclick: () => { sheet.close(); setMonth(i); } }, n, el('small', {}, s ? fmt(s) : '–'));
  if (i === month) b.setAttribute('aria-current', 'true');
  return b;
})));
$('tab-mesec').onclick = () => go('mesec');
$('tab-godina').onclick = () => go('godina');

/* ---------- izmene, sa vraćanjem ---------- */
let undoTimer;
function change(fn, msg) {
  const before = flatten(data);
  $('toast').hidden = true; // stari „Vrati“ ne sme da poništi novije unose
  fn();
  const after = flatten(data);
  save(); cloudPush(diff(before, after)); render();
  // „Vrati“ poništava samo ovu izmenu, pa ne dira ono što je u međuvremenu stiglo sa drugog telefona.
  if (msg) toast(msg, () => { const back = diff(after, before); data = unflatten(apply(flatten(data), back)); save(); cloudPush(back); render(); });
}
function toast(msg, undo) {
  const t = $('toast'), b = t.lastElementChild;
  t.firstElementChild.textContent = msg; b.hidden = !undo; t.hidden = false;
  b.onclick = () => { t.hidden = true; undo(); };
  clearTimeout(undoTimer); undoTimer = setTimeout(() => t.hidden = true, 7000);
}
function copyFixed() {
  change(() => items('fix').forEach(i => { const s = itemSum(month - 1, i.id); if (s) addEntry(month, i.id, s); }), 'Fiksni troškovi su prepisani');
}

/* ---------- prozor za unos ---------- */
const sheet = $('sheet');
function open(title, sub, ...body) {
  $('toast').hidden = true;
  $('sheet-title').textContent = title; $('sheet-sub').textContent = sub;
  $('sheet-body').replaceChildren(...body);
  if (!sheet.open) sheet.showModal();
  sheet.focus(); // da pregledač ne uokviri dugme „Zatvori“
}
sheet.addEventListener('close', () => stopMic());
$('sheet-close').onclick = () => sheet.close();
sheet.onclick = e => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) sheet.close(); } };

function openItem(id) {
  const it = data.items.find(i => i.id === id); if (!it) return sheet.close();
  const list = entries(month, id);
  const inp = moneyInput(), err = amountError(inp);
  const form = el('form', { onsubmit: e => {
    e.preventDefault(); const a = digits(inp.value);
    if (!a) { err.hidden = false; inp.focus(); return; }
    change(() => addEntry(month, id, a)); openItem(id);
  } }, el('label', { htmlFor: 'amount' }, 'Iznos (RSD)'),
    el('div', { className: 'line' }, inp, el('button', { className: 'primary' }, 'Dodaj')), err);
  const rows = list.map(x => el('div', { className: 'entry' }, el('b', {}, fmt(x.a)),
    el('span', {}, entered(x)),
    el('button', { type: 'button', className: 'danger', ariaLabel: `Obriši ${fmt(x.a)}`, onclick: () => {
      change(() => { data.e[mk(month)][id] = entries(month, id).filter(y => y.id !== x.id); }); openItem(id); } }, 'Obriši')));
  open(it.n, `${M[month]} ${YEAR}`, form,
    list.length ? el('div', { className: 'entries' }, ...rows, el('div', { className: 'sum' }, el('span', {}, 'Ukupno'), el('span', {}, fmt(itemSum(month, id))))) : '');
  inp.focus();
}

function openName(G, it) {
  const inp = el('input', { type: 'text', id: 'item-name', maxLength: 60, autocomplete: 'off', value: it ? it.n : '' });
  const err = el('p', { className: 'err', hidden: true, role: 'alert' });
  inp.oninput = () => err.hidden = true;
  const form = el('form', { onsubmit: e => {
    e.preventDefault(); const n = inp.value.trim().replace(/\s+/g, ' ');
    const dup = items(G.g).some(i => i.id !== it?.id && i.n.toLowerCase() === n.toLowerCase());
    if (!n || dup) { err.textContent = n ? 'Taj naziv već postoji.' : 'Upiši naziv.'; err.hidden = false; inp.focus(); return; }
    if (it) { change(() => { const x = data.items.find(i => i.id === it.id); if (x) x.n = n; }); sheet.close(); }
    else { const id = uid(); change(() => data.items.push({ id, g: G.g, n })); if (G.g === 'dob') { sheet.close(); openSupplier(id); } else openItem(id); }
  } }, el('label', { htmlFor: 'item-name' }, G.name), el('div', { className: 'line' }, inp, el('button', { className: 'primary' }, 'Sačuvaj')), err);
  open(it ? 'Promeni naziv' : G.add, it ? it.n : 'Ostaje na spisku za sve mesece', form);
  inp.focus();
}

function openDelete(it) {
  const s = yearSum(m => itemSum(m, it.id));
  open(`Ukloniti ${it.n}?`, s ? `Brišu se i svi uneti iznosi za 2027, ukupno ${fmt(s)} RSD.` : 'Nema unetih iznosa.',
    el('div', { className: 'tools' },
      el('button', { type: 'button', className: 'danger', onclick: () => { sheet.close(); change(() => {
        data.items = data.items.filter(i => i.id !== it.id); Object.values(data.e).forEach(m => delete m[it.id]); }, `Uklonjeno: ${it.n}`); } }, 'Ukloni'),
      el('button', { type: 'button', onclick: () => sheet.close() }, 'Odustani')));
}

// Prozor se podiže iznad tastature.
const vv = window.visualViewport;
if (vv) { const f = () => sheet.style.setProperty('--kb', (innerWidth < 700 ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0) + 'px'); vv.addEventListener('resize', f); vv.addEventListener('scroll', f); }

/* ---------- kopija i izvoz ---------- */
function stamp(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function csv() {
  const q = s => { s = String(s); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const line = (a, n, f) => [q(a), q(n), ...M.map((_, m) => f(m)), yearSum(f)].join(';');
  const rows = [['Vrsta', 'Naziv', ...M, 'Ukupno'].map(q).join(';')];
  for (const G of GROUPS) { items(G.g).forEach(i => rows.push(line(G.t, i.n, m => itemSum(m, i.id)))); rows.push(line(G.t, 'Zbir', m => groupSum(m, G.g))); }
  rows.push(line('Ukupno', '', monthSum));
  return '\uFEFF' + rows.join('\r\n');
}
async function give(name, text, type) {
  const f = new File([text], name, { type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = el('a', { href: URL.createObjectURL(f), download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
async function restore(f) {
  if (!f) return;
  try { const d = JSON.parse(await f.text()); if (!valid(d)) throw 0;
    const n = Object.values(d.e).flatMap(m => Object.values(m).flat()).length;
    open('Vratiti podatke iz kopije?', `U kopiji ima ${n} unosa`, el('p', { className: 'note' }, `Kopija zamenjuje sve što je sada u aplikaciji${account ? ', i na nalogu' : ''}.`),
      el('div', { className: 'tools' }, el('button', { type: 'button', className: 'danger', onclick: () => {
        sheet.close(); change(() => { data = clean(d); }, 'Podaci su vraćeni iz kopije'); setMeta({ t: Date.now(), dirty: false }); render(); } }, 'Zameni podatke'),
        el('button', { type: 'button', onclick: () => sheet.close() }, 'Odustani'))); }
  catch { toast('Ovaj fajl nije Azimut kopija. Izaberi fajl „azimut-kopija“.'); }
}

/* ---------- nalog ---------- */
// ACC: ovaj telefon je povezan sa nalogom. QUEUE: izmene koje još nisu predate bazi.
const ACC = 'azimut-nalog', QUEUE = 'azimut-red', SKIP = 'azimut-bez-prijave', MAIL = 'azimut-mejl';
let sync = null, ready = false, cloud = { server: false, pending: false };
let fresher = {}, again; // izmene sa ovog telefona koje baza još nije vratila
function cloudPush(ops) {
  if (!account || !Object.keys(ops).length) return;
  for (const k in ops) if (k[2] !== '_') fresher[k] = { v: ops[k], t: Date.now() };
  if (ready) return sync.push(ops, cloudError);
  writeJson(QUEUE, { ...readJson(QUEUE), ...ops });
}
function cloudError(e) {
  if (e.code === 'permission-denied') noAccess(); else toast('Izmena nije sačuvana na nalogu. Proveri internet i probaj ponovo.');
}
const hasLocal = () => Object.keys(flatten(data)).some(k => k[0] === 'e');
function setAccount(u) { account = u && { uid: u.uid, email: u.email }; writeJson(ACC, account); }

function gate(...body) {
  $('gate').hidden = !body.length; document.body.classList.toggle('gated', !!body.length);
  if (body.length && sheet.open) sheet.close();
  $('gate').replaceChildren(...(body.length ? [el('div', { className: 'wrap' }, el('img', { src: 'azimut-192.png', alt: '', width: 76, height: 76 }), ...body.filter(Boolean))] : []));
}
const LOGIN_ERR = { 'auth/invalid-email': 'Mejl nije dobro upisan.', 'auth/network-request-failed': 'Nema interneta. Proveri vezu i probaj ponovo.',
  'auth/too-many-requests': 'Previše pokušaja. Sačekaj nekoliko minuta.', 'auth/user-disabled': 'Ovaj nalog je isključen.',
  'auth/operation-not-allowed': 'U Firebase-u još nije uključena prijava Email/Password.', 'auth/configuration-not-found': 'U Firebase-u još nije uključena prijava Email/Password.' };
function showLogin(note) {
  const mail = el('input', { type: 'email', id: 'login-email', name: 'email', value: readJson(MAIL) || '', autocomplete: 'username', autocapitalize: 'none', spellcheck: false });
  const pass = el('input', { type: 'password', id: 'login-pass', name: 'password', autocomplete: 'current-password', autocapitalize: 'none', spellcheck: false });
  const see = el('button', { type: 'button', className: 'see', ariaLabel: 'Vidi lozinku', onclick: () => {
    const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; see.textContent = on ? 'Sakrij' : 'Vidi'; see.ariaLabel = on ? 'Sakrij lozinku' : 'Vidi lozinku'; pass.focus(); } }, 'Vidi');
  const msg = el('p', { className: 'err', role: 'alert' }, note || ''), btn = el('button', { className: 'primary' }, 'Prijavi se');
  const run = async f => { msg.textContent = ''; btn.disabled = true; try { await startSync(); await f(); } catch (e) { msg.textContent = LOGIN_ERR[e.code] || (e.code ? 'Mejl ili lozinka nisu tačni.' : 'Nema interneta. Proveri vezu i probaj ponovo.'); } btn.disabled = false; };
  gate(el('h1', {}, 'Azimut troškovi'),
    el('form', { noValidate: true, onsubmit: e => { e.preventDefault();
      if (!mail.value.trim() || !pass.value) { msg.textContent = 'Upiši mejl i lozinku.'; return; }
      pass.type = 'password'; see.textContent = 'Vidi'; see.ariaLabel = 'Vidi lozinku';
      run(async () => { await sync.login(mail.value.trim(), pass.value); writeJson(MAIL, mail.value.trim()); }); } },
      el('label', { htmlFor: mail.id }, 'Mejl'), mail, el('label', { htmlFor: pass.id }, 'Lozinka'), el('div', { className: 'secret' }, pass, see), msg, btn),
    el('button', { type: 'button', className: 'quiet', onclick: () => {
      if (!mail.value.trim()) { msg.textContent = 'Prvo upiši mejl, pa ponovo dodirni „Zaboravljena lozinka“.'; mail.focus(); return; }
      run(async () => { await sync.forgot(mail.value.trim()); msg.textContent = 'Ako nalog postoji, na mejl je stigao link za novu lozinku.'; }); } }, 'Zaboravljena lozinka'),
    !account && hasLocal() ? el('button', { type: 'button', className: 'quiet', onclick: () => { writeJson(SKIP, 1); gate(); render(); } }, 'Nastavi bez prijave, samo na ovom telefonu') : null);
}
function noAccess() {
  const id = who?.uid || account?.uid || ''; ready = false;
  gate(el('h1', {}, 'Nalog nema pristup'), el('p', {}, 'Prijava je uspela, ali ovaj nalog nije na spisku ljudi koji smeju da otvore podatke. Dodaj ovaj User UID u pravila baze:'),
    el('code', {}, id), el('div', { className: 'tools' },
      el('button', { type: 'button', onclick: e => navigator.clipboard.writeText(id).then(() => { e.target.textContent = 'Kopirano'; }, () => {}) }, 'Kopiraj UID'),
      el('button', { type: 'button', onclick: () => connect(who) }, 'Probaj ponovo'),
      el('button', { type: 'button', onclick: doLogout }, 'Odjavi se')));
}
let who = null, starting = null;
function startSync() {
  return starting ||= import('./sync.js').then(s => { sync = s; s.user(u => { who = u; if (u) connect(u); else if (!$('login-email') && (account || !$('gate').hidden)) showLogin(account ? 'Prijava je istekla. Prijavi se ponovo.' : ''); }); })
    .catch(e => { starting = null; throw e; });
}
function connect(u) {
  if (account && account.uid === u.uid) { ready = true; const q = readJson(QUEUE); if (q) { sync.push(q, cloudError); writeJson(QUEUE, null); } gate(); }
  else {
    const slow = el('div', { className: 'tools', hidden: true }, el('p', { className: 'note' }, 'Traje duže nego obično. Proveri internet.'),
      el('button', { type: 'button', onclick: () => location.reload() }, 'Probaj ponovo'), el('button', { type: 'button', onclick: doLogout }, 'Odjavi se'));
    gate(el('h1', {}, 'Učitavam podatke…'), slow); setTimeout(() => { slow.hidden = false; }, 8000);
  }
  let first = !account || account.uid !== u.uid;
  sync.watch((f, state) => {
    cloud = state; if ($('remind-state')) $('remind-state').textContent = remindText(); if ($('sync-status')) $('sync-status').textContent = syncText();
    if (first) { if (state.server) { first = false; join(u, f); } return; }
    if (!ready) return;
    if (document.querySelector('.item.drag')) { setTimeout(() => cloudIn(f), 1500); return; }
    cloudIn(f);
  }, e => e.code === 'permission-denied' ? noAccess() : toast('Veza sa nalogom je prekinuta. Zatvori i ponovo otvori aplikaciju.'));
}
// Prvi put na ovom telefonu: spaja ono što je već uneto sa onim što je na nalogu.
function join(u, f) {
  const mine = flatten(data), empty = !Object.keys(f).length;
  const finish = (ops, d) => { setAccount(u); ready = true; writeJson(SKIP, null); data = d; save(); cloudPush(ops); gate(); render(); };
  if (empty) return finish(mine, data);
  const map = {}, ops = {}; let n = 0, o = Object.keys(f).length;
  for (const k in mine) if (k[0] === 'i' && !f[k]) { const t = Object.keys(f).find(c => c[0] === 'i' && f[c].g === mine[k].g && f[c].n.toLowerCase() === mine[k].n.toLowerCase()); if (t) map[k.slice(2)] = t.slice(2); }
  for (const k in mine) if (k[0] === 'e' && !f[k]) {
    const i = mine[k].i, to = map[i] || i; if (!mine['i/' + i]) continue;
    ops[k] = { ...mine[k], i: to }; n++;
    if (!f['i/' + to]) ops['i/' + to] = { ...mine['i/' + i], o: o++ };
  }
  if (!n) return finish({}, unflatten(f));
  gate(el('h1', {}, 'Na ovom telefonu ima unosa kojih nema na nalogu'), el('p', {}, `Broj takvih unosa: ${n}. Šta da uradim sa njima?`),
    el('div', { className: 'tools' }, el('button', { type: 'button', className: 'primary', onclick: () => finish(ops, unflatten(apply(f, ops))) }, 'Dodaj ih na nalog'),
      el('button', { type: 'button', onclick: () => { writeJson('azimut-pre-naloga', data); finish({}, unflatten(f)); } }, 'Koristi samo podatke sa naloga')));
}
function cloudIn(f) {
  // Odgovor baze može da kasni za poslednjom izmenom; ona tada ne sme da nestane sa ekrana.
  const base = f; f = { ...f }; clearTimeout(again);
  for (const k in fresher) {
    const { v, t } = fresher[k];
    if (Date.now() - t > 3000 || (v ? same(v, f[k]) : !f[k])) delete fresher[k];
    else v ? f[k] = v : delete f[k];
  }
  if (Object.keys(fresher).length) again = setTimeout(() => cloudIn(base), 3100);
  if (!Object.keys(diff(flatten(data), f)).length) return false;
  data = unflatten(f); save();
  const act = document.activeElement; render(); if (act?.isConnected && act !== document.activeElement) act.focus({ preventScroll: true });
  return true;
}
async function doLogout() {
  try { await startSync(); } catch { sheet.close(); toast('Odjava nije uspela. Proveri internet i probaj ponovo.'); return; }
  const known = account; ready = false;
  if (known) { setAccount(null); writeJson(KEY, null); writeJson(QUEUE, null); }
  try { await sync.logout(); } finally { location.reload(); }
}
const waiting = () => cloud.pending || !!readJson(QUEUE);
const syncText = () => waiting() ? 'Ima izmena koje čekaju internet.' : cloud.server ? 'Sve je sačuvano na nalogu.' : 'Nema veze. Izmene se šalju kad se internet vrati.';
function openProfile() {
  if (!account) return open('Moj profil', 'Nisi prijavljen', el('p', { className: 'note' }, 'Podaci su samo na ovom telefonu. Prijavi se da budu sačuvani na internetu i isti na svim telefonima.'),
    el('div', { className: 'tools' }, el('button', { type: 'button', onclick: () => showLogin() }, 'Prijavi se')));
  const info = el('p', { className: 'note', role: 'status' });
  open('Moj profil', account.email, el('p', { id: 'sync-status', className: 'status' }, syncText()),
    el('div', { className: 'tools' },
      el('button', { type: 'button', onclick: async () => {
        info.textContent = 'Šaljem…';
        try { await startSync(); await sync.forgot(account.email); info.textContent = `Link za novu lozinku je poslat na ${account.email}. Ako ga nema, pogledaj i neželjenu poštu.`; }
        catch (e) { info.textContent = LOGIN_ERR[e.code] || 'Slanje nije uspelo. Proveri internet i probaj ponovo.'; }
      } }, 'Promeni lozinku'), info,
      el('button', { type: 'button', onclick: openReminder }, 'Podsetnik mejlom'),
      el('button', { type: 'button', className: 'danger', onclick: openLogout }, 'Odjavi se')));
}
/* ---------- podsetnik mejlom ---------- */
// Izbor stoji u bazi; mejl šalje skripta iz fascikle podsetnik/ na vlasnikovom Google nalogu.
const EVERY = [[7, 'Svake nedelje'], [14, 'Na dve nedelje'], [30, 'Jednom mesečno']];
const connected = () => Date.now() - (cloud.extra?._podsetnik_stanje?.radi || 0) < 3 * DAY;
function remindText() {
  const s = cloud.extra?._podsetnik_stanje;
  if (!s?.radi) return 'Slanje još nije povezano. Potrebno je samo jednom.';
  if (!connected()) return 'Slanje se nije javilo više od 3 dana. Poveži ga ponovo.';
  const last = cloud.extra['_poslato_' + account.uid]?.last;
  return last ? `Povezano. Poslednji mejl: ${showDate(last)}` : 'Slanje je povezano. Prvi mejl stiže sledećeg jutra.';
}
function openReminder() {
  if (!cloud.extra) return open('Podsetnik mejlom', '', el('p', { className: 'note' }, 'Podaci sa naloga još nisu učitani. Proveri internet i probaj ponovo.'));
  const mine = '_mejl_' + account.uid, p = cloud.extra[mine] || {}; // svako ko se prijavi ima svoj podsetnik
  const often = el('select', { id: 'remind-every' }, el('option', { value: '0' }, 'Isključeno'), ...EVERY.map(([v, t]) => el('option', { value: String(v) }, t)));
  often.value = p.on ? String(p.every) : p.every ? '0' : '7';
  open('Podsetnik mejlom', 'Šta nije plaćeno i koliki su troškovi', el('form', { onsubmit: e => {
    e.preventDefault(); const n = +often.value;
    cloudPush({ ['i/' + mine]: { on: !!n, every: n || p.every || 7, mail: account.email }, 'i/_podsetnik': null }); // drugo je zajednički podsetnik iz starije verzije
    if (n && !connected()) return openSetup();
    sheet.close(); toast(n ? 'Podsetnik je sačuvan' : 'Podsetnik je isključen');
  } }, el('div', { className: 'voice' },
    el('div', {}, el('label', { htmlFor: often.id }, 'Koliko često'), often), el('p', {}, 'Stiže na ', el('b', {}, account.email)),
    el('p', { id: 'remind-state', className: 'note' }, remindText()),
    el('button', { className: 'primary' }, 'Sačuvaj'), el('button', { type: 'button', className: 'quiet', onclick: openSetup }, 'Kako se povezuje slanje'))));
}
function openSetup() {
  // Kod se priprema unapred, jer telefon dozvoljava kopiranje samo odmah posle dodira.
  let text = ''; const b = el('button', { type: 'button', className: 'primary', disabled: true, onclick: () => navigator.clipboard.writeText(text).then(() => { b.textContent = 'Kopirano'; }, () => { b.textContent = 'Kopiranje nije uspelo'; }) }, 'Kopiraj kod');
  Promise.all([fetch('podsetnik/Kod.gs').then(r => r.ok ? r.text() : Promise.reject()), startSync()]).then(([t]) => {
    const k = sync.key(); if (!k) throw 0;
    text = t.replace("var KLJUC = '';", () => `var KLJUC = ${JSON.stringify(k)};`); b.disabled = false;
  }).catch(() => { b.textContent = 'Nema interneta. Zatvori i probaj ponovo.'; });
  open('Poveži slanje', 'Jednom za sve, može i sa telefona', el('div', { className: 'setup' },
    el('p', { className: 'note' }, 'Mejlove šalje mala besplatna skripta sa Gmail naloga koji ti izabereš. Svakome stižu na mejl kojim se prijavljuje u aplikaciju.'),
    el('ol', {},
      el('li', {}, 'Kopiraj kod:', el('div', { className: 'tools' }, b)),
      el('li', {}, 'U Safariju otvori ', el('a', { href: 'https://script.google.com/home/projects/create', target: '_blank', rel: 'noopener' }, 'script.google.com'), ' i prijavi se Gmail nalogom sa kog će mejlovi da se šalju.'),
      el('li', {}, 'Na telefonu u meniju pored adrese izaberi „Request Desktop Website“ i okreni telefon vodoravno.'),
      el('li', {}, 'Dodirni sam početak prvog reda, ispred reči „function“, zadrži prst i izaberi Paste. Ono što je tu već pisalo može da ostane ispod.'),
      el('li', {}, 'Gore dodirni disketu (Save), proveri da pored piše „ukljuci“, pa dodirni Run.'),
      el('li', {}, 'Dozvoli pristup: Review permissions → tvoj nalog → Allow. Ako piše da aplikacija nije proverena, to je zato što je skripta tvoja: Advanced → Go to…')),
    el('p', { className: 'note' }, 'Čim se pokrene, stiže prvi mejl. Sledeći stižu ujutru, po izabranom rasporedu.'),
    el('p', { className: 'note' }, 'Kod nikome ne šalji, jer otvara podatke aplikacije. Ako promeniš lozinku, kopiraj ga i nalepi ponovo.'),
    el('div', { className: 'tools' }, el('button', { type: 'button', onclick: openReminder }, 'Nazad na podsetnik'))));
}
function openLogout() {
  open('Odjaviti se?', account.email,
    el('p', { className: waiting() ? 'err' : 'note' }, waiting() ? 'Neke izmene još nisu poslate i odjavom bi se izgubile. Sačekaj internet, pa se onda odjavi.' : 'Podaci ostaju na nalogu, a brišu se sa ovog telefona.'),
    el('div', { className: 'tools' }, el('button', { type: 'button', className: 'danger', onclick: doLogout }, 'Odjavi se'), el('button', { type: 'button', onclick: openProfile }, 'Odustani')));
}
$('profile').onclick = openProfile;

addEventListener('storage', e => { if (e.key === ACC) return location.reload();
 if (e.key === KEY) { data = load(); render(); } });
if (history.state?.sup) { supId = history.state.sup; view = 'dobavljac'; }
render();
if (self === top) { navigator.storage?.persist?.(); navigator.serviceWorker?.register('sw.js').catch(() => {}); }
if (account) startSync().catch(() => {}); // bez interneta radi sa poslednjim podacima
else if (!(readJson(SKIP) && hasLocal())) { // dok se ne proveri da li je telefon već prijavljen, ne prikazuje formu
  gate(el('h1', {}, 'Azimut troškovi'), el('p', { role: 'status' }, 'Otvaram…'));
  startSync().catch(() => showLogin());
}
}
