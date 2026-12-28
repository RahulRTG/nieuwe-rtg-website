/* VONK: TERUG IS PAS TERUG ALS HET GELD TERUG IS (kern/vonk/payment.js en ./terugbetaling.js), met de echte
   verzoekgrens van de opslag (test/lib/verzoekopslag.js), alleen de databaseverbinding is nagespeeld.
   Een deelnemer betaalt EUR 10: vijf voor RTG, vijf voor de zaak. De zaak kan haar deel al hebben uitbetaald.
   Wat van de opslag afhangt draait twee keer: op PostgreSQL werkt elk verzoek op een eigen kopie, op een
   JSON-bestand werken alle verzoeken op dezelfde stand (`json`). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opslag, db, kopie } = require('./lib/verzoekopslag');
const Toestand = require('../server/kern/connection-state-vonk');

const RTG = 'extern:vonk-rtg', ZAAK = 'partner:DATE9', ANDER = 'partner:ANDER1';
/* Wachten is hier in beurten van de lus en niet in milliseconden: dan loopt het door elkaar zoals bedoeld, hoe druk de machine ook is. */
const beurten = async n => { for (let i = 0; i < n; i++) await new Promise(setImmediate); };
const OPSLAG = [['PostgreSQL', false], ['een JSON-bestand', true]];
/* Laat de poort van het scherm deze tik toe? */
const mag = (m, key, wat = 'connection.payment.confirm') => { const s = Toestand.match({ match: m, key, now: '2027-01-01T10:00:00.000Z' });
  return s.candidates.includes(wat) && (wat !== 'connection.payment.confirm' || Toestand.transition(s.state, 'CONFIRM_PAYMENT').ok); };
function tuig({ lid = 5000, json = false } = {}) {
  const begin = { vonk: { meldingen: [], matches: [{ id: 'm1', a: 'ka', b: 'kb', betaald: {}, status: 'wacht-op-betaling',
    halfweg: { opties: [['o1', 'DATE9', 'Tafel'], ['o2', 'ANDER1', 'Ander']].map(([id, supplierCode, supplierName]) => ({ id, supplierCode, supplierName, soort: 'diner' })), keuzes: {} },
    tafel: { supplierCode: 'DATE9', supplierName: 'Tafel', datum: '2027-02-02', tijd: '20:00', soort: 'diner', prijsPP: 10 } }] },
  reserveringen: [], saldi: { 'lid:VA': lid, 'lid:VB': 5000, [ZAAK]: 0, [RTG]: 0 } };
  const o = json ? null : opslag(begin), bak = json ? { data: kopie(begin), writable: true } : db;
  const stand = { doet: true, dicht: false, storing: 0, nu: '2027-01-01T10:00:00.000Z' }, boekingen = new Map();
  const berichten = [], kantoor = [], vragen = [];
  /* RTG Pay in het klein, met de regels die hier tellen: een sleutel boekt een keer, en alleen extern mag rood. */
  const boekAsync = async b => {
    await beurten(stand.traag || 0);                            // ook "al geboekt" is een antwoord dat tijd kost
    if (boekingen.has(b.economischeSleutel)) return { ok: true, herhaald: true };
    if (stand.bij) { await stand.bij(b); if (boekingen.has(b.economischeSleutel)) return { ok: true, herhaald: true }; }
    if (stand.storing && b.van === RTG) { stand.storing--; throw new Error('de motor antwoordt niet'); }
    const saldi = stand.saldi;
    if (!b.van.startsWith('extern:') && saldi[b.van] < b.centen) return { status: 402, error: 'Onvoldoende saldo.' };
    saldi[b.van] -= b.centen; saldi[b.naar] = (saldi[b.naar] || 0) + b.centen; boekingen.set(b.economischeSleutel, b);
    return { ok: true };
  };
  stand.saldi = { 'lid:VA': lid, 'lid:VB': 5000, [ZAAK]: 0, [RTG]: 0 };   // eigen commit, los van het verzoek
  const save = json ? () => {} : () => require('../server/db/verzoekcontext').noteerSave();
  const gedeeld = { d: () => bak.data.vonk, save, nu: () => stand.nu, geblokkeerd: () => stand.dicht, codenaamVan: k => (k === 'ka' ? 'VA' : 'VB'),
    notify: (wie, b) => berichten.push({ wie, ...b }), partnerEligible: () => stand.doet };
  const betaal = require('../server/kern/vonk/payment')({ ...gedeeld, pay: { boekAsync }, volgendeDatum: () => '2027-02-06', sseToOffice: (soort, wat) => kantoor.push([soort, wat]),
    bewerkCollectie: json ? require('../server/db/collectie-bewerken')({ store: 'json', db: bak, save() {} }) : o.stap,
    reserveerTafel: (sess, naam, vraag) => { vragen.push({ key: sess.key, naam, ...vraag }); return t.reserveer(vraag, sess, naam); },
    PRIJS_CENTEN: 1000, RTG_CENTEN: 500 });
  const plek = require('../server/kern/vonk/kiezen')({ ...gedeeld, mag: () => ({ ok: true }), sseToCustomer() {}, tafelkaart: () => ({}) });
  /* Een verzoek met een nee erin draait op PostgreSQL terug, tenzij de code zegt dat het werk blijft staan. */
  const verzoek = json ? doe => doe() : async doe => { let uit; await o.verzoek(async ctx => { uit = await doe();
    if (uit && uit.status >= 400 && !ctx.werkStaat) throw Object.assign(new Error('terug'), { uit }); }).catch(e => { if (!e.uit) throw e; });
  return uit; };
  const t = { o, bak, save, stand, saldi: stand.saldi, boekingen, berichten, kantoor, vragen, verzoek,
    vonk: () => (json ? bak.data.vonk : o.bewaard('vonk')), match: () => t.vonk().matches[0],
    geld: () => ['lid:VA', 'lid:VB', ZAAK, RTG].map(k => stand.saldi[k]),
    zet: doe => verzoek(() => { doe(bak.data.vonk); save(); }),
    reserveer: () => ({ ok: true, reservering: { id: 'R1', status: 'aangevraagd' } }),
    kies: (key, optie) => verzoek(() => plek.vonkKies(key, 'm1', optie)), betaal: key => verzoek(() => betaal(key, 'm1')) };
  return t;
}

