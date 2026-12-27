/* Een bevestigde reisteruggave blijft leesbaar en ongeldig voor reizen,
   ook met de numerieke Pay-tijd of na JSON-herladen. Echte refund-, status-,
   projectie- en controlemodule; Pay en de credentialclaim zijn gecontroleerde
   grenzen. Dit bewijst geen echte motor, databasecrash of credentialuitgifte. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const geldigheid = require('../server/kern/mobiliteit/geldigheid');
const { PRODUCTEN, aboStand } = geldigheid;
const session = { key: 'reiziger-a' };
const iso = '2026-12-27T09:05:12.123Z';

function wereld(kaarten = [{ id: 'kaart-1', key: session.key, codenaam: 'code-a',
  vervoerder: 'OV-A', lijnId: 'lijn-1', lijnNaam: 'Testlijn', product: 'enkel', prijs: 250,
  geldigVan: '2020-01-01T00:00:00.000Z', geldigTot: '2099-12-31T23:59:59.999Z', validaties: [] }], at = iso) {
  const effecten = { boekingen: 0, bewaren: 0, claims: 0, log: 0 };
  const ctx = { KAART_PRODUCTEN: PRODUCTEN, abonnementStand: () => aboStand,
    kaartMet: id => kaarten.find(k => k.id === id), kaartenVan: key => kaarten.filter(k => k.key === key),
    ensureKaartjes() {}, kaartLegacyRuim() {}, schoon: x => String(x || ''), nu: () => iso,
    /* de collectietransactie: een kopie erin, en bewaard is wat eruit komt */
    opslag: { lees: () => ({}) }, bewerkCollectie: async (soort, werk) => { const data = { mobKaartjes: structuredClone(kaarten), mobKaartAankopen: {} }, uit = werk(data); kaarten.splice(0, kaarten.length, ...data.mobKaartjes); effecten.bewaren++; return uit; },
    save: () => effecten.bewaren++, logActivity: () => effecten.log++,
    pay: { async boekAsync(b) {
      effecten.boekingen++;
      return { ok: true, boeking: { id: 'pay-refund-1', at,
        ...Object.fromEntries(['van', 'naar', 'centen', 'soort', 'ref'].map(v => [v, b[v]])) } };
    } },
    async kaartClaim({ controleer }) {
      const fout = controleer('kaart-1');
      if (fout) return { ...fout, id: 'kaart-1' };
      effecten.claims++;
      return { ok: true, id: 'kaart-1' };
    }
  };
  Object.assign(ctx, geldigheid(ctx));
  for (const naam of ['kaartherstel', 'heelreis-stappen', 'kaartje-beeld', 'kaartje-gebruik'])
    Object.assign(ctx, require('../server/kern/mobiliteit/' + naam)(ctx));
  return { ctx, kaarten, effecten,
    herladen: () => wereld(JSON.parse(JSON.stringify(kaarten)), at) };
}

for (const [at, verwacht] of [[iso, '2026-12-27 09:05'], [Date.parse(iso), '2026-12-27 09:05'], [0, '1970-01-01 00:00']])
  test('OV-refundtijd: bevestigde tijd ' + JSON.stringify(at) + ' blijft leesbaar na herladen', async () => {
    const w = wereld(undefined, at);
    assert.equal((await w.ctx.heelStap.laatLos(session, { codenaam: 'code-a' }, { soort: 'kaartje', ref: 'kaart-1', vervoerder: 'OV-A', prijs: 250 })).ok, true);
    const k = w.kaarten[0];
    assert.equal(w.effecten.boekingen, 1);
    assert.equal(k.terugbetaald.at, at);
    assert.equal(k.terugbetaald.boekingRef, 'pay-refund-1');
    const bron = structuredClone(k);
    for (const q of [w, w.herladen()]) {
      const voor = { ...q.effecten };
      const lijst = q.ctx.kaartMijn(session);
      assert.equal(lijst.kaartjes.length, 1);
      const beeld = lijst.kaartjes[0];
      assert.equal(beeld.stand, 'terugbetaald');
      assert.equal(beeld.rittenOver, 0);
      assert.equal(beeld.reden, 'de hele reis ging niet door; het bedrag is terugbetaald op ' + verwacht);
      assert.deepEqual(beeld.terugbetaald, bron.terugbetaald);
      assert.deepEqual(q.ctx.kaartMijn({ key: 'reiziger-b' }).kaartjes, []);
      const controle = await q.ctx.kaartControle({ code: 'OV-A' }, 'conducteur', { code: 'testcode', lijnId: 'lijn-1' });
      assert.equal(controle.status, 409); assert.equal(controle.geldig, false);
      assert.equal(controle.stand, 'terugbetaald');
      assert.deepEqual(q.kaarten[0], bron);
      assert.deepEqual(q.effecten, voor, 'lezen of afwijzen schrijft geen geld, gebruik of bron');
    }
  });

for (const at of [undefined, null, '', 'morgen', '2026-02-30T12:00:00.000Z', -1, 0.5,
  8640000000000001, NaN, Infinity, true, {}, []])
  test('OV-refundtijd: historische onbruikbare tijd ' + String(at) + ' verzint geen datum of geldigheid', () => {
    const w = wereld();
    w.kaarten[0].terugbetaald = { at, volledig: true, centen: 250, soort: 'uitval' };
    const bron = structuredClone(w.kaarten[0]);
    const beeld = w.ctx.kaartMijn(session).kaartjes[0];
    assert.equal(beeld.stand, 'terugbetaald'); assert.equal(beeld.rittenOver, 0);
    assert.equal(beeld.reden, 'de rit is uitgevallen; het bedrag is terugbetaald; tijdstip onbekend');
    assert.deepEqual(w.kaarten[0], bron);
    assert.equal(Object.hasOwn(beeld.terugbetaald, 'boekingRef'), false);
    assert.deepEqual(w.effecten, { boekingen: 0, bewaren: 0, claims: 0, log: 0 });
  });

test('OV-refundtijd: deelteruggave behoudt geldigheid en een gebruikt kaartje blijft gebruikt', () => {
  const w = wereld();
  w.kaarten[0].terugbetaald = { at: Date.parse(iso), volledig: false, centen: 125, soort: 'vertraging' };
  assert.equal(w.ctx.kaartMijn(session).kaartjes[0].stand, 'geldig');
  w.kaarten[0].validaties.push({ at: iso });
  assert.equal(w.ctx.kaartMijn(session).kaartjes[0].stand, 'gebruikt');
});

test('OV-refundtijd: terugbetaald abonnement behoudt de bestaande eigen status', () => {
  const w = wereld(); w.kaarten[0].product = 'abonnement';
  w.kaarten[0].terugbetaald = { at: Date.parse(iso), volledig: true, centen: 250 };
  assert.deepEqual(w.ctx.kaartStand(w.kaarten[0]), { stand: 'terugbetaald', reden: 'het abonnement is beeindigd en terugbetaald' });
  assert.deepEqual(w.ctx.kaartMijn(session).kaartjes, []);
});
