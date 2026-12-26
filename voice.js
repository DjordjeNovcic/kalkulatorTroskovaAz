// Razume rečenice kao „Mlekara osamnaest hiljada, plaćeno, juče“. Radi u telefonu, bez interneta.
const CYR = { а:'a',б:'b',в:'v',г:'g',д:'d',ђ:'dj',е:'e',ж:'z',з:'z',и:'i',ј:'j',к:'k',л:'l',љ:'lj',м:'m',н:'n',њ:'nj',о:'o',п:'p',р:'r',с:'s',т:'t',ћ:'c',у:'u',ф:'f',х:'h',ц:'c',ч:'c',џ:'dz',ш:'s' };
export const plain = s => s.toLowerCase().replace(/[а-џ]/g, c => CYR[c] ?? c).replace(/đ/g, 'dj').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* ---------- brojevi ---------- */
const ONES = { jedan:1,jedna:1,jednu:1,dva:2,dve:2,dvije:2,tri:3,cetiri:4,pet:5,sest:6,sedam:7,osam:8,devet:9,deset:10,jedanaest:11,dvanaest:12,trinaest:13,cetrnaest:14,petnaest:15,sesnaest:16,sedamnaest:17,osamnaest:18,devetnaest:19 };
const TENS = { dvadeset:20,trideset:30,cetrdeset:40,pedeset:50,sezdeset:60,sedamdeset:70,osamdeset:80,devedeset:90 };
const HUND = { sto:100,stotinu:100,stotina:100,dvesta:200,dvesto:200,dvjesta:200,dvjesto:200,trista:300,tristo:300,cetiristo:400,petsto:500,seststo:600,sesto:600,sedamsto:700,osamsto:800,devetsto:900 };
const WORD = { ...ONES, ...TENS, ...HUND };
function word(t) {
  if (t in WORD) return WORD[t];
  for (const k in TENS) if (t.startsWith(k)) { const r = t.slice(k.length).replace(/^i/, ''); if (ONES[r] < 10) return TENS[k] + ONES[r]; }
  return null;
}
const scale = t => /^(hiljad\w*|hilj|tisuc\w*|som|soma|somova|somica)$/.test(t) ? 1e3 : /^(milion\w*|milijun\w*|mil)$/.test(t) ? 1e6 : 0;
function digit(t) {
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return +t.replace(/\./g, '').replace(',', '.');
  if (/^\d{1,3}(,\d{3})+$/.test(t)) return +t.replace(/,/g, '');
  return /^\d+([.,]\d{1,2})?$/.test(t) ? +t.replace(',', '.') : null;
}
function amount(tokens) {
  const found = []; let total = 0, cur = 0, last = 0, on = false, half = false;
  const end = () => { if (on) { let v = total + cur; if (half && !last) v *= 1000; if (v >= 1) found.push(Math.round(v)); } total = cur = last = 0; on = half = false; };
  tokens.forEach((t, i) => {
    const s = scale(t), d = digit(t), v = d ?? word(t);
    if (s) {
      if (on && last && s >= last && !cur) end();
      total += (cur || 1) * s; cur = 0; last = s; on = true;
    } else if (v != null) {
      if (/^\d{3}$/.test(t) && on && cur && cur < 1000 && /^\d{1,3}$/.test(tokens[i - 1])) cur = cur * 1000 + v; // „18 500“
      else if (on && cur && cur < 100 && !last && v >= 100 && v < 1000 && v % 100 === 0) { total += cur * 1000; cur = v; last = 1000; } // „osamnaest petsto“
      else if (d != null && on && cur) { end(); cur = v; }
      else cur += v;
      on = true;
    } else if (t === 'po' && on) { half = true; if (last && !cur) total += last / 2; else cur += .5; } // „dve i po hiljade“, „milion i po“
    else if (t === 'pola' && scale(tokens[i + 1] || '')) { end(); cur = .5; on = true; }
    else if (t !== 'i') end();
  });
  end();
  return found.length ? Math.max(...found) : 0;
}

