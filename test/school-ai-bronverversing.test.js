'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakPoorten } = require('../server/school/poorten');
const { inContext, bevoegdheidswacht } = require('../server/ai-context');

for (const deur of ['klas', 'gezin']) {
  for (const uitkomst of ['geldig', 'ingetrokken', 'storing', 'onbekend', 'ontbreekt']) {
    test(deur + ' herleest gedeeld gezag: ' + uitkomst, async () => {
      const p = { id: 'kind', rol: 'kind', geboren: '2018-06-01' };
      let klassen = { KLAS: { code: 'KLAS', token: 'docent' } };
      let gezinnen = { GEZIN: { code: 'GEZIN', profielen: { kind: p } } }, lezingen = 0;
      const verversFoundation = async () => {
        lezingen++;
        if (uitkomst === 'storing') throw Error('PRIVE');
        if (uitkomst === 'ingetrokken') { klassen = {}; gezinnen = {}; }
        return uitkomst === 'onbekend' ? undefined : true;
      };
      const poort = maakPoorten({ K: () => klassen, S: () => ({}), G: () => gezinnen,
        gezinVan: () => gezinnen.GEZIN, profielVan: g => g?.profielen.kind,
        ...(uitkomst === 'ontbreekt' ? {} : { verversFoundation }) });
      const req = { body: deur === 'klas' ? { klasCode: 'KLAS', leraarToken: 'docent' }
        : { code: 'GEZIN', token: 'kind-token' } };
      const res = { status() { return this; }, json() { assert.fail('Begintoegang hoort geldig te zijn'); } };
      assert.ok(deur === 'klas' ? poort.klasVan(req, res) : poort.gezinSessie(req, res));
      const wacht = inContext({ req }, () => bevoegdheidswacht());
      assert.equal(wacht(), true, 'de lokale beginsituatie is toegestaan');
      if (uitkomst === 'geldig') assert.equal(await wacht.actueel(), true);
      else await assert.rejects(wacht.actueel(), { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
      assert.equal(lezingen, uitkomst === 'ontbreekt' ? 0 : 1);
    });
  }
}

for (const deur of ['klas', 'gezin'])
test(deur + ' beoordeelt de verse bron zonder de oude verzoekkopie te vertrouwen', async () => {
  const oud = { klassen: { KLAS: { code: 'KLAS', token: 'docent' } },
    gezinnen: { GEZIN: { code: 'GEZIN', profielen: { kind: { id: 'kind', rol: 'kind' } } } } };
  const poort = maakPoorten({ K: () => oud.klassen, S: () => ({}), G: () => oud.gezinnen,
    gezinVan: () => oud.gezinnen.GEZIN, profielVan: g => g?.profielen.kind,
    verversFoundation: async controle => controle({ klassen: {}, gezinnen: {} }) });
  const req = { body: deur === 'klas' ? { klasCode: 'KLAS', leraarToken: 'docent' }
    : { code: 'GEZIN', token: 'kind-token' } };
  const res = { status() { return this; }, json() { assert.fail('Begintoegang hoort geldig te zijn'); } };
  assert.ok(deur === 'klas' ? poort.klasVan(req, res) : poort.gezinSessie(req, res));
  const wacht = inContext({ req }, () => bevoegdheidswacht());
  assert.equal(wacht(), true);
  await assert.rejects(wacht.actueel(), { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
  assert.ok(oud.klassen.KLAS && oud.gezinnen.GEZIN, 'oude verzoekkopie bleef bewust geldig');
});
