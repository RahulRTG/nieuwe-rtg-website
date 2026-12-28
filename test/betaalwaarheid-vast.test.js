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
  const bank = { status: 'succeeded', terug: 'refunded', fout: null }, gebeld = [];
  const vraag = { actor: 'acc:1', idem: 'proef-' + (++nummer), soort: 'bestelling', bronRef: 'rek-1', centen: 2500 };
  let n = 0;
  const vastgelegd = () => Object.values(o.bewaard('betaalWaarheid') || {});
  const bel = (wat, uit) => {
    gebeld.push({ wat, vast: vastgelegd()[0] });
    if (bank.fout) throw Object.assign(new Error('geen antwoord van de bank'), bank.fout);
    return uit;
  };
  const save = () => context.noteerSave();
  const { betaalWaarheid: bw } = require('../server/opzet/betaalketen')({ db, save, crypto, env: {},
    bewerkCollectie: o.stap, log: { uitzondering() {} },
    betaal: {
      maakBetaling: async v => bel('betaling', { id: 'pi_1', status: bank.status, aanbieder: 'stripe', bedrag: bank.bedrag || v.bedrag, valuta: v.valuta }),
      haalBetaling: async (_a, id) => bel('navraag', { id, status: bank.status, aanbieder: 'stripe', bedrag: 2500, valuta: 'eur' }),
      maakTerugbetaling: async v => bel('terug', { id: 're_' + (++n), status: bank.terug, aanbieder: 'stripe', bedrag: v.bedrag, valuta: v.valuta })
    } });
  bw.registreerAfhandeling('bestelling', async r => {
    db.data.bestellingen[r.bronRef] = { betaald: true, betalingId: r.id }; save();
    if (bank.domeinFout) throw new Error('de zaak kon het niet bevestigen');
  });
  const start = (opties) => o.verzoek(async () => bw.begin(bw.maak(vraag).id, { aanbieder: 'stripe' }), opties);
  return { o, bw, bank, gebeld, start, rij: () => vastgelegd()[0],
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