test('de zaak heeft haar deel al uitbetaald: het deel van RTG gaat meteen terug, er staat niet dat alles terug is, en de volgende poging maakt het af', async () => {
  const t = tuig();
  assert.equal((await t.betaal('ka')).ok, true);
  t.saldi[ZAAK] = 0; t.stand.doet = false;                      // uitbetaald, en daarna deed de zaak niet meer mee
  const mis = await t.betaal('kb');
  assert.equal(mis.status, 409); assert.equal(mis.code, 'PARTNER_NOT_PARTICIPATING');
  assert.match(mis.error, /Nog niet alles is teruggedraaid/); assert.doesNotMatch(mis.error, /De betaling is teruggedraaid/);
  assert.ok(t.match().betaald.ka, 'dit lid heeft zijn geld nog niet terug'); assert.equal(t.match().participationRefunded, undefined);
  assert.ok(t.match().tafel, 'de match blijft open, anders maakt niemand het af');
  assert.deepEqual([t.saldi['lid:VA'], t.saldi[RTG]], [4500, 0], 'het deel van RTG wacht niet op de zaak');

  t.saldi[ZAAK] = 700;                                          // er kwam weer geld binnen
  const af = await t.betaal('kb');
  assert.match(af.error, /De betaling is teruggedraaid/);
  assert.deepEqual([t.saldi['lid:VA'], t.saldi[RTG], t.saldi[ZAAK]], [5000, 0, 200]);
  assert.equal(t.match().betaald.ka, undefined); assert.ok(t.match().participationRefunded.ka); assert.equal(t.match().tafel, null);
  assert.equal((await t.betaal('kb')).status, 409); assert.equal(t.saldi['lid:VA'], 5000, 'en nooit een tweede keer');
});

