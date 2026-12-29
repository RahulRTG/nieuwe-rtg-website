/* Een menukaart mag de facturen van een zaak niet stilleggen.

   Een gerecht zonder foto kreeg `foto: undefined` (en zo ook prepMin,
   uitverkocht en kennis). Het collectiecontract (server/db/collectie-contract.js)
   weigert undefined terecht, dus daarna mislukte elke factuur die `suppliers`
   meeschrijft: de betaling ging door en de factuur kwam er niet. De stormproef
   van issue #756 vond het; deze toets loopt het pad met een echte server.

   Draai los: node --test test/menukaart-factuur.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../scripts/lib/wegwerpserver');
const { bouwPodium, maakDeur } = require('../scripts/verhalen');

test('na een kaart zonder foto krijgt een betaalde bestelling gewoon haar factuur', async t => {
  const server = await start({ naam: 'menukaart-factuur', env: { RTG_DEMO: '1', DEMO_SEED: '1', RATE_LIMIT_UIT: '1' } });
  t.after(() => server.klaar());
  const post = (pad, token, lijf) => maakDeur({ host: '127.0.0.1', port: server.poort })('POST', pad, token, lijf);
  // het podium zet zelf een kaart met een gerecht zonder foto, bereidingstijd of kennis
  const podium = await bouwPodium((...a) => maakDeur({ host: '127.0.0.1', port: server.poort })(...a),
    { betaaldeTestDatamap: server.datamap });
  const lid = podium.ploeg.klant.token;

  const best = await post('/api/order', lid, { supplierCode: podium.supCode, items: [{ id: 'verhaal-ramen', qty: 1 }] });
  assert.equal(best.status, 200, JSON.stringify(best.data));
  const ref = best.data.order.ref;
  const betaald = await post('/api/order/pay', lid, { ref });
  assert.equal(betaald.data.order && betaald.data.order.paid, true, JSON.stringify(betaald.data));

  // de factuur volgt pas na de commit van de betaling
  let tekst = '';
  for (let i = 0; i < 50 && !tekst.includes(ref); i++) {
    tekst = JSON.stringify((await post('/api/facturen/mijn', lid, {})).data);
    if (!tekst.includes(ref)) await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(tekst.includes(ref), 'de betaalde bestelling ' + ref + ' heeft geen factuur: ' + tekst.slice(0, 300));

  // een prijs die geen eindig getal is, zou dezelfde opslag stilleggen
  for (const veld of ['price', 'publiekePrijs']) {
    const r = await post('/api/supplier/menu', podium.supToken, { menu: [{ id: 'x', name: 'Soep', price: 5, [veld]: '1e999' }] });
    assert.equal(r.status, 400, veld + ' oneindig hoort geweigerd te worden');
  }
});
