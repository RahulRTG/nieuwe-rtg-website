/* HET HANDELINGSSPOOR -- wie deed wat, wanneer.

   De AUDIT-kolom van de bewijsmatrix stond op 0 van 3987 routes: niet omdat de
   meter ontbrak, maar omdat er niets te meten viel. Deze laag legt elke
   geslaagde schrijfactie vast, geketend.

   WAT DEZE TOETS VOORAL BEWAAKT IS WAT ER NIET IN KOMT. Een auditlog dat de
   body bewaart, is een tweede onversleutelde kopie van alles wat er ooit is
   ingevuld -- op een plek die juist LANG bewaard blijft. Het verwerkingsregister
   zegt dat al over het inzagejournaal; hier geldt het dubbel. De toets die dat
   vastlegt is de belangrijkste van dit bestand.

   Draai los: node --test test/handelingsspoor.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { EventEmitter } = require('events');
const maakSpoor = require('../server/lib/handelingsspoor');
const keten = require('../server/lib/keten');
const SLEUTEL = crypto.randomBytes(32);   // op een echte server: accounts.sleutelVoor

test('auditregels blijven request-lokaal: lezen bevriest geen gedeelde PG-proxy', () => {
  const context = require('../server/db/verzoekcontext');
  const bron = { handelingLog: [] };
  keten.noteerIn(bron.handelingLog, { wie: 'oud', pad: '/api/oud' }, 50000);
  const origineel = JSON.stringify(bron);
  const ctx = context.nieuw();
  const db = { get data() { return context.dataVoor(bron); } };
  const spoor = maakSpoor({ db, save() {} });
  try {
    context.voer(ctx, () => {
      assert.equal(spoor.ketenstand().ok, true);
      assert.equal(Object.isFrozen(bron.handelingLog[0]), false);
      spoor.noteer({ wie: 'nieuw', methode: 'POST', pad: '/api/nieuw', status: 200 });
      assert.equal(db.data.handelingLog.length, 2);
      assert.equal(spoor.ketenstand().ok, true);
      assert.equal(JSON.stringify(bron), origineel, 'nog niets gedeeld vóór commit');
    });
  } finally { context.sluit(ctx); }
  assert.equal(JSON.stringify(bron), origineel, 'afgebroken verzoek bewaart niets');
});

function maak(opts) {
  const db = { data: {} };
  let saves = 0;
  const spoor = maakSpoor(Object.assign({ db, save: () => { saves++; }, sleutel: () => SLEUTEL }, opts || {}));
  return { spoor, db, saves: () => saves, rij: () => db.data.handelingLog || [] };
}

function nepReq({ methode = 'POST', pad = '/api/concern/nieuw', body = {}, sessie = { key: 'user-42' } } = {}) {
  return { method: methode, path: pad, url: pad, body, session: sessie };
}
function nepRes() {
  const res = new EventEmitter();
  res.statusCode = 200;
  res.verzonden = null;
  res.status = (c) => { res.statusCode = c; return res; };
  /* 'finish' hoort erbij, want daar hangt het spoor aan -- en NIET aan res.json.
     Zie de kop van server/lib/handelingsspoor.js: de compressielaag stuurt grote
     antwoorden met res.send, volledig langs res.json heen. Een nagebootst
     antwoord dat alleen res.json kent, zou die hele fout onzichtbaar maken. */
  res.json = (l) => { res.verzonden = l; res.emit('finish'); return res; };
  return res;
}
function doe(spoor, req, route) {
  const res = nepRes();
  spoor.middleware(req, res, () => route(req, res));
  return res;
}

test('een geslaagde schrijfactie laat een geketende regel na', () => {
  const saves = [];
  const o = maak({ save: sleutels => saves.push(sleutels) });
  doe(o.spoor, nepReq({ body: { naam: 'RTG' } }), (q, r) => r.status(200).json({ ok: true }));

  const rij = o.rij();
  assert.equal(rij.length, 1);
  assert.equal(rij[0].wie, 'user-42');
  assert.equal(rij[0].methode, 'POST');
  assert.equal(rij[0].pad, '/api/concern/nieuw');
  assert.equal(rij[0].status, 200);
  assert.ok(rij[0].hash, 'geketend');
  assert.deepStrictEqual(saves, [['handelingLog']], 'weggeschreven via alleen de eigen collectie');
});