test('wie alles terugkreeg en opnieuw betaalt, betaalt ook echt; tot dan blijft de match sluiten, ook als de zaak weer meedoet', async () => {
  const t = tuig();
  await t.betaal('ka');
  t.saldi[ZAAK] = 100; t.stand.bij = async b => { if (b.van === 'lid:VB' && b.naar === ZAAK) t.stand.doet = false; };
  assert.match((await t.betaal('kb')).error, /Nog niet alles is teruggedraaid/);   // de zaak betaalde vier euro uit en stopte
  assert.deepEqual(t.geld(), [5000, 4500, 100, 0], 'een lid alles terug, het andere alleen het deel van RTG');
  assert.deepEqual(Object.keys(t.match().betaald), ['kb']);

  t.stand.bij = null; t.stand.doet = true;                      // de zaak doet weer mee
  assert.match((await t.betaal('ka')).error, /Nog niet alles is teruggedraaid/);
  assert.deepEqual(t.geld(), [5000, 4500, 100, 0], 'niemand betaalt voor een tafel waar maar half geld onder ligt');
  assert.equal(t.vragen.length, 0);

  t.saldi[ZAAK] = 600;                                          // er kwam weer geld binnen
  assert.match((await t.betaal('kb')).error, /De betaling is teruggedraaid/);
  assert.deepEqual(t.geld(), [5000, 5000, 100, 0]); assert.ok(t.match().participationRefunded.ka);
  await t.zet(v => { v.matches[0].tafel = { supplierCode: 'DATE9', supplierName: 'Tafel', datum: '2027-02-02', tijd: '20:00', soort: 'diner' }; });
  await t.betaal('ka'); const uit = await t.betaal('kb');
  assert.equal(uit.status2, 'reservering-aangevraagd');
  assert.deepEqual(t.geld(), [4000, 4000, 1100, 1000], 'er is weer twee keer tien euro afgeschreven');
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
    assert.equal(t.saldi['lid:VA'], leeg ? 4500 : 5000); assert.equal(!!t.match().betaald.ka, leeg, 'wat er staat is waar');
  }
});

