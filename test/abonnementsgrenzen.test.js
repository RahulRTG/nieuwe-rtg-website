'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const toelating = require('../server/kern/aanmeldingen/abonnementstoelating');
const betaalTijdstip = require('../server/kern/aanmeldingen/abonnementsbetaalbewijs');
const AT = '2026-12-08T10:00:00.000Z';

test('aanbodtoelating houdt Business en Lifestyle menselijk en op de eigen pas en aanvraag', () => {
  for (const pas of ['business', 'lifestyle']) {
    const a = { id: 'a', accountId: 1, pas, status: 'geaccepteerd',
      besluit: { besluit: 'geaccepteerd', door: 'Benoemde medewerker', at: AT } };
    const data = { aanmeldingen: [a] }, b = { pas, aanmeldingId: 'a' };
    assert.equal(toelating(data, 1, b, AT), a);
    assert.equal(toelating(data, 2, b, AT).status, 404);
    assert.equal(toelating(data, 1, { ...b, pas: 'rtg' }, AT).status, 404);
    for (const door of ['', 'AI', 'RTG-personeel', 'backoffice (gedeelde code)', 'getekend en betaald contract']) {
      a.besluit.door = door;
      const voor = JSON.stringify(data);
      assert.equal(toelating(data, 1, b, AT).status, 403, door);
      assert.equal(JSON.stringify(data), voor);
    }
    a.besluit.door = 'Benoemde medewerker'; a.besluit.at = 'geen tijd';
    assert.equal(toelating(data, 1, b, AT).status, 403);
    a.status = 'ingetrokken';
    assert.equal(toelating(data, 1, b, AT).status, 409);
  }
});

test('alleen RTG krijgt een zelfserviceaanvraag; Lite behoudt de bedrijfsaanvraag', () => {
  const data = { aanmeldingen: [] };
  for (const pas of ['business', 'lifestyle', 'business-lite'])
    assert.equal(toelating(data, 1, { pas }, AT).status, 409);
  assert.deepEqual(data.aanmeldingen, []);
  const a = toelating(data, 1, { pas: 'rtg' }, AT);
  assert.equal(data.aanmeldingen[0], a);
  assert.equal(a.accountId, 1); assert.equal(a.status, 'in behandeling');
  assert.equal(a.besluit, null);
  const lite = { id: 'lite', accountId: 1, pas: 'business-lite', status: 'in behandeling' };
  data.aanmeldingen.push(lite);
  assert.equal(toelating(data, 1, { pas: 'business-lite', aanmeldingId: 'lite' }, AT).status, 409);
  lite.bedrijf = { naam: 'Zaak' };
  assert.equal(toelating(data, 1, { pas: 'business-lite', aanmeldingId: 'lite' }, AT), lite);
});

function bewijs() {
  return { accountId: 1, contractId: 'contract', termijn: { brutoCenten: 25000, invoiceId: 'factuur' },
    waarheid: { id: 'betaling', status: 'BEVESTIGD', terugbetaaldCenten: 0, valuta: 'eur', actor: 'acc:1',
      soort: 'factuur', bronRef: 'factuur', centen: 25000,
      context: { contractId: 'contract', accountId: 1, own: true, invoiceId: 'factuur' },
      gebeurtenissen: [{ soort: 'STATUS', naar: 'BEVESTIGD', at: AT }] },
    factuur: { status: 'paid', betaalBewijzen: [{ id: 'betaling', centen: 25000 }] }, nu: () => '2026-12-09T10:00:00.000Z' };
}
test('betaalbewijs bindt iedere eigendoms-, bedrag-, valuta- en factuurvoorwaarde', () => {
  const goed = bewijs(), voor = JSON.stringify(goed);
  assert.equal(betaalTijdstip(goed), AT);
  assert.equal(JSON.stringify(goed), voor);
  const wijzigingen = [
    b => b.waarheid = null, b => b.waarheid.status = 'BEZIG', b => b.waarheid.terugbetaaldCenten = 1,
    b => b.waarheid.valuta = 'usd', b => b.waarheid.actor = 'acc:2', b => b.waarheid.soort = 'gift',
    b => b.waarheid.bronRef = 'andere-factuur', b => b.waarheid.context.contractId = 'ander',
    b => b.waarheid.context.accountId = 2, b => b.waarheid.context.own = false,
    b => b.waarheid.context.invoiceId = 'ander', b => b.waarheid.centen--,
    b => b.factuur.status = 'open', b => b.factuur.betaalBewijzen = [],
    b => b.factuur.betaalBewijzen[0].id = 'ander', b => b.factuur.betaalBewijzen[0].centen--
  ];
  for (const wijzig of wijzigingen) {
    const b = bewijs(); wijzig(b); const bron = JSON.stringify(b);
    assert.throws(() => betaalTijdstip(b), /niet bewezen/, String(wijzig));
    assert.equal(JSON.stringify(b), bron);
  }
});
test('betaald tijdstip komt uit bevestiging, nultermijn heeft geen fictieve providerbetaling', () => {
  for (const events of [[], [{ soort: 'STATUS', naar: 'BEZIG', at: AT }], [{ soort: 'STATUS', naar: 'BEVESTIGD', at: 'onbekend' }]]) {
    const b = bewijs(); b.waarheid.gebeurtenissen = events;
    assert.throws(() => betaalTijdstip(b), /tijdstip/);
  }
  // De aanroeper levert het bewijsobject; geen provider wordt hier aangeroepen.
  assert.equal(betaalTijdstip({ ...bewijs(), termijn: { brutoCenten: 0 }, waarheid: undefined }), '2026-12-09T10:00:00.000Z');
});
