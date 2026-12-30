/* DE BETALING STAAT VAST VOORDAT DE BANK WORDT GEBELD, OOK ALS HET ANTWOORD EEN WEIGERING IS.

   Op PostgreSQL legt een verzoek zijn werk pas aan het eind vast, en alleen als het slaagt. "Uw betaling
   wacht op bevestiging" is een weigering (402), en de bank kan daarna gewoon afschrijven: dan moet RTG die
   betaling kennen. Hier draait de betaalwaarheid zoals opzet/betaalketen.js haar bedraadt, op de echte
   opslaglaag met een nagespeelde verbinding (test/lib/verzoekopslag.js). Langs de echte deur op een echte
   database: test/weigering-blijft.pg.test.js.
   Draai los: node --test test/betaalwaarheid-vast.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const context = require('../server/db/verzoekcontext');
const { opslag, db } = require('./lib/verzoekopslag');

// elke toets haar eigen betaling: het bewijsvlak is van het hele proces en kent een betaling een keer
let nummer = 0;

/* `bank` zegt wat de provider antwoordt; `gebeld` onthoudt per gesprek wat er toen al vaststond. */
function tuig(begin) {
  const o = opslag({ betaalWaarheid: {}, betaalWaarheidMeldingen: {}, bestellingen: {}, ...begin });
  const bank = { status: 'succeeded', terug: 'refunded', fout: null, tussendoor: null }, gebeld = [];
  const vraag = { actor: 'acc:1', idem: 'proef-' + (++nummer), soort: 'bestelling', bronRef: 'rek-1', centen: 2500 };
  let n = 0, p = 0;
  const vastgelegd = () => Object.values(o.bewaard('betaalWaarheid') || {});
  const bel = (wat, uit) => {
    gebeld.push({ wat, vast: vastgelegd()[0] });
    if (bank.fout) throw Object.assign(new Error('geen antwoord van de bank'), bank.fout);
    return uit;
  };
  const save = () => context.noteerSave();
  const rail = {
    maakBetaling: async v => { if (bank.tussendoor) { const doe = bank.tussendoor; bank.tussendoor = null; await doe(); }
      return bel('betaling', { id: 'pi_' + (++p), status: bank.status, aanbieder: 'stripe', bedrag: bank.bedrag || v.bedrag, valuta: v.valuta }); },
    haalBetaling: async (_a, id) => bel('navraag', { id, status: bank.status, aanbieder: 'stripe', bedrag: 2500, valuta: 'eur' }),
    maakTerugbetaling: async v => bel('terug', { id: 're_' + (++n), status: bank.terug, aanbieder: 'stripe', bedrag: v.bedrag, valuta: v.valuta })
  };
  const { betaalWaarheid: bw } = require('../server/opzet/betaalketen')({ db, save, crypto, env: {},
    bewerkCollectie: o.stap, log: { uitzondering() {} }, betaal: rail });
  bw.registreerAfhandeling('bestelling', async r => {
    db.data.bestellingen[r.bronRef] = { betaald: true, betalingId: r.id }; save();
    if (bank.domeinFout) throw new Error('de zaak kon het niet bevestigen');
  });
  const start = (opties) => o.verzoek(async () => bw.begin(bw.maak(vraag).id, { aanbieder: 'stripe' }), opties);
  /* Nog een betaling, voor hetzelfde of een ander stuk; `enkel` zegt dat er maar een tegelijk mag lopen. */
  const nog = (bronRef, enkel) => bw.begin(bw.maak({ ...vraag, idem: 'proef-' + (++nummer), bronRef }).id, { aanbieder: 'stripe', enkel });
  /* Het bewijsvlak zoals opzet/trust-bewijs.js het aansluit; het hangt aan het hele proces, dus na de toets gaat het eraf. */
  const metBewijs = (t, betaal = {}) => {
    t.after(() => require('../server/kern/bewijsvlak/runtime').configure({ state: {} }));
    Object.assign(rail, betaal);
    require('../server/opzet/trust-bewijs')({ db, save, betaal: rail, vindReservering: () => null });
  };
  /* Van elke betaling met bewijs hoe vaak dat er ligt; `heel` zegt of de keten sluit. */
  const bewijs = () => {
    const vast = o.bewaard('trustEvidence') || {}, per = {};
    for (const e of Object.values((vast.v3 || {}).evidence || {}))
      if (e.factType === 'payment.ledger.posted') per[e.subjectRef.id] = (per[e.subjectRef.id] || 0) + 1;
    return { per, heel: require('../server/kern/bewijsvlak/ledger-verifier').verifieerLedger(vast.ledger || []).ok, regels: (vast.ledger || []).length };
  };
  return { db: () => db.data, save, o, bw, bank, gebeld, start, nog, metBewijs, bewijs, alle: vastgelegd, rij: () => vastgelegd()[0],
    soorten: () => vastgelegd()[0].gebeurtenissen.map(g => g.soort) };
}

