'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const aanpassen = require('../server/bedrijf/praktijk-aanpassing'), budget = require('../server/bedrijf/ondernemen-budget');
const geld = require('../server/bedrijf/ondernemen-geld');
function fixture() {
  let nummer = 0;
  const x = { stand: 'bevestigd', versie: 3, voorstel: 'Workshop', bedragMinor: 12000, valuta: 'EUR', decimalen: 2,
    akkoord: { door: 'a', toelichting: 'Klant akkoord', at: '2026-12-12' } };
  const p = { id: 'p', praktijkRef: 'k', budgetCenten: 0 }, w = { code: 'A', kansen: { k: { praktijk: x } }, projecten: { p }, taken: {}, uitgaven: {} };
  const actor = { id: 'a', naam: 'Ondernemer' }, ctx = { rid: () => 'id' + ++nummer, nu: () => '2026-12-12T10:00:00Z', log() {},
    regelStand: (w2, soort, u) => ({ mag: !!u.goedgekeurd, ontbreekt: [] }) };
  const pas = aanpassen(ctx).pasAan, g = () => geld({ regelStand: ctx.regelStand, betalen: { beeld: () => ({}) } })(w, p, x, Object.values(w.taken), Object.values(w.uitgaven));
  const doe = (stap, b = {}) => pas(w, actor, p, x, { stap, akkoord: true, toelichting: 'Gecontroleerd', ...b });
  return { w, p, x, doe, g, beeld: () => budget(p, g()) };
}
test('wijziging bewaart oude acceptatie, vraagt actueel akkoord en bewaart ook afwijzingen', () => {
  const f = fixture();
  assert.equal(f.doe('wijziging-voorstel', { omschrijving: 'Workshop en verslag', bedragMinor: 15000 }).ok, true);
  assert.equal(f.x.bedragMinor, 12000); assert.equal(f.x.voorstel, 'Workshop');
  assert.equal(f.doe('wijziging-voorstel', { omschrijving: 'Tweede', bedragMinor: 100 }).status, 409);
  f.x.versie++;
  assert.equal(f.doe('wijziging-akkoord', { wijzigingId: f.x.wijzigingen[0].id }).status, 409);
  assert.equal(f.doe('wijziging-afwijzen', { wijzigingId: f.x.wijzigingen[0].id }).ok, true);
  assert.equal(f.x.bedragMinor, 12000);
  assert.equal(f.doe('wijziging-voorstel', { omschrijving: 'Workshop en verslag', bedragMinor: 15000 }).ok, true);
  assert.equal(f.doe('wijziging-akkoord', { wijzigingId: f.x.wijzigingen[1].id, toelichting: 'Nieuwe klantbevestiging' }).ok, true);
  assert.equal(f.x.bedragMinor, 15000); assert.equal(f.w.kansen.k.bedragCenten, 15000);
  assert.equal(f.x.wijzigingen[1].van.akkoord.toelichting, 'Klant akkoord');
  assert.equal(f.x.wijzigingen[0].stand, 'afgewezen');
});
test('factuur, betaalverzoek, betaaldossier, gesloten werk en ontbrekende bevestiging blokkeren aanpassing', () => {
  for (const [veld, waarde] of [['factuurRef','f'],['betalingRef','b'],['betaalVerzoek',{}],['stand','uitgevoerd']]) {
    const f = fixture(); f.x[veld] = waarde;
    assert.equal(f.doe('wijziging-voorstel', { omschrijving: 'Meer', bedragMinor: 15000 }).status, 409);
  }
  const f = fixture(); assert.equal(f.doe('wijziging-voorstel', { omschrijving: 'Meer', bedragMinor: 15000, akkoord: false }).status, 400);
});
test('budget onderscheidt ongedekte verplichting en uitgave zonder dubbeltelling; bronwijziging veroudert verwachting', () => {
  const f = fixture(); assert.equal(f.beeld().bedragMinor, null); assert.equal(f.beeld().bekendeBasisMinor, null);
  f.w.taken.t = { id: 't', projectId: 'p', titel: 'Zaal', externeAfspraak: { stand: 'bevestigd', bedragMinor: 2000, valuta: 'EUR', decimalen: 2 } };
  assert.equal(f.beeld().ongedekteVerplichtingenMinor, 2000);
  f.w.uitgaven.u = { id: 'u', projectId: 'p', leveranciersTaakId: 't', waardeCenten: 2000 };
  const b = f.beeld(); assert.equal(b.ongedekteVerplichtingenMinor, 0); assert.equal(b.wachtendeUitgavenMinor, 2000); assert.equal(b.bekendeBasisMinor, 2000);
  assert.equal(f.doe('budget', { budgetMinor: 5000, resterendMinor: 4000, kostenBron: b.kostenBron }).ok, true);
  assert.equal(f.beeld().totaalVerwachtMinor, 6000); assert.equal(f.beeld().ruimteMinor, -1000);
  f.w.uitgaven.u.goedgekeurd = true;
  assert.equal(f.beeld().verwachtingActueel, false); assert.equal(f.beeld().totaalVerwachtMinor, null);
  assert.equal(f.doe('budget', { budgetMinor: 5000, resterendMinor: 0, kostenBron: b.kostenBron }).status, 409);
  assert.equal(f.doe('budget', { budgetMinor: 5000, resterendMinor: 0, kostenBron: f.beeld().kostenBron }).ok, true);
  assert.equal(f.p.budgetHistorie.length, 2); assert.equal(f.beeld().totaalVerwachtMinor, 2000);
  f.w.uitgaven.u.waardeCenten = 1500;
  assert.equal(f.beeld().bekendeBasisMinor, null, 'verschil vraagt afstemming, geen dubbel geteld totaal');
});
