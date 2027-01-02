/* De leenrente loopt per dag over wat nog openstaat, en een lening goedkeuren vraagt
   twee mensen (besluit eigenaar, 30 december 2026). Dit toetst de rekenregel zelf op
   een klok die we verzetten; de weg over HTTP staat in test/bank.test.js. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const DAG = 86400000, IBAN = 'NL00RTGB0000000001', LID = 'Vos';

function bank() {
  const w = { nu: 1700000000000, saldo: 0, data: {}, geboekt: [], weiger: null, bodem: 0 };
  const k = require('../server/kern/bank/krediet')({ db: {}, save() {}, crypto, nu: () => w.nu, d: () => w.data,
    boekAsync: async b => {
      await null;
      if (w.weiger === b.soort) return { status: 409, error: 'geweigerd' };
      w.saldo += (b.naar === IBAN ? 1 : -1) * b.centen; w.geboekt.push(b); return { ok: true };
    },
    rekMeta: () => ({ iban: IBAN, codenaam: LID }), bankregie: {}, seintje() {},
    metIdem: (sleutel, afdruk, werk) => werk(),
    saldoVan: () => w.saldo, bodem: () => w.bodem, MAX_CENTEN: 100000000 });
  w.los = centen => k.bankKredietAflossing({ id: w.id, centen, codenaam: LID });
  w.toon = () => k.bankKredieten(LID).kredieten[0];
  w.lening = () => w.data.bankKredieten[0];
  w.k = k;
  return w;
}
async function metLening(euro) {
  const w = bank();
  w.id = (await w.k.bankKredietAanvraag({ iban: IBAN, euro, looptijdMnd: 12, codenaam: LID })).krediet.id;
  assert.equal((await w.k.bankKredietBesluit({ id: w.id, akkoord: true, door: ['user-1', 'user-2'] })).ok, true);
  w.saldo += 1e8;
  return w;
}

test('goedkeuren vraagt twee verschillende mensen; zonder hen wordt er niets gestort', async () => {
  const w = bank();
  w.id = (await w.k.bankKredietAanvraag({ iban: IBAN, euro: 5000, looptijdMnd: 12, codenaam: LID })).krediet.id;
  for (const door of [undefined, [], ['user-1'], ['user-1', 'user-1'], ['user-1', null]]) {
    assert.equal((await w.k.bankKredietBesluit({ id: w.id, akkoord: true, door })).status, 403);
  }
  assert.equal(w.geboekt.length, 0);
  assert.equal(w.toon().status, 'aangevraagd');
});

test('de rente telt hele dagen over het hele openstaande bedrag', async () => {
  const w = await metLening(5000);
  assert.equal((await w.los(1000)).rentebetaaldCenten, 0, 'dezelfde dag kost niets');
  w.nu += 10 * DAG + DAG / 2;
  // 499.000 cent x 7% x 10/365 = 956,98 cent
  assert.equal(w.toon().renteOpenCenten, 956, 'het lid ziet vooraf wat er openstaat');
  assert.equal((await w.los(100000)).rentebetaaldCenten, 956);
  assert.equal(w.toon().renteOpenCenten, 0);
  assert.equal(w.toon().restCenten, 399000);
});

test('vaak aflossen kost geen cent meer of minder: halve dagen en halve centen blijven staan', async () => {
  const w = await metLening(5000);
  let rente = 0;
  for (let i = 0; i < 730; i++) { w.nu += DAG / 2; rente += (await w.los(1)).rentebetaaldCenten; }
  let stukjes = 0, rest = 500000;
  for (let i = 0; i < 730; i++) { if (i % 2) stukjes += rest * 700; rest -= 1; }
  assert.equal(rente, Math.floor(stukjes / 3650000));
});

test('kijken schrijft niets, en een lening zonder begindatum krijgt achteraf geen rente', async () => {
  const w = await metLening(5000);
  w.nu += 30 * DAG;
  const voor = JSON.stringify(w.lening());
  assert.ok(w.toon().renteOpenCenten > 0);
  assert.equal(JSON.stringify(w.lening()), voor);
  delete w.lening().renteAt; delete w.lening().renteStukjes;
  assert.equal((await w.los(100)).rentebetaaldCenten, 0);
  w.nu += DAG;
  assert.ok(w.toon().renteOpenCenten > 0, 'vanaf dan loopt hij wel');
});

test('de bankronde start de dagrente van een oude lening, een keer en niet met terugwerkende kracht', async () => {
  const w = await metLening(5000);
  delete w.lening().renteAt; delete w.lening().renteStukjes;
  w.nu += 30 * DAG;
  assert.equal(w.k.bankKredietDagrenteStart(), 1);
  assert.equal(w.toon().renteOpenCenten, 0, 'niets over de dagen ervoor');
  w.nu += 10 * DAG;
  assert.equal(w.k.bankKredietDagrenteStart(), 0, 'een volgende ronde zet de teller niet terug');
  // 500.000 cent x 7% x 10/365 = 958,90 cent, zonder dat er ooit is afgelost
  assert.equal(w.toon().renteOpenCenten, 958);
  const nieuw = (await w.k.bankKredietAanvraag({ iban: IBAN, euro: 100, looptijdMnd: 1, codenaam: LID })).krediet.id;
  assert.equal(w.k.bankKredietDagrenteStart(), 0, 'een aanvraag die nog niet is goedgekeurd telt niet mee');
  assert.equal(w.data.bankKredieten.find(k => k.id === nieuw).renteAt, undefined);
});

test('rente en hoofdsom gaan samen of niet, en een geweigerde boeking kost geen rente', async () => {
  const w = await metLening(5000);
  w.nu += 10 * DAG;
  const open = w.toon().renteOpenCenten;
  w.saldo = 1000 + open - 1;
  assert.equal((await w.los(1000)).status, 402);
  w.saldo = 1e8;
  w.weiger = 'kredietrente';
  assert.equal((await w.los(1000)).status, 409);
  assert.equal(w.toon().restCenten, 500000, 'niets afgelost');
  assert.equal(w.toon().renteOpenCenten, open, 'de rente staat nog open');
  w.weiger = 'aflossing';
  assert.equal((await w.los(1000)).status, 409);
  w.weiger = null;
  const r = await w.los(500000);
  assert.equal(r.rentebetaaldCenten, 0, 'al betaalde rente wordt niet nog eens geind');
  assert.equal(r.krediet.status, 'afgelost');
  w.nu += 100 * DAG;
  assert.equal(w.toon().renteOpenCenten, 0, 'een afgeloste lening loopt niet door');
});

test('twee aflossingen tegelijk innen de rente een keer', async () => {
  const w = await metLening(5000);
  w.nu += 10 * DAG;
  const r = await Promise.all([w.los(1000), w.los(1000)]);
  assert.deepEqual(r.map(x => x.status || 200).sort(), [200, 409]);
  assert.equal(w.geboekt.filter(b => b.soort === 'kredietrente').length, 1);
  assert.equal((await w.los(1000)).ok, true, 'daarna kan het weer');
});

test('in een draaiende server zet de bankronde de teller aan en bewaart die', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { startServer, stopNet, wachtOpWaarde } = require('./helper');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dagrente-')), bestand = path.join(map, 'db.json');
  const lees = () => JSON.parse(fs.readFileSync(bestand, 'utf8'));
  const env = { NODE_ENV: 'test', RTG_AI_UIT: '1', SMTP_URL: '', RTG_STORE: 'json', RTG_DATA_DIR: map };
  try {
    await stopNet((await startServer({ env })).child);
    fs.writeFileSync(bestand, JSON.stringify({ ...lees(), bankKredieten: [{ id: 'KROUD', iban: IBAN, codenaam: LID,
      bedragCenten: 500000, restCenten: 500000, looptijdMnd: 12, renteBp: 700, status: 'goedgekeurd', aangevraagd: 1, besluitAt: 1 }] }));
    const voor = Date.now(), srv = await startServer({ env: { ...env, BANK_RONDE_MS: '200' } });
    try { await wachtOpWaarde(() => lees().bankKredieten[0].renteAt, { ms: 10000, wat: 'een bewaarde begindag' }); } finally { await stopNet(srv.child); }
    const k = lees().bankKredieten.find(x => x.id === 'KROUD');
    assert.ok(k.renteAt >= voor && k.renteAt <= Date.now(), 'de teller begint nu en niet bij het oude besluit');
    assert.equal(k.renteStukjes, 0);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});
