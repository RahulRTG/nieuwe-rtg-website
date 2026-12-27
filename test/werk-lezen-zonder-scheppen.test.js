/* Werkelijke handlers en goedkeuringsberekening, geen HTTP-montageclaim.
   Alleen de toegangsgrens en infrastructuur zijn in deze proef vervangen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
function wereld(w = {}) {
  const routes = new Map(), bronnen = new Map(); let saves = 0;
  const ctx = {
    app: { post: (pad, fn) => routes.set(pad, fn) }, save: () => saves++,
    schoon: (v, n) => String(v ?? '').trim().slice(0, n), nu: () => '2026-12-08T12:00:00Z',
    dag: () => '2026-12-08', rid: () => 'nieuw', log: () => {}, kern: {},
    werkPoort: () => ({ w, l: { id: 'mens', naam: 'Mens' }, rechten: ['project', 'geld'] }),
    eigenVeld: (obj, key) => Object.hasOwn(obj, key) ? obj[key] : null,
    startBron: (naam, recht, fn) => bronnen.set(naam, fn)
  };
  Object.assign(ctx, require('../server/bedrijf/project')(ctx));
  Object.assign(ctx, require('../server/bedrijf/bouw')(ctx));
  Object.assign(ctx, require('../server/bedrijf/regels')(ctx));
  Object.assign(ctx, require('../server/bedrijf/entiteitkoppeling')(ctx));
  Object.assign(ctx, require('../server/bedrijf/tekengrens')(ctx));
  Object.assign(ctx, require('../server/bedrijf/zaakafdelingen')(ctx));
  Object.assign(ctx, require('../server/bedrijf/samentekenen')(ctx));
  Object.assign(ctx, require('../server/bedrijf/uitgave')(ctx));
  Object.assign(ctx, require('../server/bedrijf/regelpoort')(ctx));
  return { w, ctx, saves: () => saves, start: naam => bronnen.get(naam)({ w }), roep(pad, body = {}) {
    let status = 200, antwoord;
    routes.get('/api/bedrijf/' + pad)({ body }, { status(n) { status = n; return this; }, json(v) { antwoord = v; } });
    return { status, body: antwoord };
  } };
}
for (const pad of ['project', 'uitgaven', 'releases', 'regels']) {
  test(pad + ' lezen maakt geen ontbrekende opslag aan', () => {
    const w = wereld();
    assert.equal(w.roep(pad).status, 200);
    assert.deepEqual(w.w, {});
    assert.equal(w.saves(), 0);
  });
}
test('geweigerde project-, uitgave-, issue- en releasehandelingen scheppen niets', () => {
  for (const [pad, body] of [
    ['project', { projectId: 'mist' }], ['project/wijzig', { projectId: 'mist' }],
    ['project/mijlpaal', { projectId: 'mist' }], ['project/risico', { projectId: 'mist' }],
    ['uitgave/betaald', { id: 'mist' }], ['issue/stand', { issueId: 'mist' }],
    ['release/terug', { releaseId: 'mist' }], ['regel/weg', { regelId: 'mist' }],
    ['issue/maak', { titel: 'Bug', repoId: 'mist' }], ['issue/maak', { titel: 'Bug', ticketId: 'mist' }]
  ]) {
    const w = wereld();
    assert.equal(w.roep(pad, body).status, 404, pad);
    assert.deepEqual(w.w, {}, pad);
    assert.equal(w.saves(), 0, pad);
  }
});
test('geweigerde productieregistratie maakt ook geen issues of releases aan', () => {
  const w = wereld();
  assert.equal(w.roep('release/maak', { versie: '1', omgeving: 'productie', issueIds: ['mist'] }).status, 400);
  assert.deepEqual(w.w, {}); assert.equal(w.saves(), 0);
});
test('projectvoortgang is geteld, bewaart de bron en maakt geen takenbak aan', () => {
  const w = wereld({ projecten: { p: { id: 'p', werkvorm: 'software', budgetCenten: 10000, uurtariefCenten: 5000 } } });
  const voor = JSON.stringify(w.w);
  assert.equal(w.roep('project', { projectId: 'p' }).body.voortgang.deel, null);
  assert.equal(JSON.stringify(w.w), voor);
  w.w.taken = { a: { projectId: 'p', kolom: 'klaar', uren: 1 }, b: { projectId: 'p', kolom: 'bezig', uren: 2, deadline: '2026-12-07' } };
  const bron = JSON.stringify(w.w), v = w.roep('project', { projectId: 'p' }).body.voortgang;
  assert.equal(v.deel, 50); assert.equal(v.teLaat, 1);
  assert.equal(v.kostenCenten, 15000); assert.equal(v.overBudget, 5000);
  assert.equal(w.roep('project', { werkvorm: 'horeca-implementatie' }).body.aantal, 0);
  assert.equal(JSON.stringify(w.w), bron); assert.equal(w.saves(), 0);
});
test('uitgavestand gebruikt de echte regels zonder opslagaanmaak en bewaart functiescheiding', () => {
  const leeg = wereld();
  assert.equal(leeg.start('uitgaven').wachtOpGoedkeuring, 0);
  assert.deepEqual(leeg.w, {});
  /* Een goedkeuring telt sinds de bewaking van ingetrokken goedkeuringen alleen
     als de goedkeurder NU een actief lid is dat dit recht draagt, en alleen voor
     het bedrag waarop hij is gegeven (server/bedrijf/uitgave-bewaking.js). De
     wereld draagt dus een echt lid met een rol, en de goedkeuring haar bedrag. */
  const w = wereld({ leden: { mens: { id: 'mens', status: 'actief', rollen: [{ id: 'directie', at: '2026-01-01' }] } },
    uitgaven: { u: { id: 'u', waardeCenten: 1250, door: { lidId: 'ander', naam: 'Indiener' }, at: '2026-12-08', goedkeuringen: [] } } });
  const voor = JSON.stringify(w.w), u = w.roep('uitgaven').body.uitgaven[0];
  assert.equal(u.bedrag, '12.50'); assert.equal(u.stand, 'wacht op goedkeuring');
  assert.deepEqual(u.ontbreekt, ['geld.goedkeuren']);
  assert.equal(w.start('uitgaven').wachtOpGoedkeuring, 1);
  assert.equal(JSON.stringify(w.w), voor); assert.equal(w.saves(), 0);
  /* Een goedkeuring zonder bedrag, of van iemand die hier geen lid is, telt niet. */
  w.w.uitgaven.u.goedkeuringen.push({ recht: 'geld.goedkeuren', lidId: 'mens', naam: 'Mens' });
  assert.equal(w.roep('uitgaven').body.uitgaven[0].stand, 'wacht op goedkeuring');
  w.w.uitgaven.u.goedkeuringen[0] = { recht: 'geld.goedkeuren', lidId: 'vreemd', naam: 'Vreemd', bijWaardeCenten: 1250 };
  assert.equal(w.roep('uitgaven').body.uitgaven[0].stand, 'wacht op goedkeuring');
  w.w.uitgaven.u.goedkeuringen[0] = { recht: 'geld.goedkeuren', lidId: 'mens', naam: 'Mens', bijWaardeCenten: 1250 };
  assert.equal(w.roep('uitgaven').body.uitgaven[0].stand, 'goedgekeurd');
  assert.equal(w.ctx.keurGrendel({ w: w.w, l: { id: 'ander' } }, 'uitgave', w.w.uitgaven.u, 'geld.goedkeuren').status, 409);
});
test('releaselijst bewaart rollbackhistorie, filter, sortering en begrenzing', () => {
  const releases = {};
  for (let i = 0; i < 205; i++) releases[i] = { id: String(i), omgeving: 'test', at: String(i).padStart(3, '0'), teruggedraaid: i === 0 };
  releases.prod = { id: 'prod', omgeving: 'productie', at: '999', teruggedraaid: true };
  const w = wereld({ releases }), voor = JSON.stringify(w.w), r = w.roep('releases', { omgeving: 'test' }).body;
  assert.equal(r.aantal, 205); assert.equal(r.releases.length, 200);
  assert.equal(r.releases[0].id, '204'); assert.equal(r.teruggedraaid, 1);
  assert.equal(w.roep('releases', { omgeving: 'productie' }).body.releases[0].id, 'prod');
  assert.equal(JSON.stringify(w.w), voor); assert.equal(w.saves(), 0);
});
