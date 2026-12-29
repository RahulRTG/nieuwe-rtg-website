'use strict';
/* KIJKEN HOUDT NIEMAND TEGEN (server/pg/verzoekbasis.js, server/pg/inlezen.js, server/beveiliging.js).

   Een lezer legt in het gedeelde geheugen soms een lege lijst of een standaard klaar die de database niet kent.
   Dat telt nergens als wijziging: niet voor een verzoek dat er daarna werkelijk iets in zet, en niet voor wat
   een andere server schreef. Wat een ander echt veranderde of weghaalde, botst nog steeds, en wat hij
   vastlegde gaat altijd voor wat hier alleen in het geheugen staat.

   De opslaglaag is de echte, met een nagespeelde database (test/lib/verzoekdeur.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { opzet, save, state, context } = require('./lib/verzoekdeur');
const { opslag } = require('./lib/verzoekopslag');
const { onthoud, kendeNaast } = require('../server/pg/verzoekbasis');
const { merge3 } = require('../server/db/merge');
const { maakSleutel } = require('../server/db/economische-identiteit');

const raw = () => state.getRuweData();
const botst = { code: 'PG_REQUEST_CONFLICT' };

test('wat een blik klaarlegt, houdt geen enkel verzoek tegen', async (t) => {
  const o = await opzet(t, { bord: { knoppen: { a: 1 } } }, (app) => {
    app.post('/api/meld', (req, res) => { const b = state.db.data.bord; (b.meldingen = b.meldingen || []).push({ id: req.body.id }); save(); res.json({ ok: true }); });
  });
  raw().bord.meldingen = [];                       // de blik van een klok, zonder save()
  for (const id of ['m1', 'm2', 'm3']) assert.equal((await o.post('/api/meld', { id })).status, 200, id);
  assert.deepEqual(o.bewaard('bord'), { knoppen: { a: 1 }, meldingen: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }] });
  assert.deepEqual(o.storingen, []);
});

test('ook na een eigen commit weet de laag wat de database kent', async () => {
  const o = opslag({ kast: { x: 1, rijen: [{ id: 'r1' }] } });
  for (const n of [1, 2, 3]) {
    raw().kast.rijen[0]['bak' + n] = [];
    await o.verzoek(() => { state.db.data.kast.rijen[0]['bak' + n].push({ id: 'i' + n }); save(); });
  }
  assert.deepEqual(o.bewaard('kast').rijen, [{ id: 'r1', bak1: [{ id: 'i1' }], bak2: [{ id: 'i2' }], bak3: [{ id: 'i3' }] }]);
});

test('ook een standaard met inhoud, en ook in een lijst waarvan de rijen geen eigen nummer dragen', async () => {
  const o = opslag({ kast: { x: 1 }, zaken: [{ code: 'A', naam: 'a' }, { code: 'B', naam: 'b' }] });
  raw().kast.rem = { aan: true, sinds: null };
  raw().zaken[0].menu = [];
  await o.verzoek(() => { state.db.data.kast.rem.aan = false; state.db.data.zaken[1].naam = 'nieuw'; save(); });
  assert.deepEqual(o.bewaard('kast'), { x: 1, rem: { aan: false, sinds: null } }, 'de standaard staat er nu heel, met wat dit verzoek zette');
  assert.deepEqual(o.bewaard('zaken').map((z) => z.code + z.naam), ['Aa', 'Bnieuw']);
});

test('een verzoek legt niet vast wat een blik verzon en het zelf niet aanraakte', async () => {
  const o = opslag({ kast: { x: 1, rijen: [{ id: 'r1' }, { id: 'r2' }] } });
  raw().kast.rem = { aan: true };
  raw().kast.rijen[0].log = [];
  await o.verzoek(() => { state.db.data.kast.x = 2; state.db.data.kast.rijen[1].v = 1; save(); });
  assert.deepEqual(o.bewaard('kast'), { x: 2, rijen: [{ id: 'r1' }, { id: 'r2', v: 1 }] });
});

test('een collectie weghalen lukt ook na een blik', async () => {
  const o = opslag({ kast: { x: 1 } });
  raw().kast.leeg = [];
  await o.verzoek(() => { delete state.db.data.kast; save(); });
  assert.equal(raw().kast, undefined);
});

test('wat een ander werkelijk weghaalde of veranderde, botst nog steeds', async () => {
  const o = opslag({ kast: { deur: { open: false }, rijen: [{ id: 'r1', n: 1 }] }, zaken: [{ code: 'A' }] });
  raw().kast.leeg = []; raw().zaken[0].menu = [];
  await assert.rejects(o.verzoek(() => { state.db.data.kast.deur.open = true; save(); o.ander('kast', (k) => { delete k.deur; }); }), botst);
  await assert.rejects(o.verzoek(() => { state.db.data.kast.rijen[0].n = 2; save(); o.ander('kast', (k) => { k.rijen[0].n = 3; }); }), botst);
  await assert.rejects(o.verzoek(() => { state.db.data.zaken[0].naam = 'x'; save(); o.ander('zaken', (z) => { z.push({ code: 'B' }); }); }), botst);
  assert.deepEqual(o.bewaard('zaken'), [{ code: 'A' }, { code: 'B' }], 'de zaak van de ander staat er nog');
});

test('een ander die hetzelfde deel intussen echt aanlegde, houdt zijn regels', async () => {
  const o = opslag({ bord: { x: 1 } });
  raw().bord.meldingen = [];
  await o.verzoek(() => { state.db.data.bord.meldingen.push({ id: 'van mij' }); save(); o.ander('bord', (b) => { b.meldingen = [{ id: 'van een ander' }]; }); });
  assert.deepEqual(o.bewaard('bord').meldingen.map((m) => m.id).sort(), ['van een ander', 'van mij']);
});

test('een verzoek dat doorwerkt op een stand van voor een herlading, overschrijft niets', async () => {
  const o = opslag({ zaken: [{ code: 'A' }] });
  raw().zaken[0].menu = [];
  await assert.rejects(o.verzoek(() => {
    const zaken = state.db.data.zaken;             // het verzoek houdt de oude stand vast
    o.ander('zaken', (z) => { z.push({ code: 'B' }); });
    const vers = o.bewaard('zaken');               // en de server leest intussen alles opnieuw
    raw().zaken = onthoud(vers, JSON.stringify(vers));
    zaken[0].naam = 'x'; save();
  }), botst);
  assert.deepEqual(o.bewaard('zaken'), [{ code: 'A' }, { code: 'B' }]);
});

test('een vroege vastlegging en een boeking nemen over wat een andere server schreef', async () => {
  const o = opslag({ zaken: [{ code: 'A' }, { code: 'B' }], paySaldi: { 'lid:a': 100 }, payBoekingen: [] });
  raw().zaken[0].menu = []; raw().paySaldi['lid:b'] = 0;
  o.ander('zaken', (z) => { z.push({ code: 'C' }); });
  o.ander('paySaldi', (s) => { s['lid:b'] = 500; });
  await o.verzoek(() => o.stap('zaken', (z) => { z.find((x) => x.code === 'B').naam = 'b'; return 1; }));
  assert.deepEqual(o.bewaard('zaken').map((z) => z.code), ['A', 'B', 'C']);
  const boeking = { id: 'OP', van: 'extern:kaart', naar: 'lid:b', centen: 50, soort: 'zaak', ref: 'OP' };
  const uit = await o.verzoek(() => o.boek({ sleutel: maakSleutel('pay-oplaad', ['OP']), afdruk: 'a'.repeat(64),
    identiteit: { domein: 'pay', van: boeking.van, naar: boeking.naar, centen: 50, soort: 'zaak', ref: 'OP' }, collecties: ['paySaldi', 'payBoekingen'] },
  () => { const s = state.db.data.paySaldi; s[boeking.van] = (s[boeking.van] || 0) - 50; s[boeking.naar] = (s[boeking.naar] || 0) + 50; state.db.data.payBoekingen.push(boeking); return { ok: true, boeking }; }));
  assert.equal(uit.ok, true, JSON.stringify(uit));
  assert.equal(o.bewaard('paySaldi')['lid:b'], 550, 'het geld dat een andere server bijschreef, staat er nog');
});

test('een beslisbron telt als ongewijzigd zolang de DATABASE niet veranderde', async () => {
  const o = opslag({ gezag: { u1: 'mag' }, werk: { n: 0 } });
  raw().gezag.log = [];
  const beslis = (tussendoor) => o.verzoek(() => { state.db.data.werk.n += 1; context.bewaarLezing('gezag'); save(); if (tussendoor) tussendoor(); });
  await beslis();
  assert.equal(o.bewaard('werk').n, 1);
  await assert.rejects(beslis(() => o.ander('gezag', (g) => { delete g.u1; })), botst, 'een intrekking telt wel');
});

test('een beslisbron die nog nergens vastligt, houdt niemand tegen; legt een ander haar vast, dan telt dat', async () => {
  const o = opslag({ werk: { n: 0 } });
  raw().gezag = {};                                // een lezer legde haar klaar
  const beslis = (tussendoor) => o.verzoek(() => { state.db.data.werk.n += 1; context.bewaarLezing('gezag'); save(); if (tussendoor) tussendoor(); });
  await beslis(); await beslis();
  assert.equal(o.bewaard('werk').n, 2);
  await assert.rejects(beslis(() => o.ander('gezag', (g) => { g.u1 = 'nee'; })), botst);
});

test('een tussenstap die niets doet, legt ook geen blik vast', async () => {
  const o = opslag({ kast: { x: 1 } });
  raw().kast.leeg = [];
  assert.equal(await o.verzoek(() => o.stap('kast', (k) => k.x)), 1);
  assert.deepEqual(o.bewaard('kast'), { x: 1 });
  await o.verzoek(() => { state.db.data.kast.leeg.push({ id: 'echt' }); save(); });
  assert.deepEqual(o.bewaard('kast'), { x: 1, leeg: [{ id: 'echt' }] }, 'en wie er daarna iets in zet, kan dat gewoon');
});

/* Wat er stond voor de blik, en wat de blik ervan maakte. Een rij met alleen een `code` telt hier als rij zonder nummer. */
const BLIKKEN = [['niets', null, []], ['een lege lijst', [], [{ code: 'STANDAARD' }]], ['twee dezelfde nummers', [{ id: 'a', v: 1 }, { id: 'a', v: 2 }], [{ id: 'a', v: 1 }]]];
for (const [naam, was, blik] of BLIKKEN) test('stond er ' + naam + ', dan wijkt een blik voor wat een ander vastlegde, ook bij een tussenstap die iets anders doet', async () => {
  const echt = [{ code: 'ECHT' }], begin = { kast: { x: 1, l: was } };
  const s = tweedeServer(begin);
  s.data.kast.l = blik; s.schrijf('kast', { x: 1, l: echt });
  await s.lees();
  assert.deepEqual(s.data.kast.l, echt);
  const o = opslag(begin);
  raw().kast.l = blik; o.ander('kast', (k) => { k.l = echt; });
  await o.verzoek(() => o.stap('kast', (k) => { k.x = 2; return 1; }));
  assert.deepEqual(o.bewaard('kast'), { x: 2, l: echt });
});