/* ------------------------------------------------------------------------
   DE BELANGRIJKSTE TOETS VAN DIT BESTAND.
   ------------------------------------------------------------------------ */
test('DE BODY KOMT ER NOOIT IN -- alleen een afdruk', () => {
  const o = maak();
  const geheim = {
    naam: 'Jan Jansen',
    iban: 'NL62INGB0111177588',
    email: 'jan@voorbeeld.nl',
    aandoening: 'iets medisch',
    bericht: 'een heel persoonlijk bericht'
  };
  doe(o.spoor, nepReq({ body: geheim }), (q, r) => r.status(200).json({ ok: true }));

  const alles = JSON.stringify(o.rij());
  for (const waarde of Object.values(geheim)) {
    assert.ok(!alles.includes(waarde),
      'de waarde "' + waarde + '" hoort NIET in het handelingsspoor te staan');
  }
  assert.match(o.rij()[0].afdruk, /^v2:[0-9a-f]{32}$/, 'wel een afdruk, zodat twee gelijke handelingen herkenbaar zijn');
});

/* De afdruk was een SHA-256 zonder sleutel. Wie het spoor had, rekende een gok
   na, en bij een inlog is die gok een wachtwoord. De proef op een echte server
   staat in test/handelingsspoor-gokproef.test.js. */
test('een inlog, een pincode en een wachtwoordveld laten een regel na ZONDER afdruk', () => {
  const o = maak();
  const lijven = [['/api/auth/login', { login: 'user@example.test', password: 'geheim123' }],
    ['/api/auth/login/', { login: 'user@example.test', password: 'geheim123' }],
    ['/api/pin/check', { pin: '4821' }], ['/api/kantoor/gesprek/zeg', { tekst: '123456' }],
    ['/api/concern/nieuw', { naam: 'RTG', diep: [{ Wachtwoord: 'geheim123' }] }]];
  for (const [pad, body] of lijven) doe(o.spoor, nepReq({ pad, body }), (q, r) => r.status(200).json({ ok: true }));
  assert.deepEqual(o.rij().map(r => r.pad), lijven.map(l => l[0]).reverse(), 'de regels zelf blijven');
  assert.deepEqual(o.rij().map(r => r.afdruk), lijven.map(() => ''));
  assert.ok(o.rij().every(r => r.wie === 'user-42' && r.hash), 'met wie en geketend');
});

test('zonder sleutel schrijft het spoor geen afdruk, en nooit de kale hash', () => {
  for (const sleutel of [undefined, () => null]) {
    const o = maak({ sleutel });
    doe(o.spoor, nepReq({ body: { naam: 'A' } }), (q, r) => r.status(200).json({ ok: true }));
    assert.equal(o.rij().length, 1);
    assert.equal(o.rij()[0].afdruk, '');
  }
});

test('beeld: geen afdruk naar buiten, en van een oude regel ook geen hash waaraan te gokken valt', () => {
  const o = maak();
  const oud = crypto.createHash('sha256').update(JSON.stringify({ password: 'geheim123' })).digest('hex').slice(0, 16);
  o.spoor.noteer({ wie: 'user-42', methode: 'POST', pad: '/api/auth/password', status: 200, afdruk: oud });
  const bewaard = JSON.stringify(o.rij()[0]);

  /* Staat de oude regel bovenaan, dan is de top van de keten zijn hash. */
  const eerst = o.spoor.beeld();
  assert.equal(eerst.keten.top, null);
  assert.equal(eerst.keten.ok, true, 'de rest van de ketenstand blijft');
  assert.ok(o.spoor.lijst().keten.top, 'binnen het proces staat hij er wel');

  doe(o.spoor, nepReq({ body: { naam: 'A' } }), (q, r) => r.status(200).json({ ok: true }));
  const { totaal, regels, keten: stand } = o.spoor.beeld({ over: 'user-42', max: 10 });
  assert.equal(totaal, 2);
  const naBuiten = JSON.stringify({ regels, stand });
  assert.ok(!naBuiten.includes(oud), 'de oude afdruk');
  assert.ok(!naBuiten.includes(o.rij()[1].hash), 'de hash van de oude regel, ook niet als `vorige` van de nieuwe');
  assert.ok(!naBuiten.includes(o.rij()[0].afdruk), 'de nieuwe afdruk');
  assert.ok(regels.every(r => !('afdruk' in r) && !('vorige' in r)));
  assert.equal(regels[0].hash, o.rij()[0].hash, 'de hash van een nieuwe regel gaat mee');
  assert.equal(stand.top, o.rij()[0].hash, 'en de top is dan weer de nieuwste regel');
  assert.equal('hash' in regels[1], false);
  assert.equal(regels[1].pad, '/api/auth/password', 'de oude regel zelf blijft zichtbaar');
  assert.equal(JSON.stringify(o.rij()[1]), bewaard, 'en is in de opslag niet veranderd');
});

