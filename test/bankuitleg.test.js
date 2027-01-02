/* De gevolgcontracten van de eigen RTG Rekening (kern/stuur/gevolgcontract/register-bank-eigen.js)
   beweren dingen die aan de knop niet te zien zijn. Hier staan die beweringen tegenover de
   echte bankkern. Zakt er een, dan klopt de uitleg niet meer met de code. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { BANK_EIGEN } = require('../server/kern/stuur/gevolgcontract/register-bank-eigen');
const { keur, stand } = require('../server/kern/stuur/gevolgcontract');

const A = 'NL00RTGB0000000001', B = 'NL00RTGB0000000002', S = 'NL00RTGB0000000003', DAG = 86400000;
function bank(saldo = 10000) {
  const rek = (iban, codenaam, soort) => ({ iban, codenaam, soort, bevroren: false, roodLimiet: 0, geopend: 1, doelCenten: 0 });
  const db = { data: { suppliers: [], bankRekeningen: { [A]: rek(A, 'Vos', 'betaal'), [B]: rek(B, 'Das', 'betaal'), [S]: rek(S, 'Vos', 'spaar') },
    bankSaldi: { [A]: saldo, 'extern:emissie': -saldo }, bankBoekingen: [],
    bankPassen: { P: { id: 'P', iban: A, codenaam: 'Vos', soort: 'debit', laatste4: '1234', bevroren: false, dagLimietCenten: 100000, besteed: 0, besteedDag: 0 },
      Q: { id: 'Q', iban: A, codenaam: 'Vos', soort: 'debit', laatste4: '9999', bevroren: false, dagLimietCenten: 100000, besteed: 0, besteedDag: 0 } } } };
  const save = () => {}, bijeen = werk => werk();
  const bankregie = require('../server/kern/bankregie').maakBankregie({ db, save, bijeen });
  const betaalOpdrachten = require('../server/kern/betaalopdracht')({ d: () => db.data, save, crypto, nu: Date.now, log: { warn() {} },
    railInzenden: async () => ({ id: 'rail-1', status: 'ingepland' }) });
  const { bank: k } = require('../server/kern/bank')({ db, save, bijeen, crypto, schoon: (s, n) => String(s || '').slice(0, n),
    betaal: {}, pay: {}, bankregie, keyVanCodenaam: async c => ({ key: c, codename: c }), accounts: {}, sseToCustomer() {}, betaalOpdrachten });
  return { db, k, betaal: (id, centen, idem) => k.bankPasBetaal({ id, centen, codenaam: 'Vos', idem }) };
}
const zegt = (naam, soort) => BANK_EIGEN['/api/bank/' + naam].gevolgen.find(g => g.soort === soort).wat;

test('elk bankcontract komt door de keuring en dekt wat er gemeten is', () => {
  for (const [pad, c] of Object.entries(BANK_EIGEN)) {
    assert.deepEqual(keur(c), [], pad);
    assert.equal(stand(c, pad).stand, 'VOLLEDIG', pad);
  }
});

test('een bevroren pas legt alleen die pas stil', async () => {
  const { k, betaal } = bank();
  assert.ok(k.bankPasBevries('P', true, 'Vos').ok);
  assert.match(zegt('pas/bevries', 'afgeleid'), /alleen deze pas/);
  assert.equal((await betaal('P', 100, 'a')).status, 423);
  assert.ok((await betaal('Q', 100, 'b')).ok);
  assert.ok((await k.bankOverboek({ vanIban: A, naarIban: B, centen: 100, codenaam: 'Vos', idem: 'c' })).ok);
});

test('een lagere limiet telt mee wat vandaag al is betaald; nul is geen limiet', async () => {
  const { k, betaal } = bank();
  assert.ok((await betaal('P', 600, 'a')).ok);
  k.bankPasLimiet('P', 10, 'Vos');
  assert.match(zegt('pas/limiet', 'afgeleid'), /tellen mee/);
  assert.equal((await betaal('P', 500, 'b')).status, 429);
  k.bankPasLimiet('P', 0, 'Vos');
  assert.ok((await betaal('P', 500, 'c')).ok);
  assert.ok(k.bankPasSluit('P', 'Vos').ok);
  assert.equal(k.bankPassen('Vos').passen.length, 1);
  assert.equal(k.saldoVan(A), 8900, 'de rekening en het saldo blijven');
});

test('zonder pasuitgever komt er geen pas, en dat staat vooraf in de uitleg', async () => {
  const { db, k } = bank(), oud = process.env.RTG_MAGNAAT_TEST;
  delete process.env.RTG_MAGNAAT_TEST;
  try {
    assert.match(zegt('pas/uitgeven', 'mislukking'), /geen pasuitgever/);
    assert.equal((await k.bankPasUitgeven({ iban: A, codenaam: 'Vos', idem: 'a' })).status, 409);
    assert.equal(Object.keys(db.data.bankPassen).length, 2);
  } finally { if (oud !== undefined) process.env.RTG_MAGNAAT_TEST = oud; }
});

test('een spaardoel zet niets opzij, en een nieuwe spaarrekening mag niet rood', async () => {
  const { db, k } = bank();
  assert.ok(k.bankSpaardoelZet({ iban: S, euro: 500, codenaam: 'Vos' }).ok);
  assert.equal(k.bankSpaardoelZet({ iban: A, euro: 500, codenaam: 'Vos' }).status, 400);
  assert.equal(db.data.bankBoekingen.length, 0);
  const r = await k.rekeningOpen({ codenaam: 'Vos', soort: 'spaar', wie: 'lid', idem: 'a' });
  assert.equal(r.rekening.roodLimiet, 0);
});

test('een vaste betaling begint pas over een periode, een maand is dertig dagen, en vijf keer mis stopt haar', async () => {
  const { db, k } = bank(1000), voor = Date.now();
  const r = await k.bankTerugkerendZet({ vanIban: A, naarIban: B, centen: 900, interval: 'maand', codenaam: 'Vos', idem: 'a' });
  assert.match(zegt('terugkerend/zet', 'afgeleid'), /dertig dagen/);
  assert.ok(Math.abs(r.terugkerend.volgendeAt - voor - 30 * DAG) < 60000);
  assert.equal(k.saldoVan(A), 1000);
  const tot = voor + 90 * DAG; // drie termijnen aan de beurt, en er is geld voor een
  await k.bankIncassoRonde({ tot });
  assert.equal(k.saldoVan(A), 100);
  for (let i = 0; i < 4; i++) await k.bankIncassoRonde({ tot });
  assert.match(zegt('terugkerend/zet', 'mislukking'), /vijf keer/);
  assert.deepEqual([db.data.bankTerugkerend[0].mislukt, db.data.bankTerugkerend[0].actief], [5, false]);
});

test('een gestopte vaste betaling blijft in de lijst en geeft niets terug', async () => {
  const { k } = bank();
  const { terugkerend: t } = await k.bankTerugkerendZet({ vanIban: A, naarIban: B, centen: 900, interval: 'week', codenaam: 'Vos', idem: 'a' });
  await k.bankIncassoRonde({ tot: Date.now() + 8 * DAG });
  assert.ok(k.bankTerugkerendStop({ id: t.id, codenaam: 'Vos' }).ok);
  assert.deepEqual(k.bankTerugkerend('Vos').terugkerend.map(x => x.actief), [false]);
  assert.equal(k.saldoVan(A), 9100);
});
