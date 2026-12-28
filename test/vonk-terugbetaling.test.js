/* VONK: TERUG IS PAS TERUG ALS HET GELD TERUG IS (kern/vonk/payment.js), met de echte RTG Pay en de echte
   verzoekgrens van de opslag (test/lib/verzoekopslag.js), alleen de databaseverbinding is nagespeeld.
   Een deelnemer betaalt EUR 10: vijf voor RTG, vijf voor de zaak. De zaak kan haar deel al hebben uitbetaald. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opslag, db } = require('./lib/verzoekopslag');

const RTG = 'extern:vonk-rtg', ZAAK = 'partner:DATE9';
function tuig({ lid = 5000 } = {}) {
  const o = opslag({ vonk: { matches: [{ id: 'm1', a: 'ka', b: 'kb', betaald: {}, status: 'wacht-op-betaling',
    tafel: { supplierCode: 'DATE9', supplierName: 'Tafel', datum: '2027-02-02', tijd: '20:00', soort: 'diner' } }] },
  saldi: { 'lid:VA': lid, 'lid:VB': 5000, [ZAAK]: 0, [RTG]: 0 } });
  const stand = { doet: true, dicht: false, storing: 0 }, boekingen = new Map();
  /* RTG Pay in het klein, met de regels die hier tellen: een sleutel boekt een keer, en alleen extern mag rood. */
  const boekAsync = async b => {
    if (boekingen.has(b.economischeSleutel)) return { ok: true, herhaald: true };
    if (stand.bij) await stand.bij(b);
    if (stand.storing && b.van === RTG) { stand.storing--; throw new Error('de motor antwoordt niet'); }
    const saldi = stand.saldi;
    if (!b.van.startsWith('extern:') && saldi[b.van] < b.centen) return { status: 402, error: 'Onvoldoende saldo.' };
    saldi[b.van] -= b.centen; saldi[b.naar] += b.centen; boekingen.set(b.economischeSleutel, b);
    return { ok: true };
  };
  stand.saldi = { 'lid:VA': lid, 'lid:VB': 5000, [ZAAK]: 0, [RTG]: 0 };   // eigen commit, los van het verzoek
  const betaal = require('../server/kern/vonk/payment')({ d: () => db.data.vonk, save: () => require('../server/db/verzoekcontext').noteerSave(),
    nu: () => '2027-01-01T10:00:00.000Z', geblokkeerd: () => stand.dicht, codenaamVan: k => (k === 'ka' ? 'VA' : 'VB'), pay: { boekAsync },
    reserveerTafel: () => t.reserveer(), notify() {},
    partnerEligible: () => stand.doet, PRIJS_CENTEN: 1000, RTG_CENTEN: 500 });
  const t = { o, stand, saldi: stand.saldi, boekingen, match: () => o.bewaard('vonk').matches[0],
    reserveer: () => ({ ok: true, reservering: { id: 'R1', status: 'aangevraagd' } }),
    betaal: async key => { let uit; await o.verzoek(async ctx => { uit = await betaal(key, 'm1');
      if (uit.status >= 400 && !ctx.werkStaat) throw Object.assign(new Error('terug'), { uit }); }).catch(e => { if (!e.uit) throw e; });
    return uit; } };
  return t;
}

test('de zaak heeft haar deel al uitbetaald: er staat niet dat het terug is, en de volgende poging maakt het af', async () => {
  const t = tuig();
  assert.equal((await t.betaal('ka')).ok, true);
  t.saldi[ZAAK] = 0; t.stand.doet = false;                      // uitbetaald, en daarna deed de zaak niet meer mee
  const mis = await t.betaal('kb');
  assert.equal(mis.status, 409); assert.equal(mis.code, 'PARTNER_NOT_PARTICIPATING');
  assert.match(mis.error, /Nog niet alles is teruggedraaid/); assert.doesNotMatch(mis.error, /De betaling is teruggedraaid/);
  assert.ok(t.match().betaald.ka, 'dit lid heeft zijn geld nog niet terug'); assert.equal(t.match().participationRefunded, undefined);
  assert.ok(t.match().tafel, 'de match blijft open, anders maakt niemand het af');
  assert.deepEqual([t.saldi['lid:VA'], t.saldi[RTG]], [4000, 500], 'en er is ook niet de helft teruggegaan');

  t.saldi[ZAAK] = 700;                                          // er kwam weer geld binnen
  const af = await t.betaal('kb');
  assert.match(af.error, /De betaling is teruggedraaid/);
  assert.deepEqual([t.saldi['lid:VA'], t.saldi[RTG], t.saldi[ZAAK]], [5000, 0, 200]);
  assert.equal(t.match().betaald.ka, undefined); assert.ok(t.match().participationRefunded.ka); assert.equal(t.match().tafel, null);
  assert.equal((await t.betaal('kb')).status, 409); assert.equal(t.saldi['lid:VA'], 5000, 'en nooit een tweede keer');
});

