'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
function omgeving(contract) {
  const w = { contracten: { C: contract } }, routes = new Map();
  let saves = 0, herzien = 0;
  require('../server/bedrijf/contract')({
    app: { post: (p, f) => routes.set(p, f) }, save: () => saves++,
    schoon: (v, n) => String(v || '').slice(0, n), nu: () => 'nu', dag: () => '2026-12-08', rid: () => 'nieuw',
    werkPoort: () => ({ w, l: { naam: 'Mens' } }), eigenVeld: (o, k) => Object.hasOwn(o, k) ? o[k] : null,
    startBron() {}, log() {}, regelHerwaardeer: () => { herzien++; return { ontbreekt: [] }; }
  });
  return { w, effecten: () => [saves, herzien], zet(b) {
    let status = 200, body;
    routes.get('/api/bedrijf/contract/zet')({ body: b }, {
      status(s) { status = s; return this; }, json(b) { body = b; }
    });
    return { status, body };
  } };
}
test('ook de eerste genoteerde ondertekening blokkeert overschrijven van voorwaarden', () => {
  for (const status of ['concept', 'wacht op goedkeuring', 'actief', 'opgezegd', 'verlopen']) {
    const c = { id: 'C', titel: 'Afspraak', wederpartij: 'Partij', status, waardeCenten: 60000,
      handtekeningen: [{ partij: 'wij', naam: 'Mens' }], verplichtingen: ['Oorspronkelijk'] };
    const s = omgeving(c), voor = structuredClone(s.w);
    for (const wijziging of [{ waarde: 90000 }, { verplichtingen: ['Andere prestatie'] },
      { wederpartij: 'Andere partij' }, { eindigt: '2099-01-01' }, { land: 'BE' }]) {
      const r = s.zet({ contractId: 'C', titel: 'Afspraak', wederpartij: 'Partij', ...wijziging });
      assert.equal(r.status, 409); assert.equal(r.body.code, 'CONTRACT_VASTGELEGD');
      assert.deepEqual(s.w, voor); assert.deepEqual(s.effecten(), [0, 0]);
    }
    const nieuw = s.zet({ titel: 'Vervolg', wederpartij: 'Partij', waarde: 90000 });
    assert.equal(nieuw.status, 200); assert.equal(nieuw.body.contract.status, 'concept');
    assert.deepEqual(nieuw.body.contract.handtekeningen, []);
    assert.deepEqual(s.w.contracten.C, c);
  }
});
test('afgesloten legacy-contracten zonder ondertekenlijst blijven eveneens beschermd', () => {
  for (const status of ['actief', 'opgezegd', 'verlopen']) {
    const s = omgeving({ id: 'C', status });
    assert.equal(s.zet({ contractId: 'C', titel: 'Nieuw', wederpartij: 'Partij' }).status, 409);
    assert.deepEqual(s.effecten(), [0, 0]);
  }
});
test('een ongetekend concept blijft bewerkbaar', () => {
  const s = omgeving({ id: 'C', status: 'concept', handtekeningen: [] });
  assert.equal(s.zet({ contractId: 'C', titel: 'Bewerkt', wederpartij: 'Partij' }).status, 200);
  assert.equal(s.w.contracten.C.titel, 'Bewerkt');
  assert.deepEqual(s.effecten(), [1, 1]);
});
test('andere conceptvoorwaarden bij hetzelfde bedrag vragen opnieuw goedkeuring', () => {
  const s = omgeving({ id: 'C', status: 'concept', handtekeningen: [],
    goedkeuringen: [{ id: 'G', bijWaardeCenten: 60000, vervallen: null }] });
  const invoer = { contractId: 'C', titel: 'Afspraak', wederpartij: 'Partij', waarde: 600,
    verplichtingen: ['Oorspronkelijk'] };
  assert.equal(s.zet(invoer).status, 200);
  // Nu staat een volledig genormaliseerd concept klaar; een mens keurt dit goed.
  s.w.contracten.C.goedkeuringen[0].vervallen = null;
  assert.equal(s.zet(invoer).status, 200);
  assert.equal(s.w.contracten.C.goedkeuringen[0].vervallen, null, 'ongewijzigd bewaren behoudt de goedkeuring');
  assert.equal(s.zet({ ...invoer, verplichtingen: ['Andere prestatie'] }).status, 200);
  assert.match(s.w.contracten.C.goedkeuringen[0].vervallen.reden, /voorwaarden/);
  assert.equal(s.w.contracten.C.waardeCenten, 60000);
});