test('wacht de betaling op de bank, dan kent RTG haar, al krijgt het lid een weigering', async () => {
  const t = tuig(); t.bank.status = 'processing';
  const uit = await t.start({ geweigerd: true });
  assert.equal(uit.betaling.status, 'IN_BEHANDELING');
  assert.equal(t.gebeld.length, 1);
  assert.ok(t.gebeld[0].vast, 'zij stond er al toen de bank werd gebeld');
  assert.equal(t.gebeld[0].vast.gebeurtenissen.at(-1).soort, 'PROVIDER_START');
  assert.deepEqual([t.rij().status, t.rij().providerId], ['IN_BEHANDELING', 'pi_1']);
  // en de bevestiging die later komt, vindt haar
  t.bank.status = 'succeeded';
  await t.o.verzoek(() => t.bw.providerMelding({ eventId: 'evt_1', aanbieder: 'stripe', providerId: 'pi_1', referentie: t.rij().id,
    status: 'succeeded', bedrag: 2500, valuta: 'eur', type: 'payment_intent.succeeded' }));
  assert.equal(t.rij().status, 'BEVESTIGD'); assert.ok(t.rij().afgehandeldAt);
  assert.equal(t.o.bewaard('bestellingen')['rek-1'].betaald, true);
});

test('zegt de bank nee, dan staat dat nee vast en wordt er niet opnieuw gebeld als het lid het herhaalt', async () => {
  const t = tuig(); t.bank.status = 'canceled';
  await t.start({ geweigerd: true });
  const status = t.rij().status;
  assert.ok(['GEWEIGERD', 'GEANNULEERD', 'VERLOPEN', 'MISLUKT'].includes(status), status);
  await t.start({ geweigerd: true });
  assert.deepEqual(t.gebeld.map(g => g.wat), ['betaling', 'navraag'], 'dezelfde betaling wordt opgevraagd, niet nog eens gestart');
});

test('antwoordt de bank niet, dan staat de poging vast en krijgt de aanroeper die fout', async () => {
  const t = tuig(); t.bank.fout = { code: 'ECONNRESET' };
  await assert.rejects(t.start({ geweigerd: true }), /geen antwoord van de bank/);
  assert.deepEqual(t.soorten().slice(-2), ['PROVIDER_START', 'PROVIDER_FOUT']);
});

test('lukt het vastleggen vooraf niet, dan wordt de bank niet gebeld', async () => {
  const t = tuig(); t.o.stand.faal = sql => sql === 'COMMIT';
  await assert.rejects(t.start({ geweigerd: true }), /lukt niet/);
  assert.deepEqual(t.gebeld, []); assert.equal(t.rij(), undefined);
});

