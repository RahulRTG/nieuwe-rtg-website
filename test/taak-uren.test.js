'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function fixture() {
  const w = { taken: { a: { id: 'a', projectId: 'p' }, b: { id: 'b', projectId: 'p' } } };
  const g = { w, l: { id: 'mens', naam: 'Schrijver' }, rechten: ['project', 'geld.goedkeuren'] };
  const ander = { ...g, l: { id: 'controleur', naam: 'Controleur' } };
  const u = require('../server/bedrijf/taak-uren')({ crypto, nu: () => '2026-12-12T12:00:00Z', dag: () => '2026-12-12', log() {}, save() {} });
  const b = { taakId: 'a', minuten: 120, datum: '2026-12-12', factureerbaar: true, omschrijving: 'Advies' };
  return { w, g, ander, u, b };
}
test('persoon, daglimiet en expliciete factureerbaarheid worden getoetst over alle taken', () => {
  const { g, u, b } = fixture();
  for (const delta of [{ minuten: 1.5 }, { minuten: 0 }, { datum: '2026-02-31' }, { datum: '2026-12-13' }, { factureerbaar: null }]) assert.ok(u.schrijf(g, { ...b, ...delta }).error);
  assert.equal(u.schrijf(g, { ...b, minuten: 1400 }).ok, true);
  assert.equal(u.schrijf(g, { ...b, taakId: 'b', minuten: 41 }).status, 409);
  assert.equal(u.schrijf({ ...g, directie: true }, b).status, 403);
});
test('tweede persoon beoordeelt; correctie bewaart historie en vraagt nieuwe goedkeuring', () => {
  const { g, ander, u, b, w } = fixture(), r = u.schrijf(g, b).regel;
  const wijzig = { taakId: 'a', regelId: r.id, versie: 1, handeling: 'goedkeuren', reden: 'Werk gecontroleerd' };
  assert.equal(u.wijzig(g, wijzig).status, 403);
  assert.equal(u.wijzig(ander, wijzig).ok, true); assert.equal(r.status, 'goedgekeurd');
  assert.equal(u.wijzig(g, { ...b, ...wijzig, versie: 2, handeling: 'correctie', minuten: 90, reden: 'Pauze verwijderd' }).ok, true);
  assert.equal(r.status, 'ingediend'); assert.equal(r.historie.length, 2);
  const opslag = require('../server/db/merge').merge3({ r: { ...r, historie: r.historie.slice(0, 1) } }, { r }, { r: { ...r, historie: r.historie.slice(0, 1) } });
  assert.deepEqual(opslag.r.historie, r.historie, 'de opslag bewaart elke versie, ook met een gedeelde regel');
  assert.equal(r.historie[1].minuten, 120); assert.equal(w.taken.a.uren, 1.5);
  assert.equal(u.wijzig(ander, { ...wijzig, versie: 2 }).status, 409);
  assert.equal(u.wijzig(ander, { ...wijzig, versie: 3 }).ok, true);
  const link = require('../server/bedrijf/taak-uren-factuur');
  const gekozen = link.kies(w, 'p', [r.id]); assert.equal(gekozen.ok, true);
  assert.equal(link.kies(w, 'ander-project', [r.id]).status, 409);
  assert.equal(link.kies(w, 'p', [r.id, r.id]).status, 400);
  link.verbind(w, gekozen.regels, 'FACTUUR');
  assert.equal(link.kies(w, 'p', [r.id]).status, 409);
  assert.equal(u.wijzig(g, { ...b, ...wijzig, versie: r.versie, handeling: 'correctie' }).status, 409);
});
test('enkele minuten blijven precies genoeg voor de bestaande projectkostensom', () => {
  const { g, u, b, w } = fixture(); u.schrijf(g, { ...b, minuten: 5 });
  const model = require('../server/bedrijf/projectbeeld')({ dag: () => '2026-12-12', KOLOMMEN: [], WERKVORMEN: [] });
  const beeld = model.voortgang(w, { id: 'p', uurtariefCenten: 6000 });
  assert.equal(beeld.kostenCenten, 500);
});
/* Een body die ERBIJ hangt aan Object.prototype, als gewoon veld of als
   getter, met de inhoud als eigen veld erin, bij een verzoek zonder eigen
   body: de routes uren/schrijf, taak/uren en uren/wijzig
   (bedrijf/taak-uren-routes.js) leggen geen urenregel, geen goedkeuring en
   geen correctie vast (400, en 404 bij taak/uren). Dezelfde body als eigen
   veld doet dat telkens wel. Zonder server: de echte routes, de echte uren en
   de echte praktijk.wijzig, met een nagebootste app en poort. */
test('een body die ERBIJ hangt aan Object.prototype legt via de urenroutes geen urenregel, goedkeuring of correctie vast', async () => {
  for (const vorm of [v => ({ value: v, writable: true, enumerable: true }), v => ({ get: () => v })]) {
    const { w, g, ander, b } = fixture(), paden = new Map(); let wie = g;
    const basis = { app: { post: (pad, ...fn) => paden.set(pad, fn.at(-1)) }, kern: { auth() {}, bijeen: async fn => fn() }, werkPoort: () => wie, crypto,
      db: { data: { werkruimtes: {} } }, save() {}, log() {}, rechtenVan: () => wie.rechten, W: () => ({}), regelStand: () => ({ mag: false, ontbreekt: [] }),
      rid: () => 'r', nu: () => '2026-12-12T12:00:00Z', dag: () => '2026-12-12' };
    require('../server/bedrijf/taak-uren-routes')({ ...basis, praktijk: require('../server/bedrijf/praktijk')(basis).praktijk });
    const roep = async (pad, req) => { let status = 200; const res = { set() {}, status(n) { status = n; return this; }, json() { return this; } };
      await paden.get('/api/bedrijf/' + pad)(req, res); return status; };
    const erbij = async (pad, body) => { Object.defineProperty(Object.prototype, 'body', { configurable: true, ...vorm(body) });
      try { return await roep(pad, {}); } finally { delete Object.prototype.body; } };
    const regel = () => w.taken.a.urenlijst[0], schrijf = { ...b, idem: crypto.randomUUID() }, oud = { taakId: 'a', uren: 0.5 };
    assert.deepEqual([await erbij('uren/schrijf', schrijf), await erbij('taak/uren', oud), w.taken.a.urenlijst], [400, 404, undefined], 'geen urenregel');
    assert.deepEqual([await roep('uren/schrijf', { body: schrijf }), await roep('taak/uren', { body: oud }), w.taken.a.urenlijst.length], [200, 200, 2]);
    const keur = { taakId: 'a', regelId: regel().id, versie: 1, handeling: 'goedkeuren', reden: 'Werk gecontroleerd', idem: crypto.randomUUID() };
    wie = ander;
    assert.deepEqual([await erbij('uren/wijzig', keur), regel().status, regel().versie], [400, 'ingediend', 1], 'geen goedkeuring');
    assert.deepEqual([await roep('uren/wijzig', { body: keur }), regel().status, regel().versie], [200, 'goedgekeurd', 2]);
    const corrigeer = { ...b, regelId: regel().id, versie: 2, handeling: 'correctie', minuten: 90, reden: 'Pauze verwijderd', idem: crypto.randomUUID() };
    wie = g;
    assert.deepEqual([await erbij('uren/wijzig', corrigeer), regel().minuten, regel().historie.length], [400, 120, 1], 'geen correctie');
    assert.deepEqual([await roep('uren/wijzig', { body: corrigeer }), regel().minuten, regel().historie.length], [200, 90, 2]);
  }
});
