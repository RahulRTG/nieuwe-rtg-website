/* EEN OUDE WAARDE VEEGT GEEN WERK VAN EEN ANDER WEG.

   Een verzoek leest een lijst in een rij, wacht ergens op, leest de rij opnieuw en zet zijn oude lijst erin. Kwam
   er intussen iets bij, dan stond dat er daarna niet meer: het antwoord was 200 en de ander zijn regel was weg.
   Nu is dat een botsing (server/db/versiewissel.js), maar alleen als er op die plek echt iets veranderde.
   Op de echte opslaglaag; alleen de databaseverbinding is nagespeeld (./lib/verzoekopslag.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opslag, db } = require('./lib/verzoekopslag');
const context = require('../server/db/verzoekcontext');

const BEGIN = { orders: [{ id: 'o1', regels: [{ id: 'r1', n: 1 }, { id: 'r2', n: 1 }], log: [] }, { id: 'o2', regels: [], log: [] }] };
const order = (id = 'o1') => db.data.orders.find(o => o.id === id);
const vast = o => o.bewaard('orders').find(r => r.id === 'o1');

/* Een verzoek dat voor en na het werk van een ander leest: `voor` geeft iets terug, `na` krijgt het. */
async function verloop({ voor = () => order().regels, ander, na }) {
  const o = opslag(BEGIN);
  const r = await o.verzoek(async () => {
    const oud = voor();
    await o.verzoek(() => { ander(); context.noteerSave(); });
    na(oud, order());
    context.noteerSave();
    return 'vast';
  }).catch(e => e.code);
  return [r, vast(o).regels.map(x => x.id + ':' + x.n), vast(o)];
}
const erbij = () => order().regels.push({ id: 'r3', n: 1 });

test('een oude lijst terugzetten over een regel die er net bij kwam: een botsing, en de regel blijft', async () => {
  for (const [naam, na] of Object.entries({
    'de lijst zelf': (oud, nu) => { nu.regels = oud; },
    'een deel ervan': (oud, nu) => { nu.regels = oud.filter(r => r.id !== 'r1'); },
    'in een samenvoeging van velden': (oud, nu) => { Object.assign(nu, { klaar: true, regels: [...oud] }); }
  })) assert.deepEqual((await verloop({ ander: erbij, na })).slice(0, 2), ['PG_REQUEST_CONFLICT', ['r1:1', 'r2:1', 'r3:1']], naam);
});

test('veranderde er op die plek niets, dan gaat het door en blijft het werk van de ander staan', async () => {
  for (const [naam, ander] of Object.entries({
    'een andere rij': () => { order('o2').regels.push({ id: 'x', n: 1 }); },
    'een ander veld': () => { order().log.push('gezien'); },
    'een rij ervoor in de lijst': () => { db.data.orders.unshift({ id: 'o0', regels: [{ id: 'q', n: 1 }], log: [] }); }
  })) {
    const [r, na, rij] = await verloop({ ander, na: (oud, nu) => { nu.regels = oud.filter(x => x.id !== 'r1'); } });
    assert.deepEqual([r, na], ['vast', ['r2:1']], naam);
    assert.deepEqual(rij.log, naam === 'een ander veld' ? ['gezien'] : [], naam);
  }
});

test('een lijst waar de nieuwe stand al in zit, of een plek die het verzoek zelf al schreef, is geen botsing', async () => {
  assert.deepEqual((await verloop({ ander: erbij, na: (oud, nu) => { nu.regels = [...nu.regels.filter(r => r.id !== 'r1'), oud[0]]; } })).slice(0, 2),
    ['vast', ['r2:1', 'r3:1', 'r1:1']]);
  assert.deepEqual((await verloop({ ander: erbij, na: (oud, nu) => { nu.regels = []; nu.regels = oud; } })).slice(0, 2), ['vast', ['r1:1', 'r2:1']]);
});

test('een oude rij in een nieuwere lijst: erbij mag altijd, eroverheen alleen als zij niet veranderde', async () => {
  const eerste = () => order().regels[0];
  const duurder = () => { order().regels[0].n = 2; }, tweede = () => { order().regels[1].n = 2; };
  assert.deepEqual((await verloop({ voor: eerste, ander: duurder, na: (oud, nu) => { nu.regels[0] = oud; } })).slice(0, 2), ['PG_REQUEST_CONFLICT', ['r1:2', 'r2:1']]);
  assert.deepEqual((await verloop({ voor: eerste, ander: tweede, na: (oud, nu) => { nu.regels[0] = oud; } })).slice(0, 2), ['vast', ['r1:1', 'r2:2']]);
  assert.deepEqual((await verloop({ voor: eerste, ander: () => { order().regels.shift(); }, na: (oud, nu) => { nu.regels.unshift(oud); } })).slice(0, 2),
    ['vast', ['r1:1', 'r2:1']], 'een weggehaalde rij bewust terugzetten');
});

test('andersom, iets nieuws in een rij van eerder, legt de samenvoeging aan het eind op elkaar', async () => {
  assert.deepEqual((await verloop({ voor: () => order(), ander: erbij, na: (oud, nu) => { oud.regels = nu.regels; } })).slice(0, 2), ['vast', ['r1:1', 'r2:1', 'r3:1']]);
});