test('betaald, maar de zaak kan het niet bevestigen: het geld en de poging staan vast, het halve werk niet, en de volgende ronde maakt het af', async () => {
  const t = tuig(); t.bank.domeinFout = true;
  await assert.rejects(t.start({ geweigerd: true }), { code: 'BETAAL_AFHANDELING_MISLUKT' });
  assert.deepEqual([t.rij().status, t.rij().afhandelingPogingen, t.rij().afgehandeldAt], ['BEVESTIGD', 1, undefined]);
  assert.match(t.rij().afhandelingLaatsteFout, /niet bevestigen/);
  assert.deepEqual(t.o.bewaard('bestellingen'), {}, 'wat de zaak half deed gaat niet mee');
  t.bank.domeinFout = false;
  await t.o.verzoek(() => t.bw.ronde({ tot: Date.now() + 3600000 }));
  assert.ok(t.rij().afgehandeldAt); assert.equal(t.o.bewaard('bestellingen')['rek-1'].betaald, true);
  assert.equal(t.gebeld.filter(g => g.wat === 'betaling').length, 1);
});

test('een ander bedrag dan gevraagd gaat naar controle, en dat blijft staan', async () => {
  const t = tuig(); t.bank.bedrag = 2400;
  await t.start({ geweigerd: true });
  assert.deepEqual([t.rij().status, t.rij().blokkade], ['CONTROLE_NODIG', 'bedrag-wijkt-af']);
});

test('een terugbetaling is vastgelegd voordat de bank wordt gebeld, en haar uitkomst erna, wat de aanroeper ook antwoordt', async () => {
  const t = tuig(); await t.start();
  const terug = opties => t.o.verzoek(() => t.bw.terugbetalen(t.rij().id, { idem: 'terug', centen: 1000, reden: 'kwam niet' }), opties);
  t.bank.fout = { code: 'ECONNRESET' };
  await assert.rejects(terug({ geweigerd: true }), /geen antwoord/);
  const [op] = t.gebeld.at(-1).vast.terugbetaalOpdrachten;
  assert.deepEqual([op.status, op.centen], ['VASTGELEGD', 1000], 'het bedrag was gereserveerd');
  assert.equal(t.rij().terugbetaalOpdrachten[0].pogingen, 1); assert.match(t.rij().terugbetaalOpdrachten[0].laatsteFout, /geen antwoord/);
  t.bank.fout = null;
  const uit = await terug({ geweigerd: true });
  assert.equal(uit.status, 'GEDEELTELIJK_TERUGBETAALD');
  assert.deepEqual([t.rij().status, t.rij().terugbetaaldCenten, t.rij().terugbetaalOpdrachten.length], ['GEDEELTELIJK_TERUGBETAALD', 1000, 1]);
});

test('zonder vastlegging vooraf gaat er ook geen terugbetaling de deur uit', async () => {
  const t = tuig(); await t.start();
  t.o.stand.faal = sql => sql === 'COMMIT';
  await assert.rejects(t.o.verzoek(() => t.bw.terugbetalen(t.rij().id, { idem: 'terug', centen: 1000 }), { geweigerd: true }), /lukt niet/);
  assert.deepEqual(t.gebeld.map(g => g.wat), ['betaling']); assert.equal(t.rij().terugbetaalOpdrachten, undefined);
});

/* TWEE BETALINGEN IN EEN VERZOEK. "Alles betalen" en een pakket meldingen van de bank handelen er een af en
   beginnen dan aan de volgende. Die legt de betaalwaarheid vroeg vast, en het werk van de eerste nog niet. */
const keten = r => r.gebeurtenissen.every((g, i) => g.vorig === (i ? r.gebeurtenissen[i - 1].zegel : 'BEGIN'));

test('valt de bank uit bij de tweede betaling, dan komt het werk van de eerste er in de volgende ronde alsnog', async () => {
  const t = tuig();
  await assert.rejects(t.o.verzoek(async () => {
    await t.nog('rek-1');
    t.bank.fout = { code: 'ECONNRESET' };
    await t.nog('rek-2');
  }), /geen antwoord/);
  const eerste = () => t.alle().find(r => r.bronRef === 'rek-1');
  assert.equal(eerste().status, 'BEVESTIGD', 'het geld is binnen');
  assert.deepEqual(t.o.bewaard('bestellingen'), {}, 'en het werk van de zaak ging met het verzoek terug');
  assert.equal(eerste().afgehandeldAt, undefined, 'dan zegt RTG ook niet dat het gedaan is');
  t.bank.fout = null;
  await t.o.verzoek(() => t.bw.ronde({ tot: Date.now() + 3600000 }));
  assert.ok(eerste().afgehandeldAt); assert.equal(t.o.bewaard('bestellingen')['rek-1'].betaald, true);
});

