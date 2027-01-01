'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { metBroncontrole } = require('../server/ai-context');
const maak = require('../server/kern/fluister');
const collecties = ['orders', 'reserveringen', 'verblijven', 'assetGebruik', 'assetTickets', 'assetTerugkoop', 'onboarding', 'sharedAssets'];
function omgeving(t, verander, grens) {
  const oud = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = '0';
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  const key = 'user-context', ander = 'user-ander';
  const data = { orders: [{ ref: 'o', customerKey: key, status: 'nieuw' }],
    reserveringen: [{ id: 'r', customerKey: key, status: 'bevestigd', datum: '2099-01-02', tijd: '20:00', supplierName: 'PRIVE-BRON' }],
    verblijven: [{ id: 'v', customerKey: key, status: 'bevestigd', aankomst: '2099-01-02', roomName: 'PRIVE-KAMER' }],
    assetGebruik: [{ id: 'g', key, assetId: 'a', datum: '2099-01-02' }],
    assetTickets: [{ id: 't', key, assetId: 'a', status: 'actief', at: '2020-01-01' }],
    assetTerugkoop: [{ id: 'k', key, status: 'aangevraagd', assetNaam: 'PRIVE-OBJECT', uiterlijk: '2099-02-01' }],
    onboarding: { profielen: { [key]: { paspoort: { vervaldatum: '2099-01-01' } } } },
    sharedAssets: [{ id: 'a', naam: 'PRIVE-ASSET' }], suppliers: [] };
  let gewijzigd = false, modellen = 0;
  const wijzig = () => { if (!gewijzigd && verander) { gewijzigd = true; verander(data, key, ander); } };
  const lezingen = [];
  const db = { data, writable: true, async verversVerzoekCollectie(namen) {
    lezingen.push(namen); if (grens === 'voor') wijzig();
  } };
  t.mock.method(require('../server/db'), 'ordersVanKlant', k => data.orders.filter(o => o.customerKey === k));
  const k = maak({ db, save() {}, schoon: (v, n) => String(v || '').slice(0, n), acties: {},
    anthropic: { messages: { async create() { modellen++; if (grens === 'tijdens') wijzig();
      return { content: [{ text: 'PRIVE-ANTWOORD' }] }; } } } });
  const zeg = () => metBroncontrole(() => true, () => k.fluisterZeg(key, 'Proeflid',
    'Vertel iets over de kleuren van de zee', { key, tier: 'rtg' }));
  return { zeg, data, key, lezingen, modellen: () => modellen };
}
for (const naam of collecties) for (const grens of ['voor', 'tijdens']) {
  test('modelbeurt sluit op veranderde bron ' + naam + ' / ' + grens, async t => {
    const x = omgeving(t, d => { d[naam] = naam === 'onboarding' ? { profielen: {} } : []; }, grens);
    const r = await x.zeg();
    assert.ok([403, 409].includes(r.status), JSON.stringify(r));
    assert.doesNotMatch(JSON.stringify(r), /PRIVE/);
    assert.equal(x.modellen(), grens === 'voor' ? 0 : 1, 'geen verzending of modelherkansing na bronwijziging');
    assert.equal(x.data.fluister[x.key].gesprek.length, 0, 'geen afgeleid antwoord in het geheugen');
  });
}
test('andere bronrij met dezelfde samenvatting heropent de oorspronkelijke bron niet', async t => {
  const x = omgeving(t, (d, key, ander) => {
    const oud = d.reserveringen[0]; oud.customerKey = ander;
    d.reserveringen.push({ ...oud, id: 'vervanger', customerKey: key });
  }, 'voor');
  assert.equal((await x.zeg()).status, 409);
  assert.equal(x.modellen(), 0);
});
test('ongewijzigde eigen bronnen en wijzigingen van een ander lid blijven bruikbaar', async t => {
  const x = omgeving(t, (d, key, ander) => {
    d.reserveringen.push({ id: 'ander', customerKey: ander, status: 'bevestigd' });
    d.onboarding.profielen[ander] = { paspoort: { vervaldatum: '2027-01-01' } };
  }, 'voor');
  assert.equal((await x.zeg()).antwoord, 'PRIVE-ANTWOORD');
  assert.equal(x.modellen(), 1);
  assert.equal(x.data.fluister[x.key].gesprek.length, 1);
  assert.deepEqual(new Set(x.lezingen.flat()), new Set(['fluister', ...collecties]));
});