/* De leeskant: wat een ANDERE server schreef. */
function tweedeServer(begin) {
  const kv = new Map(Object.entries(begin).map(([k, v], i) => [k, { val: JSON.stringify(v), ver: i + 1, weg: false }]));
  let ver = kv.size;
  const toegepast = new Map([...kv].map(([k, r]) => [k, r.ver])), laatsteJson = new Map([...kv].map(([k, r]) => [k, r.val]));
  const pool = { query: async (sql, args) => ({ rows: sql.startsWith('SELECT key')
    ? [...kv].filter(([, r]) => r.ver > args[0]).map(([key, r]) => ({ key, ver: r.ver })) : [{ ...kv.get(args[0]) }] }) };
  const { haalNieuwer } = require('../server/pg/inlezen')({ pool, merge3, uitStore: (x) => x, toegepast, laatsteJson });
  const data = JSON.parse(JSON.stringify(begin));
  return { data, lees: () => haalNieuwer(data), schrijf: (k, v) => kv.set(k, { val: JSON.stringify(v), ver: ++ver, weg: false }) };
}

test('een tweede server volgt elke wijziging van de eerste, ook na een blik', async () => {
  const s = tweedeServer({ kast: { stand: 'een' }, zaken: [{ code: 'A', naam: 'a' }] });
  s.data.kast.leeg = []; s.data.zaken[0].menu = [];
  for (const stand of ['twee', 'drie', 'vier']) {
    s.schrijf('kast', { stand }); s.schrijf('zaken', [{ code: 'A', naam: stand }]);
    await s.lees();
    assert.equal(s.data.kast.stand, stand);
    assert.equal(s.data.zaken[0].naam, stand);
    s.data.kast.leeg = []; s.data.zaken[0].menu = [];
  }
});