for (const [waar, json] of OPSLAG) {
  test('twee leden betalen vlak na elkaar: precies een van de twee vraagt de tafel aan (' + waar + ')', async () => {
    for (const na of [0, 3, 6, 12]) {
      const t = tuig({ json }); t.stand.bij = () => beurten(4);
      const uit = await Promise.all([t.betaal('ka'), beurten(na).then(() => t.betaal('kb'))]);
      assert.deepEqual(uit.map(u => u.status), [200, 200], na + ' beurten');
      assert.equal(t.vragen.length, 1, na + ' beurten: een vraag aan de zaak');
      assert.deepEqual([t.match().status, t.match().reserveringId], ['reservering-aangevraagd', 'R1'], na + ' beurten');
      assert.deepEqual(t.geld(), [4000, 4000, 1000, 1000], na + ' beurten');
      assert.deepEqual(t.berichten.map(b => b.wie).sort(), ['ka', 'kb'], na + ' beurten: allebei horen het een keer');
    }
  });

  test('de zaak heeft geen tafel: beiden hebben hun geld terug en kiezen samen een andere plek (' + waar + ')', async () => {
    const t = tuig({ json });
    t.reserveer = v => (v.supplierCode === 'DATE9' ? { status: 409, error: 'Dit tijdstip is inmiddels vol.' } : { ok: true, reservering: { id: 'R2', status: 'aangevraagd' } });
    await t.betaal('ka'); const nee = await t.betaal('kb');
    assert.deepEqual([nee.status, nee.code], [409, 'TABLE_NOT_AVAILABLE']);
    assert.equal(nee.error, 'Tafel kan jullie op 2027-02-02 om 20:00 geen tafel geven. De betaling is teruggedraaid. Kies samen opnieuw een plek.');
    assert.deepEqual(t.geld(), [5000, 5000, 0, 0]);
    const m = t.match();
    assert.deepEqual([m.status, m.tafel, m.betaald, m.sluit], ['wacht-op-betaling', null, {}, undefined]);
    assert.deepEqual(m.halfweg.opties.map(x => x.id), ['o2'], 'de zaak die nee zei staat er niet meer bij');
    assert.deepEqual(t.berichten.map(b => b.wie).sort(), ['ka', 'kb']);
    for (const b of t.berichten) assert.match(b.body, /geen tafel geven\. Uw EUR 10 is teruggeboekt\. Kies samen opnieuw een plek\./);
    assert.deepEqual(t.vonk().meldingen, [], 'er hoeft niemand naar te kijken');

    assert.ok(mag(m, 'ka', 'connection.meet.choose'));
    await t.kies('ka', 'o2'); assert.equal((await t.kies('kb', 'o2')).rond, true);
    assert.deepEqual([t.match().tafel.supplierCode, t.match().tafel.datum, t.match().tafel.tijd, t.match().tafel.prijsPP], ['ANDER1', '2027-02-02', '20:00', 10], 'andere plek, zelfde moment');
    await t.betaal('kb');
    assert.equal((await t.betaal('ka')).status2, 'reservering-aangevraagd');
    assert.deepEqual([...t.geld(), t.saldi[ANDER]], [4000, 4000, 0, 1000, 1000]);
    assert.notEqual(t.vragen[1].idempotencyKey, t.vragen[0].idempotencyKey, 'een andere tafel is een andere vraag');
  });

  test('de zaak antwoordt niet: het geld blijft staan en de volgende tik stelt dezelfde vraag opnieuw (' + waar + ')', async () => {
    for (const wie of ['ka', 'kb']) {
      const t = tuig({ json }); t.reserveer = () => { throw new Error('geen antwoord'); };
      await t.betaal('ka');
      assert.equal((await t.betaal('kb')).status2, 'reservering-onbekend');
      assert.deepEqual(t.geld(), [4000, 4000, 1000, 1000], 'of er een tafel is weet niemand, dus er gaat niets terug');
      assert.ok(mag(t.match(), wie), 'wie betaalde mag het nog eens vragen');
      t.reserveer = () => ({ ok: true, reservering: { id: 'R1', status: 'aangevraagd' } });
      t.stand.doet = false;                                     // de eigen aanvraag kan de laatste plek bezet houden
      assert.equal((await t.betaal(wie)).status2, 'reservering-aangevraagd');
      assert.deepEqual(t.vragen[1], t.vragen[0], 'dezelfde vraag, op dezelfde naam en dezelfde sleutel');
      assert.deepEqual([t.match().status, t.match().reserveringId], ['reservering-aangevraagd', 'R1']);
      assert.ok(!mag(t.match(), wie), 'er ligt nu een aanvraag; betalen kan niet meer');
    }
  });

  test('bleef een aanvraag halverwege steken, dan mag een volgende tik hem na een minuut opnieuw doen (' + waar + ')', async () => {
    const t = tuig({ json }); t.reserveer = () => new Promise(() => {});
    await t.betaal('ka'); t.betaal('kb');
    for (let i = 0; i < 500 && !t.vragen.length; i++) await beurten(1);
    assert.equal((await t.betaal('ka')).al, true); assert.equal(t.vragen.length, 1, 'de ander is nog aan het vragen');
    t.stand.nu = '2027-01-01T10:01:01.000Z'; t.reserveer = () => ({ ok: true, reservering: { id: 'R1', status: 'aangevraagd' } });
    assert.equal((await t.betaal('ka')).status2, 'reservering-aangevraagd');
    assert.deepEqual(t.vragen[1], t.vragen[0]);
  });

  test('zegt de zaak later nee, dan heeft het paar bij de volgende tik alles terug (' + waar + ')', async () => {
    const t = tuig({ json }); await t.betaal('ka'); await t.betaal('kb');
    await t.zet(v => { v.matches[0].status = 'reservering-geweigerd'; v.matches[0].reserveringStatus = 'geweigerd'; });
    assert.ok(mag(t.match(), 'ka')); assert.ok(!mag(t.match(), 'ka', 'connection.meet.choose'), 'eerst het geld terug, dan een andere plek');
    assert.match((await t.betaal('ka')).error, /geen tafel geven\. De betaling is teruggedraaid\./);
    assert.deepEqual(t.geld(), [5000, 5000, 0, 0]);
    assert.deepEqual([t.match().status, t.match().reserveringId, t.match().reserveringStatus], ['wacht-op-betaling', null, undefined]);
    assert.ok(mag(t.match(), 'ka', 'connection.meet.choose'));
  });

  test('loopt de teruggave vast, dan horen het lid en het kantoor dat een keer en maakt het lid het zelf af (' + waar + ')', async () => {
    const t = tuig({ json }); await t.betaal('ka'); t.saldi[ZAAK] = 0; t.stand.doet = false;
    for (let i = 0; i < 3; i++) assert.match((await t.betaal('ka')).error, /Nog niet alles is teruggedraaid/);
    assert.deepEqual(t.geld(), [4500, 5000, 0, 0]);
    assert.deepEqual(t.berichten.map(b => [b.wie, b.title]), [['ka', 'Nog niet alles is terug']]);
    assert.match(t.berichten[0].body, /EUR 5 is teruggeboekt, het deel van de zaak nog niet\. RTG weet ervan/);
    assert.deepEqual(t.vonk().meldingen.map(x => [x.over, x.status, x.reden]), [['VA', 'open', 'Teruggave loopt vast: EUR 5 van Tafel staat nog open.']]);
    assert.deepEqual(t.kantoor, [['sync', { scope: 'vonk' }]]);

    assert.equal(t.match().status, 'terugbetaling-loopt');
    assert.ok(mag(t.match(), 'ka')); assert.ok(mag(t.match(), 'kb')); assert.ok(!mag(t.match(), 'ka', 'connection.meet.choose'));
    t.stand.doet = true;                                        // de zaak doet weer mee
    assert.match((await t.betaal('kb')).error, /Nog niet alles is teruggedraaid/);
    assert.equal(t.saldi['lid:VB'], 5000, 'de ander betaalt niet voor een tafel die sluit');
    t.saldi[ZAAK] = 700;
    assert.match((await t.betaal('ka')).error, /De betaling is teruggedraaid/);
    assert.deepEqual(t.geld(), [5000, 5000, 200, 0]);
    assert.deepEqual(t.berichten.map(b => b.title), ['Nog niet alles is terug', 'Uw betaling is terug']);
    assert.deepEqual(t.vonk().meldingen.map(x => x.status), ['opgelost']); assert.equal(t.match().tafel, null);
  });

  test('twee tikken door elkaar tijdens het teruggeven: precies het betaalde bedrag terug (' + waar + ')', async () => {
    const standen = [];
    for (let na = 0; na <= 40; na += 4) {
      const t = tuig({ json }); await t.betaal('ka'); t.saldi[ZAAK] += 2000; t.stand.doet = false;   // geld van andere gasten
      t.stand.traag = 10;
      await Promise.all([t.betaal('ka'), beurten(na).then(() => t.betaal('kb'))]);
      standen.push({ na, geld: t.geld(), beurt: t.match().betaalbeurt.ka, berichten: t.berichten.length });
    }
    assert.deepEqual(standen.filter(x => x.geld[0] !== 5000).map(x => 'na ' + x.na + ' beurten staat er ' + x.geld[0]), [], 'nooit meer terug dan er betaald is');
    for (const x of standen) assert.deepEqual([...x.geld, x.beurt, x.berichten], [5000, 5000, 2000, 0, 1, 1], x.na + ' beurten: een beurt, een bericht');
  });

  test('sluit of verdwijnt de match terwijl een lid net betaalt, dan krijgt dat lid alles terug (' + waar + ')', async () => {
    for (const hoe of ['sluit', 'weg']) {
      const t = tuig({ json }); await t.betaal('kb');
      t.stand.bij = async b => { if (b.van !== 'lid:VA' || b.naar !== ZAAK) return; t.stand.bij = null;
        if (hoe === 'weg') return t.zet(v => { v.matches = []; });
        t.stand.doet = false; await t.betaal('kb'); t.stand.doet = true; };
      const uit = await t.betaal('ka');
      assert.equal(uit.status, 409, hoe); assert.doesNotMatch(uit.error, /nog niet teruggedraaid/i, hoe);
      assert.deepEqual(t.geld(), hoe === 'weg' ? [5000, 4000, 500, 500] : [5000, 5000, 0, 0], hoe);
      if (hoe === 'sluit') assert.deepEqual([t.match().betaald, t.match().tafel], [{}, null]);
      assert.equal(t.vragen.length, 0, hoe);
    }
  });
}

