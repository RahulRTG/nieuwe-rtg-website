'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { start } = require('../scripts/lib/wegwerpserver');
const { bouwPodium, draaiRonde, versRapport, maakDeur } = require('../scripts/verhalen');

test('verhaalpodium heeft één bestaande betaalde pas; gratis accounts houden hun eigen voorwaarden', { timeout: 120000 }, async () => {
  const server = await start({ naam: 'verhalen-podium', env: { RTG_DEMO: '1', RTG_MAGNAAT_TEST: '1',
    OFFICE_CODE: 'RTG-OFFICE', RTG_POSTVANGER: '1', SMS_SANDBOX: '1', SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1' } });
  try {
    const url = new URL(server.basis), vraag = maakDeur({ host: url.hostname, port: Number(url.port) });
    let podium;
    await assert.doesNotReject(async () => {
      podium = await bouwPodium(vraag, { betaaldeTestDatamap: server.datamap });
    }, 'het vaste verhaalpodium heeft een bevestigde RTG-pas');
    const klant = await vraag('POST', '/api/auth/me', podium.ploeg.klant.token, {});
    assert.equal(klant.data.user.tier, 'rtg', 'het vaste verhaalpodium heeft een bevestigde RTG-pas');
    const betaaldeProefpas = require('../scripts/lib/betaalde-proefpas');
    const fixture = { dataDirectory: server.datamap, email: klant.data.user.email, token: podium.ploeg.klant.token };
    await assert.rejects(() => betaaldeProefpas({ ...fixture, dataDirectory: undefined, post: async () => klant }), /eigen testdatamap/);
    for (const me of [
      { status: 403, data: {} },
      { status: 200, data: { user: { tier: 'guest', email: fixture.email } } },
      { status: 200, data: { user: { tier: 'rtg', email: 'ander@proef.invalid' } } }
    ]) await assert.rejects(() => betaaldeProefpas({ ...fixture, post: async () => me }), /niet bevestigd/);
    for (const naam of ['gast', 'beursA', 'beursB']) {
      const me = await vraag('POST', '/api/auth/me', podium.ploeg[naam].token, {});
      assert.equal(me.data.user.tier, 'guest', naam + ' blijft een gratis account');
    }
    const gast = podium.ploeg.gast.token;
    const rit = await vraag('POST', '/api/ride/request', gast, { supplierCode: podium.vervoerCode, passengers: 2 });
    assert.equal(rit.status, 403, 'een gratis account krijgt niet door de fixture een betaalde rittoegang');
    const order = await vraag('POST', '/api/order', gast, { supplierCode: podium.supCode,
      items: [{ id: 'verhaal-ramen', qty: 2 }] });
    assert.equal(order.status, 200);
    assert.equal(order.data.order.total, 47.03, 'de gast behoudt de bestaande servicekosten');
    const report = versRapport(); await draaiRonde(vraag, podium, report);
    assert.equal(report.size, 7);
    for (const row of report.values()) {
      assert.equal(row.gelukt, 1, row.naam + ': ' + row.fouten.join('; '));
      assert.equal(row.gefaald, 0); assert.equal(row.afgewezen, 0);
    }
  } finally { server.klaar(); }
});
