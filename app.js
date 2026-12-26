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

const ICONS = { edit: 'M4 20l1-4.5L16.5 4a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19 4 20zM14.5 6l3.5 3.5', x: 'M6 6l12 12M18 6L6 18' };
function iconBtn(icon, label, onclick) {
  const b = el('button', { type: 'button', className: `icon ${icon}`, ariaLabel: label, onclick });
  b.innerHTML = `<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
  return b;
}

/* ---------- podaci ---------- */
// { v, items:[{id,g,n}], e:{ '2027-01': { itemId:[{id,a,d}] } } }
function fresh() {
  const it = (g, ...ns) => ns.map((n, i) => ({ id: g + i, g, n }));
  return { v: 1, items: [...it('fix', 'Zakup', 'Plate', 'Knjigovođa', 'Internet i telefon'), ...it('var', 'Struja', 'Voda i komunalije', 'Popravke', 'Ostalo')], e: {} };
}
function valid(d) {
  return d && Array.isArray(d.items) && d.items.every(i => i && typeof i.id === 'string' && typeof i.n === 'string' && GROUPS.some(x => x.g === i.g))
    && d.e && typeof d.e === 'object' && Object.values(d.e).every(m => m && typeof m === 'object' && Object.values(m).every(l => Array.isArray(l) && l.every(x => x && Number.isFinite(x.a))));
}
function load() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (valid(d)) return d; } catch {} return fresh(); }
let data = load(), saveFailed = false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); saveFailed = false; } catch { saveFailed = true; } }

const entries = (m, id) => data.e[mk(m)]?.[id] || [];
const itemSum = (m, id) => entries(m, id).reduce((s, x) => s + x.a, 0);
const items = g => data.items.filter(i => i.g === g);
const groupSum = (m, g) => items(g).reduce((s, i) => s + itemSum(m, i.id), 0);
const monthSum = m => GROUPS.reduce((s, x) => s + groupSum(m, x.g), 0);
const yearSum = f => M.reduce((s, _, m) => s + f(m), 0);
function addEntry(m, id, a) {
  ((data.e[mk(m)] ||= {})[id] ||= []).push({ id: uid(), a, d: Date.now() });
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
  $('total-label').textContent = y ? 'Ukupno u 2027.' : `Ukupno, ${M[month].toLowerCase()}`;
  $('total').replaceChildren(fmt(y ? yearSum(monthSum) : monthSum(month)), el('small', {}, 'RSD'));
  [...$('months').children].forEach((b, i) => b.setAttribute('aria-current', i === month));
  $('main').replaceChildren(...warning(), ...(y ? yearView() : monthView()));
}

function monthView() {
  return GROUPS.map(G => {
    const list = items(G.g), prev = month - 1;
    const canCopy = G.g === 'fix' && month > 0 && !groupSum(month, 'fix') && groupSum(prev, 'fix') > 0;
    return el('section', {},
      el('div', { className: 'sh' }, el('h2', {}, G.t), el('b', {}, fmt(groupSum(month, G.g)))),
      list.length ? null : el('p', { className: 'empty' }, G.empty),
      canCopy ? el('button', { type: 'button', className: 'copy', onclick: copyFixed }, `Prepiši iznose za ${M[prev].toLowerCase()} (${fmt(groupSum(prev, 'fix'))})`) : null,
      ...list.map(i => {
        const n = entries(month, i.id).length;
        return el('div', { className: 'item' },
          el('button', { type: 'button', className: 'row', onclick: () => G.g === 'dob' ? openSupplier(i.id) : openItem(i.id) },
            el('span', {}, i.n), n ? el('span', { className: 'amt' }, fmt(itemSum(month, i.id))) : el('span', { className: 'none' }, 'Upiši')),
          iconBtn('edit', `Promeni naziv: ${i.n}`, () => openName(G, i)),
          iconBtn('x', `Ukloni: ${i.n}`, () => openDelete(i)));
      }),
      el('button', { type: 'button', className: 'add', onclick: () => openName(G) }, `+ ${G.add}`));
  });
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
  const out = [el('section', {}, el('h2', {}, 'Po mesecima'), table)];
  out.push(el('section', {}, el('div', { className: 'sh' }, el('h2', {}, 'Dobavljači za celu godinu')),
    ...(tops.length ? tops.map(x => { const i = el('i'); i.style.width = `${Math.max(1, x.s / tops[0].s * 100)}%`; return el('button', { type: 'button', className: 'bar', onclick: () => openSupplier(x.id) }, el('span', {}, el('span', {}, x.n), el('b', {}, fmt(x.s))), i); })
      : [el('p', { className: 'empty' }, 'Ovde će stajati koliko si ukupno poručio od svakog dobavljača.')])));
  if (self === top) { // preuzimanje fajlova ne radi unutar okvira
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'restore-file', onchange: e => { restore(e.target.files[0]); e.target.value = ''; } });
    out.push(el('section', {}, el('div', { className: 'sh' }, el('h2', {}, 'Rezervna kopija')),
      el('p', { className: 'note' }, 'Podaci stoje samo na ovom telefonu. Sačuvaj kopiju jednom mesečno, da ih ne izgubiš ako promeniš telefon.'),
      el('div', { className: 'tools' },
        el('button', { type: 'button', onclick: () => give(`azimut-kopija-${stamp()}.json`, JSON.stringify(data), 'application/json') }, 'Sačuvaj kopiju'),
        el('button', { type: 'button', onclick: () => give(`azimut-${YEAR}.csv`, csv(), 'text/csv') }, 'Izvezi tabelu za Excel'),
        el('button', { type: 'button', onclick: () => file.click() }, 'Vrati iz kopije'), file)));
  }
  return out;
}

// Stranica dobavljača: unos i sve porudžbine u godini, najnoviji mesec prvi.
function supplierView(it) {
  const inp = moneyInput(), err = amountError(inp);
  const sel = el('select', { id: 'entry-month', ariaLabel: 'Mesec', onchange: () => { month = +sel.value; } }, ...M.map((n, i) => el('option', { value: i }, n)));
  sel.value = month;
  const form = el('form', { onsubmit: e => {
    e.preventDefault(); const a = digits(inp.value);
    if (!a) { err.hidden = false; inp.focus(); return; }
    change(() => addEntry(month, it.id, a), `Dodato ${fmt(a)} za ${M[month].toLowerCase()}`);
  } }, el('label', { htmlFor: 'amount' }, 'Nova porudžbina (RSD)'), el('div', { className: 'stackline' }, inp, sel, el('button', { className: 'primary' }, 'Dodaj')), err);
  let last = month; M.forEach((_, m) => { if (m > last && entries(m, it.id).length) last = m; });
  const table = el('table', { className: 'hist' });
  for (let m = last; m >= 0; m--) {
    const list = entries(m, it.id);
    table.append(el('tbody', {},
      el('tr', {}, el('th', { scope: 'rowgroup' }, M[m]), el('td', { className: 'm' }, list.length ? fmt(itemSum(m, it.id)) : '–'), el('td')),
      ...[...list].reverse().map(x => el('tr', {}, el('td', { className: 'd' }, entered(x)), el('td', {}, fmt(x.a)),
        el('td', {}, iconBtn('x', `Obriši ${fmt(x.a)}, ${M[m].toLowerCase()}`, () =>
          change(() => { data.e[mk(m)][it.id] = list.filter(y => y !== x); }, `Obrisano ${fmt(x.a)}`)))))));
  }
  return [form, el('section', {}, el('div', { className: 'sh' }, el('h2', {}, 'Sve porudžbine')), table)];
}
const entered = x => { if (!x.d) return ''; const d = new Date(x.d); return `uneto ${d.getDate()}. ${d.getMonth() + 1}.`; };
function moneyInput() {
  const inp = el('input', { type: 'text', id: 'amount', className: 'money', inputMode: 'numeric', autocomplete: 'off', placeholder: '0' });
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
  backTo = { view, y: scrollY };
  history.pushState({ sup: id }, ''); supId = id; view = 'dobavljac'; $('toast').hidden = true; render(); scrollTo(0, 0);
}
$('back').onclick = () => history.back();
// Radi i sa prevlačenjem unazad na telefonu.
addEventListener('popstate', e => {
  if (sheet.open) sheet.close();
  if (e.state?.sup) { supId = e.state.sup; view = 'dobavljac'; render(); scrollTo(0, 0); }
  else if (view === 'dobavljac') { go(backTo.view); scrollTo(0, backTo.y); }
});

function go(v) { if (history.state?.sup) history.replaceState(null, ''); view = v; render(); scrollTo(0, 0); if (v === 'mesec') center(); }
function center(smooth) {
  const box = $('months'), b = box.children[month];
  box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto' });
}
M.forEach((n, i) => $('months').append(el('button', { type: 'button', onclick: () => { month = i; render(); center(true); } }, n)));
$('tab-mesec').onclick = () => go('mesec');
$('tab-godina').onclick = () => go('godina');

/* ---------- izmene, sa vraćanjem ---------- */
let undoTimer;
function change(fn, msg) {
  const before = JSON.stringify(data);
  $('toast').hidden = true; // stari „Vrati“ ne sme da poništi novije unose
  fn(); save(); render();
  if (msg) toast(msg, () => { data = JSON.parse(before); save(); render(); });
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
}
$('sheet-close').onclick = () => sheet.close();
sheet.onclick = e => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) sheet.close(); } };

function openItem(id) {
  const it = data.items.find(i => i.id === id), list = entries(month, id);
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
      change(() => { data.e[mk(month)][id] = list.filter(y => y !== x); }); openItem(id); } }, 'Obriši')));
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
    const dup = items(G.g).some(i => i !== it && i.n.toLowerCase() === n.toLowerCase());
    if (!n || dup) { err.textContent = n ? 'Taj naziv već postoji.' : 'Upiši naziv.'; err.hidden = false; inp.focus(); return; }
    if (it) { change(() => it.n = n); sheet.close(); }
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
function stamp() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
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
    try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = el('a', { href: URL.createObjectURL(f), download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function restore(f) {
  if (!f) return;
  try { const d = JSON.parse(await f.text()); if (!valid(d)) throw 0; change(() => data = d, 'Podaci su vraćeni iz kopije'); }
  catch { toast('Ovaj fajl nije Azimut kopija. Izaberi fajl „azimut-kopija“.'); }
}

addEventListener('storage', e => { if (e.key === KEY) { data = load(); render(); } });
if (history.state?.sup) { supId = history.state.sup; view = 'dobavljac'; }
render(); center(); document.fonts?.ready.then(() => center());
if (self === top) { navigator.storage?.persist?.(); navigator.serviceWorker?.register('sw.js').catch(() => {}); }
}
