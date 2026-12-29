/* TELLINGEN EN BONNEN DIE EEN NEE OVERLEVEN, met de echte modules op de verzoekgrens van PostgreSQL.
   Die grens zet een geweigerd verzoek terug. Wat er juist OM de weigering hoort te staan -- een aanroep die
   een plek in het quotum kost, een cijfer over weigeringen, een doos die nog een sleutel nodig heeft, de bon
   van een mislukte handeling -- moet er na het antwoord wel zijn. Het bouwsteentje zelf: test/blijvend.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');

test('een machinesleutel: ook een aanroep die een nee krijgt kost een plek in het uurquotum', async t => {
  const db = { data: {} };
  state.setRuweData({});
  const { maakApiPoort } = require('../server/kern/command/apipoort');
  const opslag = require('../server/kern/command/opslag');
  const poort = maakApiPoort({ db: state.db, opslag: opslag({ db: state.db }), save, crypto, journaal: { noteer() {} } });
  const klaar = maakApiPoort({ db, opslag: opslag({ db }), save() {}, crypto, journaal: { noteer() {} } });
  klaar.laatToe('/api/extern/aanbod', null, 'mw-a');
  const gemaakt = klaar.maak('koppeling', [{ pad: '/api/extern/aanbod' }], { door: 'mw-a' });
  const id = gemaakt.sleutel.id, geheim = Object.values(gemaakt).find(v => /^RTG-.+\../.test(String(v)));
  assert.ok(geheim, Object.keys(gemaakt).join());
  db.data.apiPoort.sleutels[id].quotaPerUur = 3;
  const p = await opzet(t, db.data, app => app.post('/api/roep', (q, r) => {
    const uit = poort.apiSleutelOk(q.body.sleutel, '/api/extern/aanbod', 'GET');
    r.status(uit.ok ? q.body.antwoord : uit.status).json(uit);
  }));
  const roep = antwoord => p.post('/api/roep', { sleutel: geheim, antwoord });
  assert.equal((await roep(200)).body.rest, 2);
  assert.equal((await roep(404)).body.rest, 1);
  assert.equal((await roep(400)).body.rest, 0, 'de vorige nee telt mee');
  assert.equal((await roep(200)).status, 429, 'drie van de drie zijn op');
  const rij = p.bewaard('apiPoort').sleutels[id];
  assert.deepEqual([rij.teller.n, rij.gebruik, rij.geweigerd], [3, 3, 1]);
});

test('een app: de uitgever ziet ook de aanroepen die zijn geweigerd, met hun code', async t => {
  const { maakMeting } = require('../server/kern/appstore/meting');
  const meting = maakMeting({ S: () => state.db.data.appstore, save, perVerzoek: true });
  const p = await opzet(t, { appstore: {} }, app => app.post('/api/brug', (q, r) => {
    meting.tel('mijn-app', q.body.code || null);
    r.status(q.body.code ? 403 : 200).json({ ok: !q.body.code });
  }));
  for (const code of [null, 'RTG_MACHTIGING_NIET_VERLEEND', 'RTG_MACHTIGING_NIET_VERLEEND', 'RTG_ARGUMENT_ONGELDIG'])
    await p.post('/api/brug', { code });
  const [dag] = Object.values(p.bewaard('appstore').meting['mijn-app'].dagen);
  assert.deepEqual(dag, { aanroepen: 4, weigeringen: 3,
    codes: { RTG_MACHTIGING_NIET_VERLEEND: 2, RTG_ARGUMENT_ONGELDIG: 1 } });
});

test('een doos op de gedeelde sleutel krijgt een nee, en staat dan op de lijst van wie er nog een eigen nodig heeft', async t => {
  const schaduw = require('../server/kern/zaakdoos/sleutels-schaduw')({ db: state.db, save, heeftEigen: () => false });
  const p = await opzet(t, {}, app => app.post('/api/doos', (q, r) => {
    schaduw.telWeg('gedeeld', q.body.doos); r.status(403).json({ error: 'nee' });
  }));
  await p.post('/api/doos', { doos: 'keuken-1' });
  await p.post('/api/doos', { doos: 'keuken-1' });
  assert.deepEqual(schaduw.overzicht().nogGedeeld.map(d => [d.doos, d.aantal]), [['keuken-1', 2]]);
  assert.deepEqual(p.bewaard('doosSleutelwegen'), { gedeeld: 2 });
});

test('Werk OS: een handeling die bij het uitvoeren misgaat laat zijn bon staan, en het plan is op', async t => {
  let nr = 0;
  const g = { get w() { return state.db.data.werkruimtes.W; }, l: { id: 'L', naam: 'Pia' }, rechten: ['project', 'service'] };
  const p = await opzet(t, { werkruimtes: { W: { code: 'W' } } }, app => require('../server/bedrijf/handeling')({ app, save, crypto,
    nu: () => new Date().toISOString(), rid: () => 'id-' + ++nr, werkPoort: () => ({ ...g, w: g.w }), zetWie() {},
    schoon: (v, n) => String(v || '').trim().slice(0, n), log: (w, l, wat) => { (w.journaal ||= []).unshift({ wat }); },
    kern: { bijeen: async fn => fn() } }));
  const plan = async () => (await p.post('/api/bedrijf/handeling/plan', { bedoeling: 'maak taak Controle' })).body.plan;
  const eerste = await plan();
  await p.zet(d => { d.werkruimtes.W.handelplannen[eerste.id].velden.titel = ''; }); // onderweg onbruikbaar geworden
  const mis = await p.post('/api/bedrijf/handeling/doe', { planId: eerste.id, bevestiging: eerste.bevestiging });
  assert.equal(mis.status, 400, JSON.stringify(mis.body));
  const w = () => p.bewaard('werkruimtes').W;
  assert.deepEqual(w().actiebonnen.map(b => [b.id, b.gelukt]), [[mis.body.actiebon.id, false]], 'de getoonde bon bestaat ook echt');
  assert.deepEqual(w().journaal, [{ wat: 'handeling:taak.maak' }]);
  assert.equal((await p.post('/api/bedrijf/handeling/doe', { planId: eerste.id, bevestiging: eerste.bevestiging })).status, 404);

  // Recht weg tussen plan en bevestiging: het plan vervalt, ook als het recht daarna terugkomt.
  const tweede = await plan();
  g.rechten = [];
  assert.equal((await p.post('/api/bedrijf/handeling/doe', { planId: tweede.id, bevestiging: tweede.bevestiging })).status, 403);
  g.rechten = ['project'];
  assert.equal((await p.post('/api/bedrijf/handeling/doe', { planId: tweede.id, bevestiging: tweede.bevestiging })).status, 404);
  assert.equal(w().taken, undefined);
  // Een verkeerde code verbruikt niets en laat niets na.
  const derde = await plan();
  assert.equal((await p.post('/api/bedrijf/handeling/doe', { planId: derde.id, bevestiging: 'fout' })).status, 400);
  assert.equal((await p.post('/api/bedrijf/handeling/doe', { planId: derde.id, bevestiging: derde.bevestiging })).status, 200);
});

test('horeca: een teruggave die bij de provider misgaat staat als mislukt op de rekening', async t => {
  const rek = { id: 'R1', correcties: [{ id: 'C1', teruggave: { centen: 500 } }],
    betalingen: [{ id: 'B1', wijze: 'online', centen: 500, waarheidId: 'BW-1' }] };
  let nr = 0;
  const p = await opzet(t, { horeca: { rek } }, app => require('../server/routes/supplier/horeca/teruggave')({ app, save,
    supplierAuth: (q, _r, door) => { q.supplier = { code: 'Z' }; q.actor = { name: 'Manager' }; door(); },
    managerOnly: () => true, logActivity() {}, sseToSupplier() {}, horecaPubliek: r => ({ id: r.id }),
    horecaRekVan: () => state.db.data.horeca.rek, horeca: { nu: () => '2026-12-28T10:00:00.000Z', id: () => String(++nr), bonlaag: null,
      terugbetaling: { terugbetalen: async () => { throw Object.assign(new Error('de bank zegt nee'), { status: 502 }); }, van: () => null } } }));
  const vraag = extra => p.post('/api/supplier/horeca/teruggave', { correctieId: 'C1', betalingId: 'B1', idem: 'k1',
    reden: 'gast heeft het nooit gekregen', ...extra });
  assert.equal((await vraag({ reden: '' })).status, 400);
  assert.equal(p.data().horeca.rek.terugbetalingen, undefined, 'een vraag die niet klopt laat niets na');
  assert.equal((await vraag()).status, 502);
  const [rij, ...meer] = p.bewaard('horeca').rek.terugbetalingen;
  assert.deepEqual([rij.stand, rij.fout, meer.length], ['mislukt', 'de bank zegt nee', 0]); assert.match(rij.id, /^HT-[0-9a-f]{16}$/);
});
