/* De herstelpunten aan de RTG Rekening: een batch is alles of niets, een tarief dat niet is
   afgeschreven komt niet "terug", en de eigen geldgrens van een lid geldt ook hier. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');

const A = 'NL00RTGB0000000001', B = 'NL00RTGB0000000002', C = 'NL00RTGB0000000003', D = 'NL00RTGB0000000004';
const DEST = 'DE89370400440532013000';

function bank({ saldo = 10000, tarief = 0, rail } = {}) {
  const rek = (iban, codenaam, soort = 'betaal') => ({ iban, codenaam, soort, bevroren: false, roodLimiet: 0 });
  const db = { data: { suppliers: [], bankRekeningen: { [A]: rek(A, 'Vos'), [B]: rek(B, 'Das'), [C]: rek(C, 'Uil'), [D]: rek(D, 'Vos', 'spaar') },
    bankSaldi: { [A]: saldo, 'extern:emissie': -saldo }, bankBoekingen: [] } };
  const save = () => {}, bijeen = werk => werk();
  const opdrachten = require('../server/kern/betaalopdracht')({ d: () => db.data, save, crypto, nu: Date.now, log: { warn() {} },
    railInzenden: rail || (async () => ({ id: 'rail-1', status: 'ingepland' })) });
  const bankregie = require('../server/kern/bankregie').maakBankregie({ db, save, bijeen });
  const { bank: k } = require('../server/kern/bank')({ db, save, bijeen, crypto, schoon: (s, n) => String(s || '').slice(0, n),
    betaal: {}, pay: {}, bankregie: { ...bankregie, bankTarief: () => tarief }, keyVanCodenaam: async c => ({ key: c }),
    accounts: {}, sseToCustomer() {}, betaalOpdrachten: opdrachten });
  return { db, k, opdrachten, saldo: iban => k.saldoVan(iban) };
}
const run = (b, idem, posten) => b.k.bankBulkBetaal({ vanIban: A, codenaam: 'Vos', idem, posten });

test('twee batches tegelijk: de een gaat helemaal door, de ander helemaal niet', async () => {
  const b = bank();
  const posten = [3000, 3000, 3000].map((centen, i) => ({ naarIban: i % 2 ? C : B, centen }));
  const uit = await Promise.all([run(b, 'een', posten), run(b, 'twee', posten)]);
  const gelukt = uit.filter(r => r.ok);
  assert.equal(gelukt.length, 1, JSON.stringify(uit));
  assert.equal(gelukt[0].geboekt, 3);
  assert.equal(uit.find(r => !r.ok).status, 402);
  assert.equal(b.db.data.bankBoekingen.length, 3, 'van de geweigerde batch staat niets in het grootboek');
  assert.equal(b.saldo(A), 1000);
  assert.equal(b.k.sluitcontrole().klopt, true);
});

test('een post boven de grens weigert de hele batch in plaats van hem over te slaan', async () => {
  const b = bank({ saldo: 300000000 });
  const r = await run(b, 'groot', [{ naarIban: B, centen: 100 }, { naarIban: C, centen: b.k.MAX_CENTEN + 1 }]);
  assert.equal(r.status, 400);
  assert.equal(b.db.data.bankBoekingen.length, 0);
});

test('met de motor: valt hij halverwege weg, dan maakt dezelfde opdracht de rest af', async () => {
  const saldi = { [A]: 10000, [B]: 0 }, rijen = [];
  const sleutels = new Map();
  let stuk = 2, n = 0;
  const reeks = require('../server/kern/bank/reeks')({ geldModus: 'motor', grootboek: () => rijen, metSlot: w => w(),
    saldoVan: r => saldi[r], bodem: () => 0, guardCheck: ({ van, c }) => (saldi[van] < c ? { status: 402, error: 'te weinig' } : null), boek() { throw new Error('nooit synchroon'); },
    boekMotor: async b => {
      if (++n > stuk) return { status: 502, error: 'Motor onbereikbaar.' };
      if (!sleutels.has(b.economischeSleutel)) { sleutels.set(b.economischeSleutel, b.centen); saldi[b.van] -= b.centen; saldi[b.naar] += b.centen; }
      rijen.unshift({ van: b.van, soort: b.soort, ref: b.ref }); return { ok: true };
    } });
  const opdracht = volgorde => reeks.boekReeks({ van: A, soort: 'salaris', kenmerk: 'loonrun:1', posten: volgorde.map(centen => ({ naar: B, centen, oms: '' })) });
  const half = await opdracht([2000, 2000, 3000]);
  assert.deepEqual([half.ok, half.code, half.geboekt, half.aantal], [undefined, 'batch-onvolledig', 2, 3]);
  stuk = Infinity;
  const af = await opdracht([3000, 2000, 2000]);
  assert.equal(af.geboekt, 3);
  assert.equal(saldi[B], 7000, 'elke post precies een keer, ook als de regels anders gesorteerd terugkomen');
});

test('een SEPA-betaling waar het tarief niet bij past gaat niet half de deur uit', async () => {
  const b = bank({ tarief: 50 });
  const r = await b.k.bankSepaUit({ iban: A, codenaam: 'Vos', centen: 10000, naarIban: DEST, idem: 's1' });
  assert.equal(r.status, 402);
  assert.equal(b.saldo(A), 10000);
});

test('een oude opdracht zonder geboekt tarief geeft geen tarief terug', async () => {
  const b = bank({ tarief: 50 });
  await b.k.bankSepaUit({ iban: A, codenaam: 'Vos', centen: 5000, naarIban: DEST, idem: 's2' });
  const o = b.db.data.betaalOpdrachten[0];
  assert.ok(o.tariefRef && o.tariefCenten === 50);
  const terug = require('../server/kern/bank/uitgang');
  let teruggang;
  const geboekt = [];
  terug({ opdrachten: { registreerTeruggang: (s, f) => { teruggang = f; } }, grootboek: () => [], rekMeta: () => null, seintje() {}, geldModus: 'schaduw',
    boek: x => { geboekt.push(x); return { ok: true, boeking: { id: 'T', ...x } }; }, boekAsync: async x => { geboekt.push(x); return { ok: true, boeking: { id: 'T', ...x } }; } });
  await teruggang({ ...o, tariefRef: null });
  assert.deepEqual(geboekt.map(x => x.soort), ['sepa-terug']);
  geboekt.length = 0;
  await teruggang(o);
  assert.deepEqual(geboekt.map(x => x.soort), ['sepa-terug', 'tarief-terug']);
});

test('de eigen geldgrens geldt voor overboeken, pas, SEPA en batch, samen met RTG Pay', async () => {
  const b = bank({ saldo: 100000 });
  b.k.bankKoppelGrens(wie => (wie === 'Vos' ? { dagMaxCenten: 5000, maandMaxCenten: null, venster: null } : null), () => ({ dag: 1000, maand: 1000 }));
  const over = (naarIban, centen, idem) => b.k.bankOverboek({ vanIban: A, naarIban, centen, codenaam: 'Vos', idem });
  assert.equal((await over(D, 50000, 'a')).ok, true, 'naar een eigen rekening schuiven is geen uitgave');
  assert.equal((await over(B, 3000, 'b')).ok, true);
  const nee = await over(B, 1001, 'c');
  assert.deepEqual([nee.status, nee.code, nee.eigenGrens], [403, 'eigen-grens', 'dagmaximum'], 'tien euro ging al via RTG Pay');
  assert.equal((await b.k.bankSepaUit({ iban: A, codenaam: 'Vos', centen: 1001, naarIban: DEST, idem: 'd' })).status, 403);
  // los passen de posten wel, samen niet
  assert.equal((await run(b, 'e', [{ naarIban: B, centen: 600 }, { naarIban: C, centen: 600 }])).status, 403);
  assert.deepEqual(b.k.bankBesteed('Vos'), { dag: 3000, maand: 3000 });
  assert.equal((await over(B, 1000, 'f')).ok, true, 'tot precies de grens mag het');
});

test('een SEPA-betaling die terugkwam telt niet als uitgegeven', async () => {
  const b = bank();
  const r = await b.k.bankSepaUit({ iban: A, codenaam: 'Vos', centen: 4000, naarIban: DEST, idem: 'g' });
  assert.equal(r.ok, true);
  assert.equal(b.k.bankBesteed('Vos').dag, 4000);
  const o = b.db.data.betaalOpdrachten[0];
  b.k.boek({ van: 'extern:sepa', naar: A, centen: 4000, soort: 'sepa-terug', ref: o.ledgerRef });
  assert.equal(b.k.bankBesteed('Vos').dag, 0);
});
