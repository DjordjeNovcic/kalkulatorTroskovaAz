// Čitanje iznosa i datuma sa slike računa. Sve se radi u telefonu, slika se nigde ne šalje.
const DIR = new URL('ocr-1/', import.meta.url).href;
const loaded = {};
const script = f => loaded[f] ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = DIR + f; s.onload = ok;
  s.onerror = () => { delete loaded[f]; s.remove(); no(new Error('load')); }; document.head.append(s);
});

/* ---------- tekst ---------- */
const CYR = { а:'a',б:'b',в:'v',г:'g',д:'d',ђ:'dj',е:'e',ж:'z',з:'z',и:'i',ј:'j',к:'k',л:'l',љ:'lj',м:'m',н:'n',њ:'nj',о:'o',п:'p',р:'r',с:'s',т:'t',ћ:'c',у:'u',ф:'f',х:'h',ц:'c',ч:'c',џ:'dz',ш:'s' };
const plain = s => s.toLowerCase().replace(/[а-џ]/g, c => CYR[c] ?? c).replace(/đ/g, 'dj').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const DATE = /(?<!\d)(\d{1,2})\s?[.\/-]\s?(\d{1,2})\s?[.\/-]\s?(20\d{2}|\d{2})(?!\d)|(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/g;

function amountsIn(line, total) {
  line = line.replace(DATE, ' ').replace(/\d+(?:[.,]\d+)?\s?%/g, ' ');
  const out = [], num = s => +s.replace(/\D/g, '');
  if (total) line = line.replace(/(?<![\d.,])(\d{1,3})((?: \d{3})+)(?=[.,]\d{2}(?!\d))/g, (_, a, b) => a + b.replace(/ /g, ''));
  for (const m of line.matchAll(/(?<![\d.,])(\d{1,3}(?:[.,]\s?\d{3})+|\d+)[.,]\s?(\d{2})(?![\d])/g)) out.push(num(m[1]) + m[2] / 100);
  if (total && !out.length) for (const m of line.matchAll(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?![\d,])/g)) out.push(num(m[0]));
  return out.filter(a => a >= 1 && a < 1e9);
}
function rank(t) {
  if (/bez pdv|osnovic|popust|rabat|ukup\w*\s+(iznos\s+)?(pdv|porez)|iznos pdv/.test(t)) return 0;
  if (/za (uplatu|placanj|naplatu)|ukup\w* za|(ukup\w*|iznos) sa pdv|ukupan iznos|total due/.test(t)) return 3;
  if (/ukup|svega|\btotal\b|iznos racuna/.test(t)) return 2;
  return 0;
}
export function parseText(text) {
  const lines = text.split('\n').map(plain).filter(l => l.trim());
  const all = [], best = [];
  lines.forEach((l, i) => {
    const r = rank(l), here = amountsIn(l, r > 0);
    all.push(...here);
    const a = here.length || !r || !lines[i + 1] || rank(lines[i + 1]) ? here : amountsIn(lines[i + 1], true);
    if (r && a.length) best.push({ r, a: Math.max(...a) });
  });
  best.sort((x, y) => y.r - x.r || y.a - x.a);
  const amounts = [...new Set([...best.map(x => x.a), ...all.sort((x, y) => y - x)].map(Math.round))].slice(0, 5);
  let date = null, due = null, top = -9;
  for (const [i, l] of lines.entries()) {
    let from = 0;
    for (const m of l.matchAll(DATE)) {
      const [y, mo, d] = m[4] ? [+m[4], +m[5], +m[6]] : [m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]];
      const ctx = l.slice(from, m.index).trim() || lines[i - 1] || ''; from = m.index + m[0].length;
      const t = new Date(y, mo - 1, d); if (t.getMonth() !== mo - 1 || t.getDate() !== d || y < 2020 || y > 2040) continue;
      const s = (/datum/.test(ctx) ? 2 : 0) + (/izda|promet|racun|faktur|otprem|isporu/.test(ctx) ? 1 : 0) - (/valut|rok|dospe|uplat|placanj/.test(ctx) ? 4 : 0);
      if (!due && /valut|rok|dospe/.test(ctx)) { due = iso(y, mo, d); continue; }
      if (s > top) { top = s; date = iso(y, mo, d); }
    }
  }
  return { amounts, date, due, sure: best.length > 0 };
}
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/* ---------- QR kod: fiskalni račun ili NBS IPS ---------- */
export function parseQr(q) {
  if (/^K:PR\|/.test(q)) {
    const m = q.match(/\|I:RSD(\d+)(?:,(\d*))?/);
    return m && +m[1] ? { amounts: [Math.round(+`${m[1]}.${m[2] || 0}`)], date: null, sure: true } : null;
  }
  try {
    const u = new URL(q); if (!/(^|\.)purs\.gov\.rs$/.test(u.hostname)) return null;
    // iznos: bajtovi 25-32 (little endian, ×10000); vreme: 33-40 (big endian, ms)
    const b = Uint8Array.from(atob(u.searchParams.get('vl').replace(/ /g, '+')), c => c.charCodeAt(0)), v = new DataView(b.buffer);
    const a = Number(v.getBigUint64(25, true)) / 10000, t = new Date(Number(v.getBigUint64(33, false)));
    if (!(a >= 1 && a < 1e9) || !(t.getFullYear() >= 2020 && t.getFullYear() <= 2040)) return null;
    return { amounts: [Math.round(a)], date: iso(t.getFullYear(), t.getMonth() + 1, t.getDate()), sure: true };
  } catch { return null; }
}
async function readQr(blob) {
  await script('zxing.js');
  ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => DIR + f } });
  for (const r of await ZXingWASM.readBarcodes(blob, { formats: ['QRCode'], tryHarder: true })) { const p = r.isValid && parseQr(r.text); if (p) return p; }
  return null;
}

