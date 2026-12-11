'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { invoer, controleer, metActueleBron } = require('../server/bedrijf/contract-persoon');
const { beeld } = require('../server/bedrijf/contract-tekenen');
function omgeving() {
  const l = { id: 'L', status: 'actief', rtgKey: 'key-1', rtgCodenaam: 'Code-1', rollen: [] };
  const e = { id: 'E', soort: 'employment', entiteit: 'ENT', persoon: 'key-1', van: '2027-01-01', tot: null };
  const g = { w: { entiteitId: 'ENT', leden: { L: l } }, l: { naam: 'HR' }, rechten: ['recht', 'mens'] };
  const kern = { concernWerk: { employmentVind: id => id === e.id ? e : null } };
  return { l, e, g, kern, dag: () => '2026-12-08' };
}
test('onleesbare actuele bron stopt vóór werkpoort en mutatie', async () => {
  for (const db of [{}, { verversVerzoekCollectie() { throw Error('opslag uit'); } }]) {
    let status, body;
    const res = { status(n) { status = n; return this; }, json(b) { body = b; } };
    await metActueleBron({ db }, () => assert.fail('geen handeling op oude bron'))({}, res);
    assert.equal(status, 503); assert.match(body.error, /dienstverbandbron/);
  }
});
test('contractlijst wacht vóór autorisatie op de bevestigde werkruimtestand', async () => {
  const routes = new Map(), w = { contracten: {} };
  let vrij, gestart, poorten = 0, antwoord;
  const bezig = new Promise(resolve => { gestart = resolve; });
  const vers = new Promise(resolve => { vrij = resolve; });
  const db = { async verversVerzoekCollectie(sleutel, opties) {
    assert.equal(sleutel, 'werkruimtes'); assert.equal(opties.bewaarLezing, true);
    gestart(); await vers;
    w.contracten.C = { id: 'C', titel: 'Bevestigd', soort: 'arbeid', status: 'concept' };
  } };
  require('../server/bedrijf/contract')({ db, app: { post: (p, f) => routes.set(p, f) },
    dag: () => '2026-12-11', startBron() {}, werkPoort() { poorten++; return { w }; } });
  const lees = routes.get('/api/bedrijf/contracten');
  const loopt = lees({ body: {} }, { json(b) { antwoord = b; } });
  try {
    assert.equal(poorten, 0, 'geen autorisatie voordat de verse stand is gelezen');
    await bezig;
    assert.equal(poorten, 0); assert.equal(antwoord, undefined);
  } finally { vrij(); }
  await loopt;
  assert.equal(poorten, 1); assert.equal(antwoord.contracten[0].id, 'C');
  db.verversVerzoekCollectie = async () => { throw Error('PG weg'); };
  let status;
  await lees({ body: {} }, { status(n) { status = n; return this; }, json(b) { antwoord = b; } });
  assert.equal(status, 503); assert.equal(poorten, 1, 'geen inzage op de oude stand bij opslaguitval');
});
test('een geplande arbeidsrelatie koppelt op geverifieerde identiteit en dezelfde entiteit', () => {
  const s = omgeving(), voor = structuredClone([s.g, s.e]);
  const body = { medewerkerId: 'L', employmentId: 'E' };
  assert.deepEqual(invoer(s.g, body, null, 'arbeid', s.kern, s.dag), body);
  assert.deepEqual([s.g, s.e], voor, 'koppelen creëert geen rol of dienstverband');
  s.e.persoon = s.l.rtgCodenaam;
  assert.equal(controleer(s.g, 'L', 'E', s.kern, s.dag), null);
  assert.notEqual(beeld({ id: 'C', medewerkerId: 'L', employmentId: 'E' }).voorwaardenVersie,
    beeld({ id: 'C', medewerkerId: 'L', employmentId: 'ander' }).voorwaardenVersie);
});
test('geen naamkoppeling, mandaat, vreemd bedrijf, verlopen dienstverband of ontbrekende bron', () => {
  for (const wijziging of [{ persoon: 'Dezelfde naam' }, { persoon: 'andere-key' },
    { entiteit: 'ANDER' }, { soort: 'mandaat' }]) {
    const s = omgeving(); Object.assign(s.e, wijziging);
    assert.equal(controleer(s.g, 'L', 'E', s.kern, s.dag).status, 404);
  }
  const s = omgeving();
  assert.equal(controleer(s.g, 'L', 'onbekend', s.kern, s.dag).status, 404);
  assert.equal(controleer(s.g, 'L', 'E', {}, s.dag).status, 503);
  s.e.tot = '2026-12-07';
  assert.equal(controleer(s.g, 'L', 'E', s.kern, s.dag).status, 409);
  s.e.tot = '2026-12-08';
  assert.equal(controleer(s.g, 'L', 'E', s.kern, s.dag), null);
  delete s.l.rtgKey;
  assert.equal(controleer(s.g, 'L', 'E', s.kern, s.dag).status, 409);
});
test('wijzigen of loskoppelen vraagt personeelsinzage en behoudt geen strijdige verwijzing', () => {
  const s = omgeving(), oud = { medewerkerId: 'L', employmentId: 'E' };
  s.g.rechten = ['recht'];
  assert.equal(invoer(s.g, { employmentId: null }, oud, 'arbeid', s.kern, s.dag).status, 403);
  s.g.rechten.push('mens');
  assert.equal(invoer(s.g, { medewerkerId: null }, oud, 'arbeid', s.kern, s.dag).status, 409);
  assert.equal(invoer(s.g, {}, oud, 'leverancier', s.kern, s.dag).status, 400);
  assert.deepEqual(invoer(s.g, { medewerkerId: null, employmentId: null }, oud, 'arbeid', s.kern, s.dag),
    { medewerkerId: null, employmentId: null });
});
test('de echte contractschrijver en tekenroute hercontroleren de bestaande employmentbron', () => {
  const s = omgeving(), routes = new Map(); let saves = 0;
  const ctx = { app: { post: (p, f) => routes.set(p, f) }, werkPoort: () => s.g,
    kern: s.kern, dag: s.dag, nu: () => 'nu', rid: () => 'C',
    schoon: (v, n) => String(v || '').slice(0, n), eigenVeld: (o, k) => Object.hasOwn(o, k) ? o[k] : null,
    save: () => saves++, startBron() {}, log() {},
    regelHerwaardeer: () => ({ ontbreekt: [] }), regelHerzie: () => ({ ontbreekt: [], handtekeningenCompleet: false }) };
  require('../server/bedrijf/contract')(ctx);
  function roep(p, body) {
    let status = 200, antwoord;
    routes.get('/api/bedrijf/contract/' + p)({ body }, { status(n) { status = n; return this; }, json(b) { antwoord = b; } });
    return { status, body: antwoord };
  }
  const b = { titel: 'Arbeid', wederpartij: 'Naam', soort: 'arbeid', medewerkerId: 'L', employmentId: 'E' };
  assert.equal(roep('zet', b).status, 200);
  const c = s.g.w.contracten.C, versie = beeld(c).voorwaardenVersie;
  const voor = structuredClone(c);
  s.g.w.entiteitId = 'ANDER';
  assert.equal(roep('teken', { contractId: 'C', naam: 'HR', partij: 'wij', voorwaardenVersie: versie }).status, 404);
  assert.deepEqual(c, voor); assert.equal(saves, 1);
  s.g.w.entiteitId = 'ENT';
  assert.equal(roep('teken', { contractId: 'C', naam: 'HR', partij: 'wij', voorwaardenVersie: versie }).status, 200);
  assert.equal(c.handtekeningen.length, 1); assert.equal(saves, 2);
  assert.deepEqual(s.l.rollen, []);
});