test('dezelfde handeling geeft dezelfde afdruk, een andere niet', () => {
  const o = maak();
  doe(o.spoor, nepReq({ body: { naam: 'A' } }), (q, r) => r.status(200).json({ ok: true }));
  doe(o.spoor, nepReq({ body: { naam: 'A' } }), (q, r) => r.status(200).json({ ok: true }));
  doe(o.spoor, nepReq({ body: { naam: 'B' } }), (q, r) => r.status(200).json({ ok: true }));
  const [c, b, a] = o.rij();            // nieuwste eerst
  assert.equal(a.afdruk, b.afdruk, 'twee keer dezelfde handeling');
  assert.notEqual(a.afdruk, c.afdruk, 'een andere handeling');
});

test('een MISLUKTE schrijfactie komt er niet in -- er is niets veranderd', () => {
  const o = maak();
  doe(o.spoor, nepReq(), (q, r) => r.status(403).json({ error: 'nee' }));
  doe(o.spoor, nepReq(), (q, r) => r.status(503).json({ error: 'functie uit' }));
  doe(o.spoor, nepReq(), (q, r) => r.status(500).json({ error: 'stuk' }));
  assert.equal(o.rij().length, 0, 'alleen geslaagde handelingen horen in het spoor');
});

test('LEZEN laat geen spoor na -- anders is het een volglog en geen auditlog', () => {
  const o = maak();
  doe(o.spoor, nepReq({ methode: 'GET' }), (q, r) => r.status(200).json({ ok: true }));
  assert.equal(o.rij().length, 0);
});

test('bij de gedeelde kantoorcode staat er niemand, en dat is het eerlijke antwoord', () => {
  const o = maak();
  doe(o.spoor, nepReq({ pad: '/api/office/handelingen', sessie: null }),
    (q, r) => r.status(200).json({ ok: true }));
  assert.match(o.rij()[0].wie, /gedeelde code/,
    'liever "niemand aan te wijzen" dan een verzonnen naam');
});

test('sleutelen aan een regel breekt de keten aantoonbaar', () => {
  const o = maak();
  for (const n of ['a', 'b', 'c']) {
    doe(o.spoor, nepReq({ pad: '/api/x/' + n }), (q, r) => r.status(200).json({ ok: true }));
  }
  assert.equal(o.spoor.ketenstand().ok, true, 'ongemoeid is heel');

  // "dat pad heeft hij nooit aangeroepen"
  o.rij()[1].pad = '/api/iets/anders';
  o.rij()[1] = { ...o.rij()[1], pad: '/api/iets/anders' }; // vervangen bewijs blijft detecteerbaar
  const stand = o.spoor.ketenstand();
  assert.equal(stand.ok, false, 'een regel bijstellen HOORT op te vallen');
  assert.ok(stand.gebroken.length > 0);
});

test('een regel uit het midden weghalen valt op', () => {
  const o = maak();
  for (const n of ['a', 'b', 'c', 'd']) {
    doe(o.spoor, nepReq({ pad: '/api/x/' + n }), (q, r) => r.status(200).json({ ok: true }));
  }
  o.rij().splice(1, 1);
  assert.equal(o.spoor.ketenstand().ok, false);
});