test('een teruggave die vastloopt staat op de lijst van de betaalkamer, zonder codenaam, tot alles terug is', async () => {
  const t = tuig(), bak = { data: {} }, noop = () => {}, kern = { codenaamVan: k => k, pay: {} };
  kern.betaalRegie = require('../server/kern/betaalregie')({ d: () => ({}), save: noop, env: {}, betaal: { BETALEN_AAN: false, mogelijkheden: () => ({ rails: [] }) } });
  require('../server/opzet/kernlaag7-vonk')(kern, { db: bak, save: noop, crypto, schoon: x => x, accounts: { sleutelVoor: () => 'x'.repeat(32) }, media: {},
    leeftijdVan: () => 30, keyVanCodenaam: noop, haversine: () => 0, etaMinutes: () => 0, notify: noop, sseToCustomer: noop, sseToOffice: noop });
  const lijst = () => kern.betaalRegie.overzicht().problemen;
  assert.deepEqual([lijst(), bak.data], [[], {}], 'kijken maakt niets aan');
  await t.betaal('ka'); t.saldi[ZAAK] = 0; t.stand.doet = false; await t.betaal('ka'); bak.data.vonk = t.vonk();
  assert.deepEqual(lijst().map(x => [x.ernst, x.code, x.tekst]), [['kritiek', 'VONK-TERUGGAVE', 'Teruggave loopt vast: EUR 5 van Tafel staat nog open. Melding m1:0:a.']]);
  assert.doesNotMatch(JSON.stringify(lijst()), /VA/, 'wie er datet hoeft de betaalkamer niet te weten');
  t.saldi[ZAAK] = 500; await t.betaal('ka'); bak.data.vonk = t.vonk();
  assert.deepEqual(lijst(), []);
});

