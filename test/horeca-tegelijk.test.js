/* TWEE MENSEN TEGELIJK AAN DEZELFDE TAFEL (server/kern/horeca/tegelijk.js, server/db/samenhang.js).

   De een laat een rekening betalen terwijl een ander er nog een toetje op aanslaat. Twee kelners voegen dezelfde twee
   rekeningen samen, elk de andere kant op. Allebei deden ze het goed op wat ze zagen, en op PostgreSQL voegde de opslag
   hun werk daarna stil samen: een dichte rekening met een toetje dat niemand betaalt, of twee rekeningen die allebei
   verdwenen zijn. Nu kijkt wie net te laat was opnieuw, en hoort in de woorden van het domein hoe het er nu voor staat.

   Dit draait de ECHTE routes van de horeca op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding
   is nagespeeld (./lib/verzoekdeur.js). Geteld wordt wat er in de DATABASE staat. Voor de gast staan alleen de twee
   functies die een rekening openen achter een eigen deur. Op een echte PostgreSQL, met twee servers, staat een deel
   hiervan in ./tweede-kans.pg.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');
const { voegVeilig } = require('../server/pg/verzoekmerge');
const herkans = require('../server/db/herkans');
const gastherhaling = require('../server/kern/horeca/gastherhaling');

const stil = () => {};
const schoon = (v, n) => String(v == null ? '' : v).slice(0, n);
const DAG = new Date().toISOString().slice(0, 10);

const rekening = (id, extra) => ({ id, kanaal: 'tafel', tafel: 'Tafel ' + id, naam: null, gasten: 1, status: 'open', kortingen: [], betalingen: [],
  regels: [{ id: 'gerecht-' + id, naam: 'Diner', aantal: 1, centen: 5000, stand: 'besteld' }], fooiCenten: 0, gastherhaling: gastherhaling.nieuw(), ...extra });
const folio = extra => ({ id: 'F', kamer: '12', gasten: 1, van: DAG, nachtprijsCenten: 9000, status: 'open', betalingen: [], nachten: [],
  regels: [{ id: 'bar', soort: 'bar', centen: 5000 }], ...extra });
const feest = extra => ({ id: 'E', naam: 'Feest', status: 'offerte', versie: 1, posten: [{ id: 'p', aantal: 1, centen: 10000 }], historie: [], aanbetalingen: [], kosten: [], ...extra });
const vast = { status: 'bevestigd', akkoord: { door: 'De klant', versie: 1 } };

/* De buren hebben toevallig dezelfde tafel en kamer open staan, en dezelfde bon. Aan de eigen tafel at vandaag al iemand. */
const BUREN = { rekeningen: { X: rekening('X', { tafel: 'Raam', offlineOntvangsten: [{ clientId: 'a' }] }) }, folios: { Y: folio({ id: 'Y', kamer: '7' }) }, instel: {}, wachtrij: [] };
const EERDER = { OUD: rekening('OUD', { tafel: 'Raam', status: 'betaald', betalingen: [{ id: 'b', wijze: 'pin', centen: 5000 }] }) };

