// Azimut: podsetnik mejlom. Radi na tvom Google nalogu (script.google.com), bez lozinki u kodu.
// Koliko često i na koji mejl bira se u aplikaciji: Moj profil → Podsetnik mejlom.
// Jednom pokreni funkciju „ukljuci“. Posle toga se provera radi sama, svakog jutra.
var PROJEKAT = 'azimut-troskovi';
var ADRESA = 'https://djordjenovcic.github.io/kalkulatorTroskovaAz/';
var BAZA = 'https://firestore.googleapis.com/v1/projects/' + PROJEKAT + '/databases/(default)/documents/kafici/azimut/';
var ZONA = 'Europe/Belgrade';

function ukljuci() {
  var p = citaj('stavke/_podsetnik'); // prvo provera da baza može da se pročita
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'svakoJutro') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('svakoJutro').timeBased().everyDays(1).atHour(8).inTimezone(ZONA).create();
  if (p && p.on) posalji(p, danas()); else upisi({ radi: Date.now() });
  Logger.log(p && p.on ? 'Gotovo. Prvi podsetnik je poslat na ' + p.mail : 'Povezano. Sada u aplikaciji uključi podsetnik: Moj profil → Podsetnik mejlom.');
}
function svakoJutro() {
  var p = citaj('stavke/_podsetnik'), s = citaj('stavke/_podsetnik_stanje') || {}, d = danas();
  if (p && p.on && (!s.last || sledeci(s.last, p.every) <= d)) posalji(p, d); else upisi({ radi: Date.now() });
}

function danas() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'); }
function sledeci(dan, koliko) { // 7 i 14 su dani, 30 znači isti datum sledećeg meseca
  var a = dan.split('-').map(Number), d;
  if (koliko === 30) { var kraj = new Date(Date.UTC(a[0], a[1] + 1, 0)).getUTCDate(); d = new Date(Date.UTC(a[0], a[1], Math.min(a[2], kraj))); }
  else d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + koliko));
  return d.toISOString().slice(0, 10);
}
function rsd(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' RSD'; }
function cist(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function posalji(p, d) {
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(p.mail || '')) throw new Error('Mejl za podsetnik nije dobro upisan u aplikaciji.');
  var m = sastavi(sve('stavke'), sve('unosi'), d);
  MailApp.sendEmail({ to: p.mail, subject: m.naslov, body: m.tekst, htmlBody: m.html, name: 'Azimut troškovi' });
  upisi({ radi: Date.now(), last: d });
}
function sastavi(stavke, unosi, d) {
  var ime = {}, vrsta = {}, zbir = { dob: 0, fix: 0, 'var': 0 }, mesec = d.slice(0, 7);
  stavke.forEach(function (s) { ime[s.id] = s.n; vrsta[s.id] = s.g; });
  unosi = unosi.filter(function (x) { return vrsta[x.i] && x.a > 0; });
  unosi.forEach(function (x) { if (x.m === mesec) zbir[vrsta[x.i]] += x.a; });
  var dug = unosi.filter(function (x) { return vrsta[x.i] === 'dob' && !x.paid; });
  var po = {}, ukupno = 0; dug.forEach(function (x) { po[x.i] = (po[x.i] || 0) + x.a; ukupno += x.a; });
  var delovi = [];
  if (dug.length) delovi.push(['Neplaćeno: ' + rsd(ukupno), Object.keys(po).sort(function (x, y) { return po[y] - po[x]; }).map(function (i) { return ime[i] + ': ' + rsd(po[i]); })]);
  if (!dug.length) delovi.push(['Neplaćeni računi', ['Sve je označeno kao plaćeno.']]);
  delovi.push(['Troškovi ovog meseca', ['Dobavljači: ' + rsd(zbir.dob), 'Fiksni: ' + rsd(zbir.fix), 'Varijabilni: ' + rsd(zbir['var']), 'Ukupno: ' + rsd(zbir.dob + zbir.fix + zbir['var'])]]);
  var kraj = 'Ako nešto još nije uneto, dodaj ga u aplikaciji.';
  return {
    naslov: ukupno ? 'Azimut: neplaćeno ' + rsd(ukupno) : 'Azimut: pregled troškova',
    tekst: delovi.map(function (x) { return x[0] + '\n' + x[1].map(function (r) { return '- ' + r; }).join('\n'); }).join('\n\n') + '\n\n' + kraj + '\n' + ADRESA,
    html: '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:16px;line-height:1.5;max-width:520px">' + delovi.map(function (x) {
      return '<h3 style="margin:20px 0 4px;font-size:16px;color:#0a716c">' + cist(x[0]) + '</h3>' + x[1].map(function (r) { return '<div>' + cist(r) + '</div>'; }).join(''); }).join('') +
      '<p style="margin-top:24px">' + kraj + '<br><a href="' + ADRESA + '" style="color:#0a716c">Otvori aplikaciju</a></p></div>'
  };
}

/* ---------- baza ---------- */
function zovi(url, opcije) {
  opcije = opcije || {}; opcije.muteHttpExceptions = true;
  opcije.headers = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJEKAT };
  var r = UrlFetchApp.fetch(url, opcije);
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('Baza nije dostupna (' + r.getResponseCode() + '). Proveri da li je ovo isti Google nalog na kom je Firebase projekat. ' + r.getContentText().slice(0, 500));
  return JSON.parse(r.getContentText());
}
function polja(doc) {
  var o = { id: doc.name.split('/').pop() }, f = doc.fields || {};
  for (var k in f) { var v = f[k]; o[k] = 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'stringValue' in v ? v.stringValue : null; }
  return o;
}
function citaj(put) { var d = zovi(BAZA + put); return d && polja(d); }
function sve(zbirka) {
  var out = [], t = '';
  do { var r = zovi(BAZA + zbirka + '?pageSize=300' + (t ? '&pageToken=' + encodeURIComponent(t) : '')) || {}; out = out.concat((r.documents || []).map(polja)); t = r.nextPageToken; } while (t);
  return out.filter(function (x) { return x.id.charAt(0) !== '_'; });
}
function upisi(o) {
  var f = {}, k; for (k in o) f[k] = typeof o[k] === 'number' ? { integerValue: String(o[k]) } : { stringValue: o[k] };
  zovi(BAZA + 'stavke/_podsetnik_stanje?' + Object.keys(o).map(function (x) { return 'updateMask.fieldPaths=' + x; }).join('&'), { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ fields: f }) });
}