test('wie alles terugkreeg en opnieuw betaalt, betaalt ook echt', async () => {
  const t = tuig(); let tafel = false;
  t.reserveer = () => (tafel ? { ok: true, reservering: { id: 'R1', status: 'aangevraagd' } } : { status: 409, error: 'Geen tafel meer vrij.' });
  await t.betaal('ka'); await t.betaal('kb');
  assert.deepEqual([t.saldi['lid:VA'], t.saldi['lid:VB'], t.saldi[ZAAK], t.saldi[RTG]], [4000, 4000, 1000, 1000]);
  t.saldi[ZAAK] = 600; t.stand.doet = false;                    // de zaak betaalde vier euro uit en stopte
  assert.match((await t.betaal('kb')).error, /Nog niet alles is teruggedraaid/);
  assert.deepEqual([t.saldi['lid:VA'], t.saldi['lid:VB'], t.saldi[ZAAK]], [5000, 4000, 100], 'een lid alles terug, het andere nog niets');
  assert.deepEqual(Object.keys(t.match().betaald), ['kb']);

  t.stand.doet = true; tafel = true;                            // de zaak doet weer mee
  const uit = await t.betaal('ka');
  assert.equal(uit.status2, 'reservering-aangevraagd');
  assert.deepEqual([t.saldi['lid:VA'], t.saldi['lid:VB'], t.saldi[ZAAK], t.saldi[RTG]], [4000, 4000, 600, 1000], 'er is weer tien euro afgeschreven');
  assert.equal(t.match().participationRefunded.ka, undefined, 'en er staat niet meer dat dit terug is');
  assert.equal((await t.betaal('ka')).al, true); assert.equal(t.saldi['lid:VA'], 4000);
  assert.equal(new Set([...t.boekingen.values()].map(b => b.ref)).size, t.boekingen.size, 'elke boeking haar eigen kenmerk');
});

test('betaald, terug en opnieuw: ook na een blokkade of een zaak die net stopt telt de nieuwe betaling', async () => {
  for (const [wat, plek] of [['dicht', 'eerste'], ['dicht', 'tweede'], ['zaak', 'eerste'], ['zaak', 'tweede']]) {
    const t = tuig(); let open = true; const naam = wat + ' na het ' + plek + ' deel';
    t.stand.bij = async b => { if (open && b.naar === (plek === 'eerste' ? RTG : ZAAK)) { open = false; if (wat === 'zaak') t.stand.doet = false; else t.stand.dicht = true; } };
    assert.equal((await t.betaal('ka')).status, 409, naam);
    assert.deepEqual([t.saldi['lid:VA'], t.saldi[ZAAK], t.saldi[RTG]], [5000, 0, 0], naam + ': alles terug');
    assert.equal(t.match().betaalbeurt.ka, 1, naam + ': en dat blijft staan, ook al was het antwoord een nee');
    t.stand.doet = true; t.stand.dicht = false; t.stand.bij = null;
    await t.o.verzoek(async () => { db.data.vonk.matches[0].tafel = { supplierCode: 'DATE9', supplierName: 'Tafel', datum: '2027-02-02', tijd: '20:00', soort: 'diner' };
      require('../server/db/verzoekcontext').noteerSave(); });
    assert.equal((await t.betaal('ka')).ok, true, naam);
    assert.deepEqual([t.saldi['lid:VA'], t.saldi[ZAAK], t.saldi[RTG]], [4000, 500, 500], naam + ': de nieuwe betaling is echt geboekt');
  }
});

test('stopt de zaak terwijl een lid net betaalt, dan krijgt dat lid alles terug en staat er ook alles', async () => {
  const t = tuig();
  t.stand.bij = async b => { if (b.naar === ZAAK) t.stand.doet = false; };
  const uit = await t.betaal('ka');
  assert.equal(uit.status, 409); assert.match(uit.error, /tijdens het betalen gepauzeerd\. De betaling is teruggedraaid/);
  assert.deepEqual(t.saldi, { 'lid:VA': 5000, 'lid:VB': 5000, [ZAAK]: 0, [RTG]: 0 });
  assert.equal(t.match().betaald.ka, undefined); assert.equal(t.match().tafel, null);
});

test('te weinig saldo voor het tweede deel: na het opladen betaalt dit lid gewoon het hele bedrag', async () => {
  const t = tuig({ lid: 700 });
  assert.equal((await t.betaal('ka')).status, 402); assert.equal(t.saldi['lid:VA'], 700, 'het eerste deel is terug');
  t.saldi['lid:VA'] += 2000;
  assert.equal((await t.betaal('ka')).ok, true);
  assert.deepEqual([t.saldi['lid:VA'], t.saldi[RTG], t.saldi[ZAAK]], [1700, 500, 500], 'vijf voor RTG en vijf voor de zaak');
  assert.equal((await t.betaal('ka')).al, true); assert.equal(t.saldi['lid:VA'], 1700);
});

test('sluit de ander de verbinding tijdens het betalen, dan is alles terug, of zegt het antwoord dat het nog niet terug is', async () => {
  for (const leeg of [false, true]) {
    const t = tuig(); let deel = 0;
    t.stand.bij = async b => { if (b.naar === ZAAK) deel = 1; else if (deel && b.van === ZAAK && leeg) t.saldi[ZAAK] = 0; };

    Object.defineProperty(t.stand, 'dicht', { get: () => !!deel });
    const uit = await t.betaal('ka');
    assert.equal(uit.status, 409); assert.equal(/nog niet teruggedraaid/.test(uit.error), leeg);
    assert.equal(t.saldi['lid:VA'], leeg ? 4000 : 5000); assert.equal(!!t.match().betaald.ka, leeg, 'wat er staat is waar');
  }
});