/* Een restaurant met wat er in `doos` staat. `samen` laat twee mensen precies tegelijk op een knop drukken. */
async function restaurant(t, doos = {}) {
  const zaak = { code: 'ZAAK', name: 'Zaak', menu: [] };
  const w = await opzet(t, { horeca: { BUREN, ZAAK: { rekeningen: {}, instel: {}, wachtrij: [], ...doos } } }, (app, stap) => {
    app.use(herkans.terugpunt);
    const kern = { app, db: state.db, save, crypto, schoon, bewerkCollectie: stap, logActivity: stil, sseToSupplier: stil, findSupplier: () => zaak,
      supplierAuth: (req, _res, door) => { req.supplier = zaak; req.actor = { name: 'Medewerker', manager: true }; door(); } };
    kern.horeca = require('../server/kern/horeca')(kern);
    for (const deel of ['rekening', 'correctie', 'schuif', 'betalen', 'folio', 'event', 'offline']) require('../server/routes/supplier/horeca/' + deel)(kern);
    const plekcode = require('../server/kern/gast/plekcode')(kern), naad = { isVan: (r, wie) => r.gastId === wie };
    const { schuifAan } = require('../server/kern/gast/sessie')({ ...kern, plekcode }), { lopende } = require('../server/kern/gast/buitenshuis')({ ...kern, naad });
    app.post('/api/gast/schuif', (req, res) => { const uit = schuifAan('ZAAK', req.body.tafel, { naam: req.body.wie }); res.json({ id: uit.rekening.id, nr: uit.deelnemer.nr }); });
    app.post('/api/gast/bestel', (req, res) => res.json({ id: lopende('ZAAK', req.body.kanaal, req.body.wie).rekening.id }));
  });
  w.motor.traag = 15;
  w.gasten = (deur, ...wie) => Promise.all(wie.map(body => w.post('/api/gast/' + deur, body)));
  w.samen = (...knoppen) => Promise.all(knoppen.map(([pad, body]) => w.post('/api/supplier/horeca/' + pad, body)));
  w.doos = () => w.bewaard('horeca').ZAAK;
  return w;
}
const centen = l => (l || []).reduce((n, r) => n + (r.gecorrigeerd ? 0 : r.centen * (r.aantal || 1)), 0);
/* stand, wat er te betalen is, en wat er betaald is */
const beeld = r => [r.status, centen(r.regels) - centen(r.kortingen) + (r.fooiCenten || 0), centen(r.betalingen)];

const betaal = (id, bedrag) => ['betaal', { rekeningId: id, wijze: 'pin', centen: bedrag }];
const regel = id => ['rekening/regel', { rekeningId: id, naam: 'Toetje', centen: 700, aantal: 1 }];
const korting = id => ['korting', { rekeningId: id, reden: 'proef', centen: 1000 }];
const splits = id => ['rekening/splits', { rekeningId: id, perPersoon: 2 }];
const voeg = (id, metId) => ['rekening/voeg-samen', { rekeningId: id, metId }];
const oninbaar = id => ['oninbaar', { rekeningId: id, reden: 'weggelopen' }];
const verkeerd = id => ['rekening/regel/corrigeer', { rekeningId: id, regelId: 'gerecht-' + id, grond: 'verkeerd-bereid', reden: 'verkeerd bord' }];
const teVeel = open => 'Dat is meer dan er openstaat (' + open + '). Wisselgeld gaat uit de lade, niet over de bon.';
const DICHT = 'Deze rekening is al betaald.', GESPLITST = 'Deze rekening is al gesplitst.', WEG = 'Deze rekening is al samengevoegd.';