test('wat een blik klaarlegde, wijkt voor wat een ander echt schreef', async () => {
  const s = tweedeServer({ kast: { x: 1, rijen: [{ id: 'r1' }, { id: 'r2' }] }, zaken: [{ code: 'A' }] });
  s.data.kast.rem = { aan: true }; s.data.kast.rijen[0].rem = { aan: true }; s.data.zaken[0].rem = { aan: true };
  s.schrijf('kast', { x: 1, rem: { aan: false }, rijen: [{ id: 'r3' }, { id: 'r2' }] });
  s.schrijf('zaken', [{ code: 'A', rem: { aan: false } }]);
  await s.lees();
  assert.deepEqual(s.data, { kast: { x: 1, rem: { aan: false }, rijen: [{ id: 'r3' }, { id: 'r2' }] }, zaken: [{ code: 'A', rem: { aan: false } }] },
    'zijn stand, zijn volgorde, en een weggehaalde rij blijft weg');
});

test('veranderden beide kanten hetzelfde, dan geldt wat de ander vastlegde', async () => {
  const s = tweedeServer({ kast: { stand: 'een', rest: 1 }, zaken: [{ code: 'A', naam: 'a' }] });
  s.data.kast.stand = 'van hier'; s.data.zaken[0].naam = 'van hier';
  s.schrijf('kast', { stand: 'van daar', rest: 2 }); s.schrijf('zaken', [{ code: 'A', naam: 'van daar' }]);
  await s.lees();
  assert.deepEqual(s.data, { kast: { stand: 'van daar', rest: 2 }, zaken: [{ code: 'A', naam: 'van daar' }] });
});

test('een echte lokale wijziging blijft bij het inlezen staan, en telt maar een keer', async () => {
  const s = tweedeServer({ kast: { stand: 'een', eigen: 0 } });
  s.data.kast.eigen = 7;
  for (const stand of ['twee', 'drie']) {
    s.schrijf('kast', { stand, eigen: 0 }); await s.lees();
    assert.deepEqual(s.data.kast, { stand, eigen: 7 });
  }
  assert.equal(kendeNaast(s.data.kast, JSON.stringify(s.data.kast)), JSON.stringify({ stand: 'drie', eigen: 0 }), 'en de laag weet wat de database kent');
});

test('kijken op het beveiligingsbord legt niets klaar', () => {
  const db = { data: { techniek: { zekeringen: { a: true } } } }; let bewaard = 0;
  const bord = require('../server/beveiliging')({ db, save: () => { bewaard++; }, notifyOwner: () => {} });
  assert.equal(bord.openKritiek() + bord.openTotaal() + bord.handelAf(), 0);
  assert.deepEqual(bord.samenvatting().recent, []);
  assert.deepEqual(db.data, { techniek: { zekeringen: { a: true } } });
  assert.equal(bewaard, 0);
});