test('een lid ziet zijn EIGEN handelingen en niet die van een ander', () => {
  const o = maak();
  doe(o.spoor, nepReq({ sessie: { key: 'user-1' }, pad: '/api/a' }), (q, r) => r.status(200).json({ ok: true }));
  doe(o.spoor, nepReq({ sessie: { key: 'user-2' }, pad: '/api/b' }), (q, r) => r.status(200).json({ ok: true }));

  const eigen = o.spoor.lijst({ over: 'user-1' });
  assert.equal(eigen.totaal, 1);
  assert.equal(eigen.regels[0].pad, '/api/a');
  assert.ok(!JSON.stringify(eigen.regels).includes('/api/b'), 'niets van een ander');
});

test('leg: een geweigerde poging krijgt een eigen regel in dezelfde keten, en het lid ziet hem', () => {
  const o = maak();
  const req = nepReq({ sessie: { key: 'user-1' }, pad: '/api/mijn/herstelkanaal/telefoon' });
  doe(o.spoor, req, (q, r) => { o.spoor.leg(q, 'herstelkanaal-geweigerd', { reden: 'wachtwoord' }); r.status(403).json({ error: 'nee' }); });
  doe(o.spoor, nepReq({ sessie: { key: 'user-1' }, pad: '/api/a' }), (q, r) => r.status(200).json({ ok: true }));
  const { regels, totaal } = o.spoor.beeld({ over: 'user-1' });
  assert.equal(totaal, 2);
  assert.deepEqual(regels.map(r => r.wat || r.pad), ['/api/a', 'herstelkanaal-geweigerd']);
  assert.equal(regels[1].reden, 'wachtwoord'); assert.equal(regels[1].status, 0);
  assert.equal(keten.verifieer(o.rij()).ok, true, 'de regel hangt in de keten');
});

test('de ketenstand gaat over het HELE spoor, niet over de selectie', () => {
  const o = maak();
  doe(o.spoor, nepReq({ sessie: { key: 'user-1' } }), (q, r) => r.status(200).json({ ok: true }));
  doe(o.spoor, nepReq({ sessie: { key: 'user-2' } }), (q, r) => r.status(200).json({ ok: true }));
  o.rij()[0] = { ...o.rij()[0], pad: '/api/gesleuteld' }; // een vervangen regel van user-2

  const vanEen = o.spoor.lijst({ over: 'user-1' });
  assert.equal(vanEen.keten.ok, false,
    'een filter mag niet bepalen of het bewijs klopt: de breuk hoort zichtbaar te blijven');
});

test('de ring loopt niet vol en snoeit de oudste', () => {
  const o = maak({ max: 5 });
  for (let i = 0; i < 30; i++) {
    doe(o.spoor, nepReq({ pad: '/api/x/' + i }), (q, r) => r.status(200).json({ ok: true }));
  }
  assert.ok(o.rij().length <= 5, 'begrensd, kreeg ' + o.rij().length);
  assert.equal(o.rij()[0].pad, '/api/x/29', 'de nieuwste staat er nog');
  assert.equal(keten.verifieer(o.rij()).gebroken.length, 0, 'snoeien breekt de keten niet');
});

test('een spoor van vóór deze voorziening gaat niet stuk', () => {
  const o = maak();
  o.db.data.handelingLog = [{ at: 'toen', wie: 'user-1', pad: '/api/oud' }];
  doe(o.spoor, nepReq(), (q, r) => r.status(200).json({ ok: true }));
  const stand = o.spoor.ketenstand();
  assert.equal(stand.gebroken.length, 0);
  assert.equal(stand.zonderKeten, 1, 'de oude regel wordt geteld, niet veroordeeld');
});

test('een journaalstoring houdt de handeling niet tegen', () => {
  const db = { data: {} };
  const spoor = maakSpoor({ db, save: () => { throw new Error('schijf vol'); } });
  const res = nepRes();
  spoor.middleware(nepReq(), res, () => res.status(200).json({ ok: true, id: 7 }));
  assert.equal(res.verzonden.id, 7, 'de gebruiker krijgt zijn antwoord, ook als het loggen faalt');
});