/* Wie eerst komt, gaat voor. De ander hoort `nee`, of gaat gewoon door op wat er nu staat (`null`). */
const PAREN = [
  ['samen precies alles betaald: de rekening gaat dicht', betaal('A', 3000), betaal('A', 2000), null, { A: ['betaald', 5000, 5000] }],
  ['samen meer dan er openstaat', betaal('A', 3000), betaal('A', 3000), teVeel('20.00'), { A: ['open', 5000, 3000] }],
  ['allebei alles', betaal('A', 5000), betaal('A', 5000), DICHT, { A: ['betaald', 5000, 5000] }],
  ['alles betaald, en een toetje', betaal('A', 5000), regel('A'), DICHT, { A: ['betaald', 5000, 5000] }],
  ['een toetje, en alles betaald', regel('A'), betaal('A', 5000), null, { A: ['open', 5700, 5000] }],
  ['alles betaald, en korting', betaal('A', 5000), korting('A'), DICHT, { A: ['betaald', 5000, 5000] }],
  ['korting, en alles betaald', korting('A'), betaal('A', 5000), teVeel('40.00'), { A: ['open', 4000, 0] }],
  ['een verkeerd bord eraf, en alles betaald', verkeerd('A'), betaal('A', 5000), 'Er staat niets meer open op deze rekening.', { A: ['open', 0, 0] }],
  ['gesplitst, en een toetje', splits('A'), regel('A'), GESPLITST, { A: ['gesplitst', 0, 0], nieuw: [2500, 2500] }],
  ['een toetje, en gesplitst', regel('A'), splits('A'), null, { A: ['gesplitst', 0, 0], nieuw: [2850, 2850] }],
  ['gesplitst, en betaald', splits('A'), betaal('A', 2000), GESPLITST, { A: ['gesplitst', 0, 0], nieuw: [2500, 2500] }],
  ['betaald, en gesplitst', betaal('A', 2000), splits('A'), 'Er is al (deels) betaald op deze rekening; schuiven kan dan niet meer.', { A: ['open', 5000, 2000], nieuw: [] }],
  ['samengevoegd, en een toetje op de rekening die verdwijnt', voeg('A', 'B'), regel('B'), WEG, { A: ['open', 10000, 0], B: ['samengevoegd', 0, 0] }],
  ['een toetje op de rekening die verdwijnt, en samengevoegd', regel('B'), voeg('A', 'B'), null, { A: ['open', 10700, 0], B: ['samengevoegd', 0, 0] }],
  ['samengevoegd, allebei de andere kant op', voeg('A', 'B'), voeg('B', 'A'), WEG, { A: ['open', 10000, 0], B: ['samengevoegd', 0, 0] }],
  ['oninbaar, en toch betaald', oninbaar('A'), betaal('A', 2000), 'Deze rekening is al oninbaar.', { A: ['oninbaar', 5000, 0], af: 5000 }],
  ['deels betaald, en de rest oninbaar', betaal('A', 2000), oninbaar('A'), null, { A: ['oninbaar', 5000, 2000], af: 3000 }]
];
for (const [naam, een, ander, nee, wil] of PAREN) test('een rekening: ' + naam, async t => {
  const w = await restaurant(t, { rekeningen: { A: rekening('A'), B: rekening('B') } });
  const uit = await w.samen(een, ander), { rekeningen } = w.doos();
  assert.equal(uit[0].status, 200, JSON.stringify(uit[0].body));
  assert.equal(uit[1].status === 200 ? null : uit[1].body.error, nee);
  for (const nr of ['A', 'B']) if (wil[nr]) assert.deepEqual(beeld(rekeningen[nr]), wil[nr], nr);
  if (wil.nieuw) assert.deepEqual(Object.values(rekeningen).filter(r => r.gesplitstUit === 'A').map(r => centen(r.regels)), wil.nieuw);
  if (wil.af) assert.equal(rekeningen.A.oninbaar.centen, wil.af);
  assert.equal(rekeningen.A.status !== 'betaald' || !!rekeningen.A.geslotenAt, true);
});

/* De regel los van de routes. Daar vangt vaak ook de stand van de rij het op (./samenhang.test.js); hier geldt alleen de som. */
test('wanneer een rekening, een gastrekening en een feest kloppen', () => {
  const samen = (vak, was, ons, hun) => { const zaak = extra => ({ ZAAK: { [vak]: { R: { ...was, ...extra } } } });
    try { return voegVeilig(zaak(), zaak(ons), zaak(hun), 'horeca').ZAAK[vak].R; } catch (e) { return e.code; } };
  const op = c => ({ betalingen: [{ id: 'b' + c, centen: c }] }), BOTST = 'PG_REQUEST_CONFLICT', A = rekening('A'), F = folio();
  const erbij = r => ({ regels: [...r.regels, { id: 'toetje', aantal: 1, centen: 700 }] });
  assert.equal(samen('rekeningen', A, { status: 'betaald', ...op(5000) }, erbij(A)), BOTST);
  assert.equal(samen('rekeningen', A, { status: 'oninbaar', oninbaar: { centen: 5000 } }, op(2000)), BOTST);
  assert.equal(samen('rekeningen', A, op(2000), op(3000)), BOTST, 'alles betaald, en toch nog open');
  assert.equal(samen('folios', F, { status: 'afgerekend', ...op(5000) }, erbij(F)), BOTST);
  assert.equal(samen('events', feest(), vast, { versie: 2, posten: [{ id: 'p', aantal: 1, centen: 20000 }] }), BOTST);
  const twee = { ...A, regels: [A.regels[0], { ...A.regels[0], id: 'tweede' }] }, weg = i => ({ regels: twee.regels.map((r, k) => (k === i ? { ...r, gecorrigeerd: true } : r)) });
  assert.deepEqual(samen('rekeningen', twee, weg(0), weg(1)).regels.map(r => r.gecorrigeerd), [true, true], 'elk een verkeerd bord eraf: open, met niets erop en niets betaald');
});

