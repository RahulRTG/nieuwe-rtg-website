/* GELD VAN EEN VERBLIJF ALS IEMAND WEGGAAT, EN DE KLACHT VAN DE VERHUURDER (GELD.md par. 7d).
   Wissen mag altijd, maar niet stil: het lid hoort vooraf wat er nog vaststaat, de ander
   krijgt wat van hem is, en wat overblijft staat als taak bij de Ledenbalie, zonder naam.
   Een klacht van de verhuurder loopt langs dezelfde weg en raakt het geld niet. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper');
/* Wacht tot fn() een waarde geeft die klopt. h.wachtOpWaarde wacht op waar, dus de waarde gaat
   in een lijst: een saldo van nul of een lege lijst is ook een antwoord. */
const tot = async (fn, klopt, opties) => (await h.wachtOpWaarde(async () => { const x = await fn(); return klopt(x) ? [x] : null; }, opties))[0];
const { datumIn, plusDagen } = require('../server/kern/tijdzone');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-thuisrest-'));
const env = { SMTP_URL: '', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'RTG-OFFICE' };
const START = datumIn(), dag = n => plusDagen(START, n);
let srv, balie, nr = 0; const token = {}, naamVan = {};
const api = async (pad, body, t) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const saldo = async wie => (await goed('/api/pay/overzicht', {}, token[wie])).saldo;
const taken = async () => (await goed('/api/office/service/klachten', {}, balie)).geldTaken;
const berichten = async wie => ((await goed('/api/privacy/export', {}, token[wie])).notifications || []).map(n => n.body);
async function lid(wie) {
  const login = wie + '@example.test', wacht = { login, password: 'geheim12345', pasApp: 'rtg' };
  let t = (await api('/api/auth/login', wacht)).body.token;
  if (!t) { t = (await goed('/api/auth/register', { name: 'Echte ' + wie, email: login, phone: '06123457' + (10 + nr++), password: wacht.password, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token; h.maakBetaaldRtgTestaccount(TMP, login); }
  token[wie] = t; naamVan[wie] = (await goed('/api/state', {}, t)).codename;
}
async function naar(klok, wie) { await h.stop(srv.child); srv = await h.startServer({ env: { ...env, RTG_KLOK: klok } }); balie = await h.kantoorAlsPersoon(srv.base); for (const w of wie) await lid(w); }
const verblijf = async (host, gast, van, tot, annulering = 'gemiddeld') => {
  const id = (await goed('/api/thuis/huis', { huis: { titel: 'Huis ' + ++nr, plaats: 'Haarlem', type: 'appartement', prijs: 100, maxGasten: 2, instant: true, annulering } }, token[host])).huis.id;
  const b = (await goed('/api/thuis/boek', { id, van: dag(van), tot: dag(tot), gasten: 1 }, token[gast])).boeking;
  await goed('/api/thuis/betaal', { ref: b.ref, totaal: b.prijsopbouw.totaal }, token[gast]);
  return b;
};
const klaag = (wie, ref, tekst = 'De douche was kapot en niemand kwam.') => api('/api/service/klacht', { soort: 'verblijf', ref, tekst }, token[wie]);
const wis = async (wie, zin) => {
  const eerst = await api('/api/privacy/delete', {}, token[wie]);
  // ZAKT OP: een wissing die het geld stil laat hangen
  assert.deepEqual([eerst.status, eerst.body.code], [409, 'GELD_VAST']); assert.match(eerst.body.error, zin);
  await goed('/api/state', {}, token[wie]); // er is nog niets gewist
  await goed('/api/privacy/delete', { geldGezien: true }, token[wie]);
};

const r = {};
test.before(async () => { srv = await h.startServer({ env }); balie = await h.kantoorAlsPersoon(srv.base); for (const w of ['blijfthost', 'blijftgast', 'weggast', 'klaaggast', 'weghost', 'vreemde']) await lid(w); });
test.after(async () => { if (srv) await h.stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('de verhuurder dient een klacht in: dezelfde weg, geen greep op het geld', async () => {
  r.hostklacht = await verblijf('blijfthost', 'blijftgast', 0, 1);
  assert.equal((await klaag('vreemde', r.hostklacht.ref)).status, 404, 'niet over het verblijf van een ander');
  const k = (await klaag('blijfthost', r.hostklacht.ref, 'De bank is kapot achtergelaten.')).body.klacht;
  assert.equal(k.over.kant, 'host'); assert.match(k.over.titel, /^het verblijf bij u in Haarlem/); assert.ok(!k.over.titel.includes(naamVan.blijftgast));
  assert.equal((await klaag('blijfthost', r.hostklacht.ref, 'De bank is kapot achtergelaten.')).body.klacht.id, k.id, 'een dubbele tik is een klacht');
  const rij = (await goed('/api/office/service/klachten', {}, balie)).klachten.find(x => x.id === k.id);
  assert.equal(rij.geld, null, 'het kantoor krijgt geen knop om van de gast af te trekken');
  assert.equal((await api('/api/office/service/klacht/geld', { klachtId: k.id, terug: 50, uitleg: 'De bank was kapot.' }, balie)).status, 409);
  const bord = await goed('/api/thuis/bord', {}, token.blijfthost);
  assert.equal(bord.komend.find(b => b.ref === r.hostklacht.ref).geld.klacht, false);
  r.k = k;
});

test('wissen terwijl er geld vaststaat: het lid hoort het eerst, en mag daarna toch weg', async () => {
  r.straks = await verblijf('blijfthost', 'weggast', 3, 5);     // kort van tevoren: de helft terug
  r.metKlacht = await verblijf('blijfthost', 'klaaggast', 0, 2);
  r.k2 = (await klaag('klaaggast', r.metKlacht.ref)).body.klacht;
  r.komt = await verblijf('weghost', 'blijftgast', 20, 22);
  r.loopt = await verblijf('weghost', 'blijftgast', 0, 2);
  r.voor = { host: await saldo('blijfthost'), gast: await saldo('blijftgast') };
  assert.deepEqual(await taken(), []);
  await wis('weggast', /recht op €\u00a0100,00 terug.*Annuleer dit verblijf liever eerst zelf/);
  await wis('klaaggast', /loopt nog een klacht/);
  await wis('weghost', /staat nog vast.*gast krijgt alles terug/);
});

test('daarna: ieder krijgt wat van hem is, en de rest is een taak zonder naam', async () => {
  await naar('+4d', ['blijfthost', 'blijftgast', 'vreemde']);
  // de helft van het vervallen verblijf (100) en het verblijf waarover hij zelf klaagde (100)
  await tot(() => saldo('blijfthost'), x => x === r.voor.host + 20000, { wat: 'de verhuurder krijgt zijn deel' });
  // ZAKT OP: het komende verblijf van een vertrokken verhuurder dat niet teruggaat
  await tot(() => saldo('blijftgast'), x => x === r.voor.gast + 20000, { wat: 'de gast krijgt alles terug' });
  assert.equal((await berichten('blijftgast')).filter(x => /gaat niet door: de verhuurder heeft geen account meer.*200,00 terug/.test(x)).length, 1);
  const t = await tot(taken, x => x.length === 2, { wat: 'de twee taken' });
  assert.deepEqual(t.map(x => [x.ref, x.kant, x.bedrag]).sort(), [[r.straks.ref, 'gast', 100], [r.loopt.ref, 'verhuurder', 200]].sort());
  for (const w of ['weggast', 'weghost', 'klaaggast']) assert.ok(!JSON.stringify(t).includes(naamVan[w]) && !JSON.stringify(t).includes('Echte'), w);
  assert.equal((await api('/api/office/service/klachten', {}, token.vreemde)).status, 401);
});

test('de klacht van een vertrokken gast houdt het geld vast tot een mens beslist', async () => {
  const k = (await goed('/api/office/service/klachten', {}, balie)).klachten.find(x => x.id === r.k2.id);
  // ZAKT OP: een wissing die het nummer uit de klacht haalt (dan is het geld al bij de verhuurder)
  assert.equal(k.geld.vast, 200); assert.equal(k.codenaam, null); assert.equal(k.over.titel, 'een verblijf');
  const voor = await saldo('blijfthost');
  const d = await goed('/api/office/service/klacht/geld', { klachtId: k.id, terug: 75, uitleg: 'De douche deed het niet.' }, balie);
  assert.deepEqual([d.terug, d.vast, d.zelfRegelen], [75, 125, true]);
  assert.ok((await taken()).some(x => x.ref === r.metKlacht.ref && x.kant === 'gast' && x.bedrag === 75));
  await naar('+5d', ['blijfthost']);
  await tot(() => saldo('blijfthost'), x => x === voor + 12500, { wat: 'de rest gaat naar de verhuurder' });
  assert.equal((await taken()).length, 3, 'de taken blijven staan');
});