test('lukken ze allebei, dan staan ze allebei een keer afgehandeld, met een sluitende keten', async () => {
  const t = tuig();
  await t.o.verzoek(async () => {
    await t.nog('rek-1'); await t.nog('rek-2');
    const [een] = Object.values(db.data.betaalWaarheid);
    assert.ok(een.afgehandeldAt, 'binnen het verzoek is de eerste gewoon klaar');
    await t.bw.begin(een.id, { aanbieder: 'stripe' }); // nog eens vragen handelt haar niet nog eens af
  });
  assert.equal(t.alle().length, 2);
  for (const r of t.alle()) {
    assert.ok(r.afgehandeldAt, r.bronRef); assert.ok(keten(r), r.bronRef);
    assert.equal(r.gebeurtenissen.filter(g => g.soort === 'DOMEIN_AFGEHANDELD').length, 1, r.bronRef);
  }
  assert.deepEqual(Object.keys(t.o.bewaard('bestellingen')).sort(), ['rek-1', 'rek-2']);
  assert.equal(t.gebeld.length, 2);
});

test('twee tabbladen rekenen dezelfde rekening af: de bank wordt een keer gebeld', async () => {
  const t = tuig(); let tweede;
  t.bank.tussendoor = async () => { tweede = await t.o.verzoek(() => t.nog('rek-1', [])).then(() => 'betaald', e => e); };
  await t.o.verzoek(() => t.nog('rek-1', []));
  assert.equal(tweede.code, 'BETAALBRON_BEZET'); assert.equal(tweede.nietVerstuurd, true, 'er is niets verstuurd');
  assert.equal(tweede.betalingId, t.gebeld[0].vast.id, 'zij wijst de betaling aan die er loopt');
  assert.equal(t.gebeld.length, 1); assert.equal(t.alle().length, 1);
  assert.deepEqual(t.o.storingen, [], 'en de opslag blijft open voor de rest');
});

test('wat al verwerkt of afgewezen is houdt een nieuwe betaling niet tegen, en opladen mag altijd twee keer', async () => {
  const t = tuig();
  const eerste = await t.o.verzoek(() => t.nog('rek-1', []));
  await assert.rejects(t.o.verzoek(() => t.nog('rek-1', [])), { code: 'BETAALBRON_BEZET' });
  await t.o.verzoek(() => t.nog('rek-1', [eerste.betaling.id])); // de rest van dezelfde rekening
  t.bank.status = 'canceled'; await t.o.verzoek(() => t.nog('rek-2', []));
  t.bank.status = 'succeeded'; await t.o.verzoek(() => t.nog('rek-2', []));
  await t.o.verzoek(() => t.nog('tegoed')); await t.o.verzoek(() => t.nog('tegoed'));
  assert.equal(t.gebeld.length, 6);
});

test('ging er elders net iets terug dat dit verzoek niet zag, dan betaalt het niet ook nog eens terug', async () => {
  const t = tuig(); await t.start();
  const id = t.rij().id, terug = idem => t.o.verzoek(() => t.bw.terugbetalen(id, { idem, centen: 1000, reden: 'een ' + idem }));
  t.o.ander('betaalWaarheid', kaart => { kaart[id].terugbetaalOpdrachten = [{ id: 'TR-ELDERS', idemSleutel: 'x', centen: 1000, status: 'BEVESTIGD' }]; });
  const fout = await terug('twee').then(() => null, e => e);
  assert.deepEqual([fout.code, fout.nietVerstuurd, fout.status], ['TERUGBETALING_INGEHAALD', true, 409]);
  assert.deepEqual(t.gebeld.map(g => g.wat), ['betaling'], 'de bank is er niet voor gebeld');
  assert.deepEqual(t.rij().terugbetaalOpdrachten.map(o => o.id), ['TR-ELDERS']); assert.deepEqual(t.o.storingen, []);
});

