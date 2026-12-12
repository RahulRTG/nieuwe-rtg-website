'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { controleer } = require('../server/bedrijf/contract-persoon');
const { beeld, monteer } = require('../server/bedrijf/contract-tekenen');

test('Concern-bron en contractroute: beëindigen blokkeert een eerder gelezen tekenkeuze zonder bijwerkingen', () => {
  const db = { data: {}, writable: true }, routes = new Map();
  let datum = '2026-12-08', saves = 0;
  const dag = () => datum, save = () => saves++;
  const schoon = (v, n) => String(v ?? '').trim().slice(0, n);
  const concern = require('../server/kern/concern')({ db, save, crypto, schoon,
    findSupplier: () => null, vandaag: dag,
    bewerkCollectie: require('../server/db/collectie-bewerken')({ store: 'json', db, save }) });
  const kern = { concernWerk: { employmentVind: concern.employmentVind } };
  const ent = concern.entiteitNieuw('eigenaar', { naam: 'Test BV', land: 'NL', rechtsvorm: 'bv' }).entiteit;
  const e = concern.employmentNieuw({ persoon: 'lid-sleutel', entiteit: ent.id,
    rol: 'Medewerker', van: '2026-12-01' }).employment;
  const l = { id: 'L', status: 'actief', rtgKey: 'lid-sleutel', rollen: [] };
  const c = { id: 'C', soort: 'arbeid', medewerkerId: l.id, employmentId: e.id, status: 'concept' };
  const g = { w: { entiteitId: ent.id, leden: { L: l }, contracten: { C: c } }, l: { naam: 'HR' } };
  assert.equal(controleer(g, l.id, e.id, kern, dag), null);
  const versie = beeld(c).voorwaardenVersie;
  monteer({ app: { post: (p, f) => routes.set(p, f) }, werkPoort: () => g, kern, dag, schoon,
    eigenVeld: (o, k) => Object.hasOwn(o, k) ? o[k] : null,
    nu: () => datum, save, log() { throw new Error('Afwijzing mag niet loggen als ondertekend'); },
    regelHerzie() { throw new Error('Afwijzing mag geen contractstatus wijzigen'); } }, () => ({}));
  assert.equal(concern.employmentBeeindig(concern.employmentVind(e.id), datum).ok, true);
  assert.equal(controleer(g, l.id, e.id, kern, dag), null, 'laatste dag blijft inclusief');
  datum = '2026-12-09';
  const voor = structuredClone({ data: db.data, g }), aantal = saves;
  let status = 200, antwoord;
  routes.get('/api/bedrijf/contract/teken')({ body: { contractId: 'C', naam: 'HR', partij: 'wij',
    voorwaardenVersie: versie } }, { status(n) { status = n; return this; }, json(b) { antwoord = b; } });
  assert.equal(status, 409); assert.match(antwoord.error, /beëindigd/);
  assert.equal(saves, aantal);
  assert.deepEqual({ data: db.data, g }, voor);
  assert.deepEqual(l.rollen, []);
  assert.equal(beeld(c).voorwaardenVersie, versie, 'bronwijziging is geen vervalste contractwijziging');
});