test('was de dag van de tafel al voorbij, dan komt er een nieuwe dag en blijft de zaak kiesbaar', async () => {
  const t = tuig(); t.reserveer = v => (v.datum < t.stand.nu.slice(0, 10) ? { status: 400, error: 'Kies een datum vanaf vandaag.' } : { ok: true, reservering: { id: 'R1', status: 'aangevraagd' } });
  await t.betaal('ka'); t.stand.nu = '2027-02-03T10:00:00.000Z';
  assert.equal((await t.betaal('kb')).code, 'TABLE_NOT_AVAILABLE'); assert.deepEqual(t.geld(), [5000, 5000, 0, 0]);
  assert.deepEqual(t.match().halfweg.opties.map(x => x.id), ['o1', 'o2']);
  await t.kies('ka', 'o1'); await t.kies('kb', 'o1'); assert.equal(t.match().tafel.datum, '2027-02-06');
  await t.betaal('ka'); assert.equal((await t.betaal('kb')).status2, 'reservering-aangevraagd');
});

test('betaalden beiden al en vroeg niemand de tafel aan, dan doet de volgende tik dat alsnog', async () => {
  const t = tuig(); await t.zet(v => { v.matches[0].betaald = { ka: '2026-12-30T10:00:00.000Z', kb: '2026-12-30T10:00:00.000Z' }; });
  assert.ok(mag(t.match(), 'ka'));
  assert.equal((await t.betaal('ka')).status2, 'reservering-aangevraagd');
  assert.equal(t.vragen.length, 1); assert.deepEqual(t.geld(), [5000, 5000, 0, 0], 'er is niet nog eens betaald');
});

test('dezelfde aanvraag nog eens is geen tweede tafel: de reservering van de eerste keer komt terug', async () => {
  const t = tuig({ json: true }), noop = () => {}; let stuk = true, nr = 0;
  const zaak = { code: 'DATE9', name: 'Tafel', tables: [{ name: 'T1', seats: 2 }], settings: {} };
  const { reserveerTafel } = require('../server/kern/ervaring/tafels')({ db: t.bak, save: noop, findSupplier: () => zaak, notify: noop, crypto,
    notifySupplier: () => { if (stuk) throw new Error('de lijn viel weg'); }, sseToCustomer: noop, sseToSupplier: noop, sseToOffice: noop,
    id: () => 'R' + ++nr, nu: () => t.stand.nu, vandaag: () => '2027-01-01', rond: x => x, MELDING_SCOPES: {}, optieAan: () => true, trustPlane: null });
  t.reserveer = (vraag, sess, naam) => reserveerTafel(sess, naam, vraag);
  await t.betaal('ka'); assert.equal((await t.betaal('kb')).status2, 'reservering-onbekend');
  assert.equal(t.bak.data.reserveringen.length, 1, 'de aanvraag was wel aangekomen');
  stuk = false;
  assert.equal((await t.betaal('ka')).status2, 'reservering-aangevraagd');
  assert.deepEqual(t.bak.data.reserveringen.map(r => r.id), ['R1']); assert.equal(t.match().reserveringId, 'R1');
  assert.doesNotMatch(JSON.stringify(t.bak.data.reserveringen), /vonk:m1/, 'de zaak krijgt het kenmerk van de match niet te zien');
  assert.match(reserveerTafel({ key: 'kb', tier: 'rtg' }, 'VB', { supplierCode: 'DATE9', datum: '2027-02-02', tijd: '20:00', personen: 2 }).error, /al een reservering/, 'zonder sleutel blijft een tweede aanvraag een tweede');
});