test('ook een betaling die op een andere server begon houdt een tweede voor hetzelfde stuk tegen', async () => {
  const t = tuig();
  t.o.ander('betaalWaarheid', kaart => { kaart['BW-ELDERS'] = { id: 'BW-ELDERS', soort: 'bestelling', bronRef: 'rek-1', centen: 2500,
    status: 'WACHT_OP_KLANT', gebeurtenissen: [] }; });
  await assert.rejects(t.o.verzoek(() => t.nog('rek-1', [])), { code: 'BETAALBRON_BEZET', betalingId: 'BW-ELDERS' });
  assert.equal(t.gebeld.length, 0); assert.equal(t.alle().length, 1);
});

test('zonder verzoek (JSON, SQLite) geldt dezelfde grens, op wat er dan staat', async () => {
  const t = tuig();
  t.bank.status = 'processing'; await t.nog('rek-1', []);
  await assert.rejects(t.nog('rek-1', []), { code: 'BETAALBRON_BEZET' });
  assert.equal(t.gebeld.length, 1);
});

/* HET BEWIJS VAN EEN BETALING (server/kern/bewijsvlak) ligt in dezelfde vastlegging als haar uitkomst. */
test('een bevestigde betaling en haar bewijs liggen samen vast, ook als het verzoek daarna weigert', async t => {
  const w = tuig({ trustEvidence: {} }); w.metBewijs(t);   // een verse database: alleen het geheugen heeft de lege vakken al
  await w.start({ geweigerd: true });
  const id = w.rij().id;
  assert.equal(w.rij().status, 'BEVESTIGD');
  assert.deepEqual([w.bewijs().per, w.bewijs().heel], [{ [id]: 1 }, true]);
  assert.equal(w.rij().afgehandeldAt, undefined);
  await w.o.verzoek(() => w.bw.ronde({ tot: Date.now() + 3600000 }));   // later alsnog afgehandeld
  assert.ok(w.rij().afgehandeldAt); assert.deepEqual(w.bewijs().per, { [id]: 1 }, 'en er komt geen tweede bewijs bij');
});

test('vijf leden betalen tegelijk: elke betaling heeft haar bewijs, en de keten sluit', async t => {
  const w = tuig(); w.metBewijs(t);
  await w.o.verzoek(() => w.nog('rek-0', []));
  const perKeer = w.bewijs().regels;
  await Promise.all([1, 2, 3, 4, 5].map(nr => w.o.verzoek(() => w.nog('rek-' + nr, []))));
  assert.equal(w.alle().length, 6); assert.ok(w.alle().every(r => r.status === 'BEVESTIGD' && r.afgehandeldAt));
  assert.deepEqual(w.bewijs().per, Object.fromEntries(w.alle().map(r => [r.id, 1])));
  assert.deepEqual([w.bewijs().heel, w.bewijs().regels], [true, 6 * perKeer]);
  assert.deepEqual(w.o.storingen, []);
});

test('weigert het bewijsvlak, dan staat de uitkomst van de bank er toch, en hoort de aanroeper het', async t => {
  const w = tuig(); let gevraagd = 0;
  w.metBewijs(t, { providerBewijsVan: () => ({ verzonnen: true }), providerAssertionVan: () => ({}),
    verifieerProviderBewijs() { gevraagd++; throw Object.assign(new Error('vals bewijs'), { code: 'INGRESS_PROOF_INVALID' }); } });
  const fout = await w.start().then(() => null, e => e);
  assert.ok(fout && fout.code !== 'PG_REQUEST_CONFLICT', String(fout && fout.code)); assert.ok(gevraagd, 'het bewijsvlak heeft echt gekeurd');
  assert.deepEqual([w.rij().status, w.rij().providerId], ['BEVESTIGD', 'pi_1']);
  assert.deepEqual([w.bewijs().per, w.bewijs().heel], [{}, true]);
  assert.equal(w.gebeld.length, 1);
});