const opTafel = (w, tafel) => Object.values(w.doos().rekeningen).filter(r => r.status === 'open' && r.tafel === tafel).length;
test('een tafel heeft er hooguit een open, ook als twee toestellen haar tegelijk openen of er een heen verhuizen', async t => {
  const w = await restaurant(t, { rekeningen: { ...EERDER, A: rekening('A'), B: rekening('B') } });
  const open = ['rekening/open', { tafel: 'Raam' }], naar = id => ['rekening/verplaats', { rekeningId: id, naarTafel: 'Terras' }];
  let uit = await w.samen(open, open);
  assert.deepEqual([uit.map(r => r.status), uit[1].body.error, opTafel(w, 'Raam')], [[200, 409], 'Op Raam staat al een open rekening.', 1]);
  assert.equal(uit[1].body.rekeningId, uit[0].body.rekening.id, 'en het toestel weet meteen welke');
  uit = await w.samen(naar('A'), naar('B'));
  assert.deepEqual([uit.map(r => r.status), opTafel(w, 'Terras')], [[200, 409], 1]);
  assert.match(uit[1].body.error, /^Op Terras staat al een open rekening\. Voeg ze samen/);
  uit = await w.samen(['rekening/open', { tafel: 'Hoek' }], ['rekening/open', { tafel: 'Bar' }]);
  assert.deepEqual(uit.map(r => r.status), [200, 200], 'twee tafels tegelijk is gewoon werk');
  uit = await w.samen(['rekening/open', { kanaal: 'bar', tafel: 'Bar' }], ['rekening/open', { kanaal: 'bar', tafel: 'Bar' }]);
  assert.deepEqual(uit.map(r => r.status), [200, 200], 'aan de bar mag dat wel');
});

test('vier vrienden scannen tegelijk de code op hun tafel: een rekening, en elk een eigen nummer', async t => {
  const w = await restaurant(t), uit = await w.gasten('schuif', ...['An', 'Bo', 'Cis', 'Dot'].map(wie => ({ wie, tafel: 'Raam' })), { wie: 'Ed', tafel: 'Terras' });
  assert.deepEqual(uit.map(r => r.status), [200, 200, 200, 200, 200]);
  assert.deepEqual([uit.slice(0, 4).map(r => r.body.nr).sort(), new Set(uit.slice(0, 4).map(r => r.body.id)).size], [[1, 2, 3, 4], 1]);
  assert.deepEqual([opTafel(w, 'Raam'), opTafel(w, 'Terras')], [1, 1]);
});

test('wie twee keer tegelijk begint met bestellen, heeft een bestelling; een ander en een ander kanaal hebben hun eigen', async t => {
  const w = await restaurant(t), uit = await w.gasten('bestel', { wie: 'An', kanaal: 'afhaal' }, { wie: 'An', kanaal: 'afhaal' }, { wie: 'Bo', kanaal: 'afhaal' }, { wie: 'An', kanaal: 'bezorging' });
  assert.deepEqual(uit.map(r => r.status), [200, 200, 200, 200]);
  assert.equal(uit[0].body.id, uit[1].body.id);
  assert.deepEqual(Object.values(w.doos().rekeningen).map(r => r.gastId + ' ' + r.kanaal).sort(), ['An afhaal', 'An bezorging', 'Bo afhaal']);
});

test('een toestel dat zijn offline bonnen nog eens stuurt terwijl het eerste pakket nog loopt: elke bon staat er een keer in', async t => {
  const w = await restaurant(t), bon = clientId => ({ clientId, tafel: 'Raam', regels: [{ naam: 'Koffie', aantal: 1, centen: 300 }] });
  const stuur = (...nrs) => ['offline/sync', { bonnen: nrs.map(bon) }];
  let uit = await w.samen(stuur('a', 'b'), stuur('a', 'b'));
  assert.deepEqual(uit.map(r => [r.status, r.body.nieuw, r.body.dubbel]), [[200, 2, 0], [200, 0, 2]]);
  assert.deepEqual(uit[1].body.bonnen.map(b => b.id), uit[0].body.bonnen.map(b => b.id), 'met hetzelfde antwoord');
  uit = await w.samen(stuur('c'), stuur('d'));
  assert.deepEqual(uit.map(r => [r.status, r.body.nieuw]), [[200, 1], [200, 1]], 'twee toestellen zitten elkaar niet in de weg');
  assert.deepEqual(Object.values(w.doos().rekeningen).map(r => r.clientId).sort(), ['a', 'b', 'c', 'd']);
  assert.equal((await w.samen(stuur('e')))[0].body.nieuw, 1, 'en het volgende pakket komt gewoon binnen');
});

