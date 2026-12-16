'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const B = require('../server/bedrijf/contract-beheer-kern'), { klok } = require('../server/bedrijf/contractklok');
function fixture() {
  const c = { id: 'C', titel: 'Software', wederpartij: 'Leverancier', status: 'actief', eindigt: '2027-01-05', opzegtermijnDagen: 30, waardeCenten: 120000 };
  const g = { rechten: ['recht', 'geld', 'it'], l: { id: 'beheerder' }, w: { contracten: { C: c }, leden: { A: { id: 'A', naam: 'Eigenaar', status: 'actief' }, B: { id: 'B', status: 'uit dienst' } },
    licenties: { Product: { product: 'Product', aantal: 3, toegewezen: ['A', 'B'], kostenPerJaarCenten: 12000 } } } };
  return { c, g };
}
test('beheer leest dezelfde voorwaarden, contractklok en licentietoewijzingen zonder extra kosten te boeken', () => {
  const { c, g } = fixture(); c.beheer = { eigenaarId: 'A', licentieProduct: 'Product' }; const voor = structuredClone(g.w);
  const d = B.beeld(g, c, '2026-12-16'); assert.equal(d.klok.laatsteOpzegdag, '2026-12-06'); assert.equal(d.klok.dagenTotOpzegdag, -10);
  assert.equal(d.licentie.toegewezen, 2); assert.equal(d.licentie.vrij, 1); assert.equal(d.licentie.vertrokkenToewijzingen, 1);
  assert.equal(d.licentie.kostenPerJaarCenten, 12000); assert.deepEqual(g.w, voor);
  const beperkt = B.beeld({ ...g, rechten: ['recht'] }, c, '2026-12-16'); assert.equal(beperkt.licentie, null); assert.deepEqual(beperkt.licenties, []); assert.equal(beperkt.magUitgave, false);
  assert.equal(B.beeld({ ...g, alleenLezen: true }, c, '2026-12-16').magBeheren, false);
  g.w.leden.A.status = 'uit dienst'; assert.equal(B.beeld(g, c, '2026-12-16').eigenaar.actief, false);
});
test('een gemiste opzegdag, gewijzigde bron en onbevoegde licentiekoppeling worden vóór opslag gevangen', () => {
  const { c, g } = fixture(), dag = '2026-12-16', d = B.beeld(g, c, dag);
  const b = { versie: d.versie, eigenaarId: 'A', licentieProduct: 'Product', besluit: 'opzegging-voorbereiden', notitie: 'Gebruik herbeoordelen' };
  const doe = (body, wie = g) => B.voorstel(wie, c, body, dag, dag, s => s);
  assert.equal(doe(b).status, 409); const ok = doe({ ...b, termijnOverschredenAkkoord: true }); assert.equal(ok.termijnOverschreden, true);
  assert.equal(c.beheer, undefined, 'een voorstel schrijft niets');
  assert.equal(doe({ ...b, besluit: 'onderzoeken', versie: 'oud' }).status, 409);
  assert.equal(doe({ ...b, besluit: 'onderzoeken', eigenaarId: 'B' }).status, 400);
  const recht = { ...g, rechten: ['recht'] };
  assert.equal(doe({ ...b, versie: B.beeld(recht, c, dag).versie, besluit: 'onderzoeken' }, recht).status, 403);
  c.beheerHistorie = Array.from({ length: 200 }, () => ({}));
  assert.equal(doe({ ...b, versie: B.beeld(g, c, dag).versie, besluit: 'onderzoeken' }).status, 429);
});
test('een uitgave verwijst naar de huidige actieve afspraak en verandert het contract niet', () => {
  const { c, g } = fixture(), versie = B.beeld(g, c, '2026-12-16').contract.voorwaardenVersie;
  const b = { contractId: c.id, contractVersie: versie }, voor = structuredClone(c);
  assert.deepEqual(B.uitgaveRef(g, b), { contractId: 'C', contractBronVersie: versie }); assert.deepEqual(c, voor);
  assert.equal(B.uitgaveRef({ ...g, rechten: ['geld'] }, b).status, 403);
  c.waardeCenten++; assert.equal(B.uitgaveRef(g, b).status, 409);
  c.status = 'opgezegd'; assert.equal(B.uitgaveRef(g, b).status, 409);
  assert.equal(B.uitgaveRef(g, { ...b, contractId: 'elders' }).status, 404);
});
test('een ongeldige historische contractdatum produceert geen verzonnen deadline of serverfout', () => {
  for (const eindigt of ['onbekend', '2026-02-31', '2026-13-01']) {
    const d = klok({ eindigt, opzegtermijnDagen: 30 }, '2026-12-16');
    assert.equal(d.laatsteOpzegdag, undefined); assert.match(d.stand, /niet bruikbaar/);
  }
  for (const opzegtermijnDagen of ['onbekend', -1, 9000000])
    assert.equal(klok({ eindigt: '2027-01-05', opzegtermijnDagen }, '2026-12-16').laatsteOpzegdag, undefined);
});