/* Bijna geen plek meer voor bewijs (server/kern/betaalwaarheid/bewijsruimte.js): 10.000 past er in dit vak. */
const bewijsVan = n => ({ trustEvidence: { v3: { conflicts: Object.fromEntries(Array.from({ length: n }, (_, i) => ['c' + i, { nr: i }])) } } });

test('is er geen plek meer voor het bewijs, dan wordt de bank niet gebeld en leest de klant dat er niets is afgeschreven', async t => {
  const w = tuig(bewijsVan(9800)); w.metBewijs(t);
  const fout = await w.start({ geweigerd: true }).then(() => null, e => e);
  assert.equal(fout.code, 'BETAALBEWIJS_GEEN_RUIMTE'); assert.equal(fout.nietVerstuurd, true);
  assert.deepEqual(w.gebeld, []);
  const { weigering } = require('../server/kern/betaalwaarheid/bewijsruimte');
  assert.deepEqual([weigering(fout, 'BW-1').status, weigering(fout, 'BW-1').betalingId], [503, 'BW-1']);
  assert.match(weigering(fout).error, /niets afgeschreven/);
  assert.equal(weigering(new Error('iets anders')), null);
});

test('een betaling die al aan de bank is aangeboden mag nog af, ook als er voor een nieuwe geen plek is', async t => {
  const w = tuig(bewijsVan(9799)); w.metBewijs(t); w.bank.fout = { code: 'ECONNRESET' };
  await assert.rejects(w.start(), /geen antwoord van de bank/);
  await w.o.verzoek(() => { w.db().trustEvidence.v3.conflicts.erbij = { nr: -1 }; w.save(); });
  assert.equal(require('../server/kern/betaalwaarheid/bewijsruimte').stand(), 'vol');
  w.bank.fout = null;
  await w.start();
  assert.equal(w.rij().status, 'BEVESTIGD');
  await assert.rejects(w.o.verzoek(() => w.nog('rek-2', [])), { code: 'BETAALBEWIJS_GEEN_RUIMTE' });
  assert.equal(w.gebeld.filter(g => g.wat === 'betaling').length, 2, 'twee keer voor de eerste, nooit voor de tweede');
});

test('de stand waarschuwt ruim op tijd, en neemt het bewijsvlak na een storing niets meer aan dan begint er niets', () => {
  const { stand } = require('../server/kern/betaalwaarheid/bewijsruimte');
  const vlak = (used, evidence, schrijfbaar = true) => ({ ledger: { capacity: () => ({ records: { used, limit: 1000 } }) },
    v3: { schrijfbaar: () => schrijfbaar, store: { capacity: () => ({ evidence: { used: evidence, limit: 500 } }) } } });
  assert.deepEqual([[0, 0], [799, 399], [800, 0], [979, 0], [980, 0], [0, 490], [1000, 0]].map(x => stand(vlak(...x))),
    ['ruim', 'ruim', 'bijna-vol', 'bijna-vol', 'vol', 'vol', 'vol']);
  assert.equal(stand(vlak(0, 0, false)), 'dicht');
});

test('geeft de bank geen antwoord, dan liggen de poging en het bewijs daarvan samen vast', async t => {
  const w = tuig(); w.metBewijs(t); w.bank.fout = { code: 'ECONNRESET' };
  await assert.rejects(w.start(), /geen antwoord van de bank/);
  assert.equal(w.soorten().at(-1), 'PROVIDER_FOUT');
  const vast = w.o.bewaard('trustEvidence');
  assert.equal(Object.values(vast.v3.evidence)[0].factType, 'payment.provider.outcome_unknown');
  assert.deepEqual(Object.values(vast.v3.decisions).map(b => b.outcome), ['DO_NOT_RETRY']);
  assert.equal(w.bewijs().heel, true);
});