/* ---------- datumi ---------- */
const MON = ['januar','februar','mart','april','maj','jun','jul','avgust','septemb','oktob','novemb','decemb'];
const ORD = { prv:1,drug:2,trec:3,cetvrt:4,pet:5,sest:6,sedm:7,osm:8,devet:9,deset:10,jedanaest:11,dvanaest:12,trinaest:13,cetrnaest:14,petnaest:15,sesnaest:16,sedamnaest:17,osamnaest:18,devetnaest:19,dvadeset:20,trideset:30 };
const DAYS = ['nedelj','ponedelj','utor','sred','cetvrt','pet','subot'];
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const month = t => t ? MON.findIndex(m => t.startsWith(m) && t.length <= m.length + 3) : -1;
function ordinal(t) { const m = /^([a-z]+?)(og|eg|i|a|om|em)$/.exec(t || ''); return m && ORD[m[1]] || 0; }
function make(y, m, d) { const x = new Date(y, m, d); return x.getMonth() === m && x.getDate() === d ? iso(x) : null; }
// Vraća datum i reči koje su ostale. ahead: za rok se gleda unapred.
function date(tokens, now, year, ahead) {
  const cut = (i, n, v) => v && { v, rest: [...tokens.slice(0, i), ...tokens.slice(i + n)] };
  const move = n => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i], num = /^(\d{1,2})[.\/](\d{1,2})(?:[.\/](\d{4}|\d{2})?)?$/.exec(t); let r = null;
    if (num) { const y = num[3] ? (num[3].length === 2 ? 2000 : 0) + +num[3] : year; r = cut(i, 1, make(y, num[2] - 1, +num[1])); }
    else if (month(t) >= 0 && i) {
      const p = tokens[i - 1], pp = tokens[i - 2]; let d = /^\d{1,2}$/.test(p) ? +p : ordinal(p) || word(p) || 0, n = 2;
      if (ordinal(p) && ordinal(p) < 10 && (TENS[pp] === 20 || TENS[pp] === 30)) { d += TENS[pp]; n = 3; }
      const y = /^20\d\d$/.test(tokens[i + 1] || '') ? 1 : 0;
      if (d) r = cut(i - n + 1, n + y, make(y ? +tokens[i + 1] : year, month(t), d));
    } else if (t === 'danas') r = cut(i, 1, move(0));
    else if (t === 'juce' || t === 'jucer') r = cut(i, 1, move(-1));
    else if (t === 'prekjuce' || t === 'prekjucer') r = cut(i, 1, move(-2));
    else if (ahead && t === 'sutra') r = cut(i, 1, move(1));
    else if (ahead && /^dan(a|i)?$/.test(t) && i) { const n = digit(tokens[i - 1]) ?? word(tokens[i - 1]); if (n) r = cut(tokens[i - 2] === 'za' ? i - 2 : i - 1, tokens[i - 2] === 'za' ? 3 : 2, move(n)); }
    else if (t === 'u' && tokens[i + 1]) {
      const k = DAYS.findIndex(d => tokens[i + 1].startsWith(d) && /^(nedelj[aeu]|ponedelj\w+|utorak|sred[aeu]|cetvrtak|petak|subot[aeu])$/.test(tokens[i + 1]));
      if (k >= 0) { const back = (now.getDay() - k + 7) % 7; r = cut(i, 2, move(ahead ? (7 - back) % 7 || 7 : -back)); }
    }
    if (r) return r;
  }
  return { v: null, rest: tokens };
}

/* ---------- naziv ---------- */
const sound = s => s.replace(/x/g, 'ks').replace(/[cq]/g, 'k').replace(/y/g, 'i').replace(/w/g, 'v').replace(/(.)\1/g, '$1'); // „koka kola“ = „Coca-Cola“
function near(a, b) { // reč izgovorena u drugom padežu ili malo pogrešno zapisana
  if (a === b) return 1;
  a = sound(a); b = sound(b);
  if (a === b) return .95;
  let p = 0; while (p < a.length && a[p] === b[p]) p++;
  const short = Math.min(a.length, b.length), long = Math.max(a.length, b.length);
  if (p >= 3 && p >= short - 2 && long - p <= 3) return .85;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return long >= 5 && row[b.length] <= Math.floor(long / 5) ? .75 : 0;
}
const STOP = new Set(['i','u','na','za','od','do','doo','d','o','sa','je']);
function match(tokens, items) {
  let best = null, top = .5;
  for (const it of items) {
    const w = plain(it.n).split(/[^a-z0-9]+/).filter(x => x && !STOP.has(x)); if (!w.length) continue;
    const s = w.map(x => Math.max(0, ...tokens.map(t => near(t, x)))), hit = s.filter(Boolean).length;
    const score = s.reduce((a, b) => a + b, 0) / w.length * .5 + (hit ? Math.max(...s) * .5 : 0);
    if (hit && score > top) { top = score; best = it.id; }
  }
  return best;
}

export function parseVoice(text, items, year, now = new Date()) {
  let t = plain(text).replace(/(\d{1,2})\.\s+(\d{1,2})\.(?!\d)/g, '$1.$2.').replace(/(\d)\.(?=\s+[a-z])/g, '$1').replace(/[^a-z0-9.,\/\s]/g, ' ')
    .split(/\s+/).map(x => x.replace(/^[.,]+|,+$/g, '')).map(x => /^\d{1,2}\.\d{1,2}\.$/.test(x) ? x : x.replace(/\.+$/, '')).filter(Boolean);
  const joined = ` ${t.join(' ')} `;
  const no = /\b(nije|nisam|nismo|nisu) (\w+ )?plac|\b(nije|nisam|nismo) platil?|\bneplac/.test(joined), yes = /\bplacen|\bplatil?[aio]?o?\b|\bplaceno/.test(joined);
  let due = null; const k = t.findIndex(x => /^rok(om)?$/.test(x));
  if (k >= 0) { const r = date(t.slice(k + 1), now, year, true); if (r.v) { due = r.v; t = [...t.slice(0, k), ...r.rest]; } }
  const on = date(t, now, year, false); t = on.rest;
  const words = t.filter(x => !/^(din|dinar\w*|rsd|plac\w*|plati\w*|nije|nisam)$/.test(x));
  return { item: match(words, items), amount: amount(words), on: on.v, due, paid: yes && !no };
}