/* ---------- slika ---------- */
async function picture(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(2.5, 2200 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
// Uklanja senke: svaka tačka se deli osvetljenjem papira oko nje.
function flatten(c) {
  const w = c.width, h = c.height, s = document.createElement('canvas'); s.width = Math.ceil(w / 40); s.height = Math.ceil(h / 40);
  const sg = s.getContext('2d', { willReadFrequently: true }), g = c.getContext('2d'), px = g.getImageData(0, 0, w, h), d = px.data, B = 40, bw = s.width, bh = s.height;
  const light = new Uint8Array(bw * bh), hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) d[i] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    hist.fill(0); let n = 0;
    for (let y = by * B; y < Math.min(h, by * B + B); y += 2) for (let x = bx * B; x < Math.min(w, bx * B + B); x += 2) { hist[d[(y * w + x) * 4]]++; n++; }
    let v = 255, left = n * .15; while (v > 0 && (left -= hist[v]) > 0) v--;
    light[by * bw + bx] = v;
  }
  const im = sg.createImageData(bw, bh); light.forEach((v, i) => { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }); sg.putImageData(im, 0, 0);
  const big = document.createElement('canvas'); big.width = w; big.height = h; const bg = big.getContext('2d', { willReadFrequently: true }); bg.imageSmoothingQuality = 'high'; bg.drawImage(s, 0, 0, w, h);
  const l = bg.getImageData(0, 0, w, h).data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(255, d[i] * 245 / Math.max(40, l[i]));
  g.putImageData(px, 0, 0); return c;
}

export async function scan(file, status) {
  status('Otvaram sliku…');
  const c = await picture(file).catch(() => { throw new Error('image'); });
  const thumb = document.createElement('canvas'), k = 640 / Math.max(c.width, c.height); thumb.width = c.width * k; thumb.height = c.height * k;
  thumb.getContext('2d').drawImage(c, 0, 0, thumb.width, thumb.height);
  status('Tražim QR kod…');
  const qr = await readQr(file).catch(() => null);
  if (qr?.date) return { ...qr, thumb };
  status('Pripremam čitanje… prvi put traje malo duže');
  await script('tesseract.min.js');
  let worker;
  try {
    worker = await Tesseract.createWorker(['srp_latn', 'srp'], 1, {
      workerPath: DIR + 'worker.min.js', corePath: DIR, langPath: DIR.slice(0, -1), workerBlobURL: false,
      logger: m => m.status === 'recognizing text' && status(`Čitam račun… ${Math.round(m.progress * 100)}%`) });
    await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '0' });
    const { data } = await worker.recognize(flatten(c));
    const t = parseText(data.text);
    return { ...t, ...(qr && { amounts: [...new Set([...qr.amounts, ...t.amounts])], sure: true }), text: data.text, thumb };
  } finally { await worker?.terminate(); }
}
