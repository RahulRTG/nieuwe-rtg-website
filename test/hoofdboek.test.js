/* HET HOOFDBOEK over RTG Pay en RTG Rekening (server/kern/bank/hoofdboek.js).
   Draai los: node --test test/hoofdboek.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const H = require('../server/kern/bank/hoofdboek');
const NU = 1e12, IBAN = 'NL00RTGB0000000001', oud = NU - 3600000;
const r = (van, naar, centen, ref, at = oud) => ({ van, naar, centen, ref, at });
function boek(naam, regels, max = 1000) {
  const s = {}; for (const x of regels) { s[x.van] = (s[x.van] || 0) - x.centen; s[x.naar] = (s[x.naar] || 0) + x.centen; }
  return H.deelbeeld(naam, s, [...regels].sort((a, b) => b.at - a.at), max);
}
const stand = (pay, bank, nu = NU) => H.stand({ pay: boek('pay', pay), bank: boek('bank', bank), isRekening: i => i === IBAN, nu });
const storting = r('extern:kaart', IBAN, 10000), helft = ref => [r('extern:bank', 'lid:A', 2500, ref)], uit = ref => [storting, r(IBAN, 'extern:pay', 2500, ref)];

test('een hele overgang valt weg en het klantgeld is gelijk aan wat er binnenkwam', () => {
  const s = stand(helft('brug:1'), uit('brug:1'));
  assert.equal(s.klopt, true); assert.equal(s.klantCenten, 10000); assert.equal(s.buitenCenten, 10000); assert.equal(s.nietGedektCenten, 0);
});
test('een halve overgang valt op, terwijl beide deelboeken apart gewoon sluiten', () => {
  const s = stand([], uit('brug:1'));
  assert.deepEqual(s.deelboeken, { pay: 0, bank: 0 }); assert.equal(s.klopt, false); assert.equal(s.brugCenten, 2500);
  assert.deepEqual(s.openOvergangen.map(o => [o.ref, o.bedragCenten, o.boeken]), [['brug:1', 2500, ['bank']]]);
});
test('twee halve overgangen die elkaar opheffen in het saldo, vallen toch op', () => {
  const s = stand(helft('brug:2'), uit('brug:1'));
  assert.equal(s.brugCenten, 0); assert.equal(s.openOvergangen.length, 2); assert.equal(s.klopt, false);
});
test('een teruggedraaide overgang en een die nog loopt, zijn geen fout', () => {
  assert.equal(stand([], [...uit('brug:1'), r('extern:pay', IBAN, 2500, 'brug:1')]).klopt, true);
  assert.equal(stand([], [storting, r(IBAN, 'extern:pay', 2500, 'brug:1', NU - 1000)]).openOvergangen.length, 0);
});
test('een overgang van voor het kenmerk telt, en een afgekapte lijst geeft geen vals alarm', () => {
  const s = stand(helft(null), uit(null)); assert.equal(s.klopt, true); assert.equal(s.overgangenZonderKenmerk, 2);
  const pay = H.deelbeeld('pay', { 'lid:A': 2500, 'extern:bank': -2500 }, [r('extern:bank', 'lid:A', 1, null, NU - 10), r('lid:A', 'extern:bank', 1, null, NU - 11)], 2);
  assert.equal(H.stand({ pay, bank: boek('bank', uit('brug:1')), isRekening: i => i === IBAN, nu: NU }).klopt, true);
});
test('klantgeld, eigen geld en leningen staan uit elkaar', () => {
  const s = stand([r('extern:oplaad', 'lid:A', 9000), r('lid:A', 'extern:tegoed', 1000), r('lid:A', 'extern:treasury', 500), r('lid:A', 'partner:Z', 700), r('partner:Z', 'rtg:betaaldienst', 100)], []);
  assert.equal(s.klantCenten, 8400, 'de cadeaubon is nog van de klant'); assert.equal(s.eigenCenten, 600); assert.equal(s.buitenCenten, 9000); assert.equal(s.klopt, true);
  const rood = stand([], [r(IBAN, 'extern:sepa', 300)]); assert.equal(rood.kredietCenten, 300); assert.equal(rood.klantCenten, 0);
  assert.equal(stand([], [r('extern:emissie', IBAN, 400)]).nietGedektCenten, 400, 'eigen emissie is geen geld bij de partner');
});
test('een niet ingedeelde rekening houdt het hoofdboek open', () => {
  const s = stand([r('extern:oplaad', 'nieuw:X', 100)], []); assert.equal(s.klopt, false); assert.equal(s.onbekend[0].rekening, 'nieuw:X');
  assert.equal(stand([], [r('extern:kaart', 'NL99ONBEKEND', 100)]).klopt, false);
});
test('elke vaste externe rekening die de code gebruikt, is ingedeeld', () => {
  const namen = new Set(); const loop = m => { for (const e of fs.readdirSync(m, { withFileTypes: true })) { const p = path.join(m, e.name);
    if (e.isDirectory()) { if (!['data', 'node_modules', 'spellen'].includes(e.name)) loop(p); } else if (p.endsWith('.js')) for (const x of fs.readFileSync(p, 'utf8').matchAll(/'(extern:[a-z][a-z-]*)'/g)) namen.add(x[1]); } };
  loop(path.join(__dirname, '../server')); assert.ok(namen.size >= 12, String(namen.size));
  assert.deepEqual([...namen].filter(n => !['pay', 'bank'].some(b => H.klasse(b, n, 1, () => false))), []);
});
test('de echte brug geeft beide helften hetzelfde kenmerk, ook bij terugdraaien', async () => {
  const { MAX, metIdem } = { MAX: 500000, metIdem: async (_s, _a, werk) => werk() }, pay = [], bank = [storting]; let stuk = false;
  const doe = lijst => async b => { if (stuk && lijst === pay) return { status: 502, error: 'stil' }; lijst.push({ ...b, at: oud }); return { ok: true }; };
  const brug = require('../server/kern/bank/walletbrug')({ boekAsync: doe(bank), rekMeta: () => ({ codenaam: 'A' }), saldoVan: () => 0, seintje() {}, metIdem, pay: { MAX_CENTEN: MAX, boekAsync: doe(pay) } });
  const naar = idem => brug.bankBankNaarWallet({ iban: IBAN, codenaam: 'A', centen: 100, idem });
  assert.equal((await naar('x')).ok, true); await naar(null); assert.equal(new Set(pay.map(b => b.ref)).size, 2);
  stuk = true; assert.equal((await naar('y')).status, 502);
  const s = stand(pay, bank); assert.equal(s.klopt, true, JSON.stringify(s)); assert.equal(s.overgangenZonderKenmerk, 0);
  bank.pop(); assert.equal(stand(pay, bank).openOvergangen.length, 1, 'mislukt ook het terugdraaien, dan staat het er');
});
test('op een echte server sluit het hoofdboek en ziet het kantoor het', async () => {
  const f = await require('./lib/bankingos')();
  try { const g = await f.ok('/api/office/bank/gezond', {}, f.eigenaar); assert.equal(g.hoofdboek.klopt, true, JSON.stringify(g.hoofdboek)); assert.equal(typeof g.hoofdboek.klantCenten, 'number'); } finally { await f.sluit(); }
});