const AFREKENEN = c => ['folio/afrekenen', { kamer: '12', centen: c }], BOEK = ['folio/boek', { kamer: '12', soort: 'minibar', centen: 700 }];
for (const [naam, een, ander, nee, wil] of [
  ['samen precies alles betaald', AFREKENEN(3000), AFREKENEN(2000), null, ['afgerekend', 5000, 5000]],
  ['samen meer dan er openstaat', AFREKENEN(3000), AFREKENEN(3000), 'Dat is meer dan er openstaat (20.00).', ['open', 5000, 3000]],
  ['afgerekend, en de minibar', AFREKENEN(5000), BOEK, 'Er staat geen open gastrekening op kamer 12.', ['afgerekend', 5000, 5000]],
  ['de minibar, en afgerekend', BOEK, AFREKENEN(5000), null, ['open', 5700, 5000]],
  ['de nachtrun twee keer tegelijk: een nacht', ['folio/nacht', { datum: DAG }], ['folio/nacht', { datum: DAG }], null, ['open', 14000, 0]]
]) test('een gastrekening van het hotel: ' + naam, async t => {
  const w = await restaurant(t, { folios: { F: folio() } });
  const uit = await w.samen(een, ander);
  assert.equal(uit[0].status, 200, JSON.stringify(uit[0].body));
  assert.equal(uit[1].status === 200 ? null : uit[1].body.error, nee);
  assert.deepEqual(beeld(w.doos().folios.F), wil);
});

test('een kamer heeft er ook maar een, en een andere kamer gaat gewoon door', async t => {
  const w = await restaurant(t, {}), open = kamer => ['folio/open', { kamer }];
  const uit = await w.samen(open('7'), open('7'), open('8'));
  assert.deepEqual(uit.map(r => r.body.error || 'goed'), ['goed', 'Op kamer 7 staat al een open gastrekening.', 'goed']);
  assert.deepEqual(Object.values(w.doos().folios).map(f => f.kamer).sort(), ['7', '8']);
});

test('een feest: getekend is getekend voor wat er staat, en er wordt niet meer aanbetaald dan het kost', async t => {
  const akkoord = ['event/akkoord', { eventId: 'E', door: 'De klant' }], posten = ['event/posten', { eventId: 'E', posten: [{ aantal: 1, centen: 20000 }] }];
  let w = await restaurant(t, { events: { E: feest() } }), uit = await w.samen(akkoord, posten), e = w.doos().events.E;
  // tekent de klant op hetzelfde moment, dan verdwijnt zijn handtekening niet stil: wie de posten wijzigt ziet haar eerst
  assert.deepEqual([uit.map(r => r.status), e.status, e.versie, e.akkoord.totaalCenten], [[200, 409], 'bevestigd', 1, 10000]);
  uit = await w.samen(posten); e = w.doos().events.E;
  assert.deepEqual([uit[0].status, uit[0].body.opnieuwAkkoordNodig, e.status, e.versie, e.akkoord], [200, true, 'offerte', 2, null]);
  w = await restaurant(t, { events: { E: feest() } }); uit = await w.samen(posten, akkoord); e = w.doos().events.E;
  assert.deepEqual([uit.map(r => r.status), e.status, e.versie, e.akkoord.versie, e.akkoord.totaalCenten], [[200, 200], 'bevestigd', 2, 2, 20000]);
  const bij = c => ['event/aanbetaling', { eventId: 'E', centen: c }];
  w = await restaurant(t, { events: { E: feest(vast) } }); uit = await w.samen(bij(6000), bij(6000)); e = w.doos().events.E;
  assert.deepEqual([uit.map(r => r.body.error || 'goed'), centen(e.aanbetalingen)], [['goed', 'Dat is meer dan het totaal van de opdracht (100.00).'], 6000]);
  uit = await w.samen(bij(1000), bij(3000));
  assert.deepEqual([uit.map(r => r.status), centen(w.doos().events.E.aanbetalingen)], [[200, 200], 10000], 'past het samen, dan gaan ze allebei door');
});
