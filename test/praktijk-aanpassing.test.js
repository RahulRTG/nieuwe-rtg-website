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
/* akkoord telt alleen als eigen veld van de invoer (bedrijf/
   praktijk-aanpassing.js). Een akkoord die ERBIJ hangt aan Object.prototype,
   als gewoon veld of als getter, bevestigt geen wijzigingsvoorstel: 400 en er
   staat geen voorstel. Een eigen 'ja' geeft hetzelfde; een eigen true legt het
   wel vast. */
test('een akkoord die ERBIJ hangt aan Object.prototype bevestigt geen wijzigingsvoorstel', () => {
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const f = fixture(), wie = { id: 'a', naam: 'Ondernemer' };
    const b = { stap: 'wijziging-voorstel', toelichting: 'Gecontroleerd', omschrijving: 'Workshop en verslag', bedragMinor: 15000 };
    const pas = aanpassen({ rid: () => 'id', nu: () => '2026-12-12T10:00:00Z', log() {}, regelStand: () => ({ mag: false, ontbreekt: [] }) }).pasAan;
    Object.defineProperty(Object.prototype, 'akkoord', { configurable: true, ...vorm });
    let r;
    try { r = pas(f.w, wie, f.p, f.x, b); } finally { delete Object.prototype.akkoord; }
    assert.deepEqual([r.status, pas(f.w, wie, f.p, f.x, { ...b, akkoord: 'ja' }).status, f.x.wijzigingen], [400, 400, undefined]);
    assert.equal(pas(f.w, wie, f.p, f.x, { ...b, akkoord: true }).ok, true);
    assert.equal(f.x.wijzigingen.length, 1);
  }
});
/* Een body die ERBIJ hangt aan Object.prototype, als gewoon veld of als
   getter, met akkoord: true als eigen veld erin, bij een verzoek zonder eigen
   body: de route praktijk/stap (bedrijf/praktijk.js) legt geen
   wijzigingsvoorstel vast (400). Tweede geval, de samengestelde vorm: daarbij
   hangen ook alle velden van die body behalve akkoord los ERBIJ (projectId,
   versie, stap, toelichting, omschrijving, bedragMinor en idem), in dezelfde
   vorm: ook 400 en geen voorstel. Dezelfde body als eigen veld legt het
   voorstel wel vast. Zonder server: de echte route en de echte
   praktijk.wijzig, met een nagebootste app en poort. */
test('een body die ERBIJ hangt aan Object.prototype legt via praktijk/stap geen wijzigingsvoorstel vast', async () => {
  const crypto = require('node:crypto');
  for (const vorm of [v => ({ value: v, writable: true, enumerable: true }), v => ({ get: () => v })]) {
    const f = fixture(), paden = new Map(), db = { data: { werkruimtes: {} } };
    const g = { w: f.w, l: { id: 'a', naam: 'Ondernemer' }, rechten: ['werkruimte', 'project', 'klant', 'geld', 'geld.goedkeuren'] };
    require('../server/bedrijf/praktijk')({ db, crypto, save() {}, log() {}, rechtenVan: () => g.rechten, W: () => db.data.werkruimtes,
      app: { post: (pad, ...fn) => paden.set(pad, fn.at(-1)) }, werkPoort: () => g, kern: { auth() {}, bijeen: async fn => fn() },
      rid: () => crypto.randomBytes(8).toString('hex'), nu: () => '2026-12-12T10:00:00Z', dag: () => '2026-12-12',
      regelStand: () => ({ mag: false, ontbreekt: [] }) });
    const roep = async req => { let status = 200; const res = { set() {}, status(n) { status = n; return this; }, json() { return this; } };
      await paden.get('/api/bedrijf/praktijk/stap')(req, res); return status; };
    const erbij = async velden => { for (const [k, v] of Object.entries(velden)) Object.defineProperty(Object.prototype, k, { configurable: true, ...vorm(v) });
      try { return await roep({}); } finally { for (const k of Object.keys(velden)) delete Object.prototype[k]; } };
    const body = { projectId: 'p', versie: 3, stap: 'wijziging-voorstel', akkoord: true, toelichting: 'Gecontroleerd',
      omschrijving: 'Workshop en verslag', bedragMinor: 15000, idem: crypto.randomUUID() }, { akkoord, ...los } = body;
    assert.deepEqual([akkoord, await erbij({ body }), f.x.wijzigingen], [true, 400, undefined], 'hele body: geen wijzigingsvoorstel');
    assert.deepEqual([await erbij({ body, ...los }), f.x.wijzigingen], [400, undefined], 'samengesteld: geen wijzigingsvoorstel');
    assert.deepEqual([await roep({ body }), f.x.wijzigingen.length], [200, 1]);
  }
});
