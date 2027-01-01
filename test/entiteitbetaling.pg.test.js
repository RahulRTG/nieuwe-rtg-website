/* EEN BETALING DIE HALVERWEGE BLIJFT STEKEN, OP ECHTE POSTGRESQL
   (bedrijf/entiteitbetaling.js, bedrijf/eerstvast.js).

   WAAROM DEZE TOETS ER IS. Op PostgreSQL landt alles van een verzoek in een commit, na
   het antwoord. Kreeg de rekening er intussen geld bij, of betaalde iemand een andere
   uitgave, dan botste die commit en was alles weg, ook dat er een betaling liep. De bank
   had de opdracht wel. Vertrok de eigenaar daarna, dan zei RTG "betaal buiten RTG" en
   werd dezelfde rekening twee keer betaald. Geen enkele toets draaide dit op PostgreSQL.

   Nu staat de start vast voordat er wordt geboekt, en sinds 1 januari 2027 de boeking
   voordat de bank wordt gebeld. Een botsing kan dus alleen nog VOOR de bank vallen; daar
   wacht deze toets nu (test/lib/wachtbank.js, houdVast). De bank onthoudt zelf wat zij
   kreeg; het SALDO is het andere bewijs.

   1. de commit botst: er loopt zichtbaar een betaling, niemand noteert een tweede, de bank
      weet van niets, en nog eens drukken betaalt een keer;
   2. en vertrekt de eigenaar daarna, dan gaat er ook niets buiten RTG om;
   3. de bank zegt nee: dan blijft er niets hangen, al wordt een weigering teruggedraaid;
   4. de server valt weg voordat de boeking vaststaat: de start staat er na de herstart nog;
   5. de server valt weg terwijl de bank bezig is: de boeking en de notitie staan er, en er
      gaat geen tweede opdracht naar de bank.

   Hoort bij de verplichte PostgreSQL-lijst (scripts/lib/pg-toetslijst.js); zonder database
   is hij rood en niet overgeslagen.
   Draai: DATABASE_URL=postgres://... node --test test/entiteitbetaling.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { wereld, kort } = require('./lib/entiteitgeld'), wachtbank = require('./lib/wachtbank');
const { wachtOpWaarde } = require('./helper');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; een betaling die halverwege blijft steken vraagt PostgreSQL');

async function metBank(doe) {
  const pg = await require('./lib/living-world-pg-database')(BRON), bank = wachtbank();
  let w;
  try {
    w = await wereld({ DATABASE_URL: pg.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', ...bank.omgeving });
    assert.equal((await w.kies('entiteit', w.eva.context)).status, 200);
    w.rij = async (id) => { const u = (await w.lijst(w.dan.context)).uitgaven.find((x) => x.id === id); return [u.stand, !!u.betaalGestart]; };
    /* RTG heeft geboekt, maar het staat nog niet vast en de bank weet van niets. */
    w.voorVastleggen = async (id) => {
      bank.houdVast();
      const druk = w.betaal(id);
      druk.catch(() => {});
      await wachtOpWaarde(() => bank.geboekt(), { ms: 15000, wat: 'de boeking die nog niet vaststaat' });
      return druk;
    };
    await doe(w, bank);
  } finally {
    bank.laatGaan();
    if (w) await w.f.sluit();
    bank.weg(); await pg.close();
  }
}

/* Voordat de boeking vaststaat, betaalt een klant op dezelfde rekening. */
async function botsing(w, bank, id) {
  const wacht = { druk: null };
  wacht.druk = w.voorVastleggen(id);
  await wachtOpWaarde(async () => (await w.rij(id))[1], { ms: 15000, wat: 'een zichtbare start' });
  await w.ontvangst(1000);
  bank.laatGaan();
  return wacht.druk;
}

test('1. de vastlegging botst: de betaling blijft zichtbaar, wordt niet dubbel genoteerd, en gaat een keer door', { timeout: 240000 }, async () => {
  await metBank(async (w, bank) => {
    const id = await w.uitgave(120);
    const lopend = w.voorVastleggen(id);
    assert.deepEqual(await wachtOpWaarde(async () => { const r = await w.rij(id); return r[1] && r; }, { wat: 'een zichtbare start' }), ['goedgekeurd', true],
      'iedereen ziet dat er een betaling loopt, ook voordat de bank antwoordt');
    const tweede = await w.betaal(id);
    assert.equal(tweede.status, 409, kort(tweede));
    assert.match(tweede.body.error, /op dit moment verwerkt/);
    assert.equal((await w.noteer(id, 'BANK-1')).status, 409, 'en niemand noteert er een tweede naast');
    await w.ontvangst(1000);
    bank.laatGaan();
    const r = await lopend;
    assert.equal(r.status, 409, 'de rekening is intussen gewijzigd: ' + kort(r));
    assert.match(r.body.error, /gestart/);
    assert.match(r.body.error, /niet op een andere manier/);
    assert.doesNotMatch(r.body.error, /probeer nogmaals/);
    assert.deepEqual(await w.rij(id), ['goedgekeurd', true], 'RTG weet nog dat er een betaling is gestart');
    assert.equal(bank.opdrachten().length, 0, 'een boeking die niet vaststaat belt de bank niet');
    assert.equal(await w.saldo(), 41000, 'de boeking zelf staat er nog niet');

    /* De weg waarlangs een rekening twee keer werd betaald. */
    assert.equal((await w.kies('extern', w.eva.context)).status, 200);
    assert.equal((await w.noteer(id, 'BANK-1')).status, 409, 'ook niet na overschakelen naar buiten RTG');
    const vraag = await w.betaal(id);
    assert.equal(vraag.status, 409, kort(vraag));
    assert.match(vraag.body.error, /nog niet bevestigd/);
    assert.equal(bank.opdrachten().length, 0, 'die druk vroeg alleen, en bood niets aan');

    assert.equal((await w.kies('entiteit', w.eva.context)).status, 200);
    const nogEens = await w.betaal(id);
    assert.equal(nogEens.status, 200, kort(nogEens));
    await wachtOpWaarde(() => bank.opdrachten().length > 0, { ms: 15000, wat: 'de opdracht bij de bank' });
    assert.deepEqual([bank.opdrachten().length, bank.betalingen()], [1, 1], 'nu pas, en een keer');
    assert.equal(await w.saldo(), 41000 - 12000, 'een keer afgeschreven');
    assert.equal((await w.rij(id))[0], 'betaald');
    assert.equal((await w.betaal(id)).status, 200, 'dezelfde druk nog eens geeft hetzelfde antwoord');
    assert.equal(bank.opdrachten().length, 1);
  });
});

test('2. vertrekt de eigenaar na zo een botsing, dan wordt de rekening niet buiten RTG nog eens betaald', { timeout: 240000 }, async () => {
  await metBank(async (w, bank) => {
    const id = await w.uitgave(130), r = await botsing(w, bank, id);
    assert.equal(r.status, 409, kort(r));
    await w.vertrekt(w.eva);
    const vraag = await w.betaal(id);
    assert.equal(vraag.status, 409, kort(vraag));
    assert.match(vraag.body.error, /nog niet bevestigd/);
    assert.equal((await w.noteer(id, 'EIGEN-BANK-1')).status, 409, 'dit gaf 200, en dan kon de leverancier twee keer betaald worden');
    assert.deepEqual(await w.rij(id), ['goedgekeurd', true]);
    assert.equal(bank.betalingen(), 0);
  });
});

test('3. zegt de bank zelf nee, dan blijft er niets hangen', { timeout: 240000 }, async () => {
  await metBank(async (w, bank) => {
    const id = await w.uitgave(500), nee = await w.betaal(id);
    assert.equal(nee.status, 402, 'er staat 400 euro op de rekening: ' + kort(nee));
    assert.deepEqual(await w.rij(id), ['goedgekeurd', false], 'er is niets gebeurd, dus er loopt ook niets');
    assert.equal(bank.opdrachten().length, 0);
    assert.equal((await w.kies('extern', w.eva.context)).status, 200);
    assert.equal((await w.noteer(id, 'BANK-2')).status, 200, 'en dan mag het buiten RTG');
  });
});

test('4. valt de server weg voordat de boeking vaststaat, dan staat de start er daarna nog', { timeout: 240000 }, async () => {
  await metBank(async (w, bank) => {
    const id = await w.uitgave(110), lopend = w.voorVastleggen(id).catch((e) => e);
    await wachtOpWaarde(async () => (await w.rij(id))[1], { ms: 15000, wat: 'een zichtbare start' });
    await wachtOpWaarde(() => bank.geboekt(), { ms: 15000, wat: 'de boeking die nog niet vaststaat' });
    await w.f.herstart();
    assert.ok((await lopend) instanceof Error, 'het verzoek is met de server verdwenen');
    bank.laatGaan();
    assert.deepEqual(await w.rij(id), ['goedgekeurd', true]);
    assert.equal(bank.opdrachten().length, 0, 'de bank heeft er niets van gehoord');
    assert.equal(await w.saldo(), 40000, 'en er is niets afgeschreven');
    assert.equal((await w.noteer(id, 'BANK-3')).status, 409);
    const r = await w.betaal(id);
    assert.equal(r.status, 200, kort(r));
    await wachtOpWaarde(() => bank.opdrachten().length > 0, { ms: 15000, wat: 'de opdracht bij de bank' });
    assert.deepEqual([bank.opdrachten().length, bank.betalingen()], [1, 1]);
    assert.equal((await w.rij(id))[0], 'betaald');
  });
});

test('5. valt de server weg terwijl de bank bezig is, dan staat alles er en gaat er geen tweede opdracht uit', { timeout: 240000 }, async () => {
  await metBank(async (w, bank) => {
    const id = await w.uitgave(110);
    bank.houd();
    const r = await w.betaal(id);
    assert.equal(r.status, 200, 'het antwoord wacht niet op de bank: ' + kort(r));
    await wachtOpWaarde(() => bank.opdrachten().length > 0, { ms: 15000, wat: 'de opdracht bij de bank' });
    assert.equal(await w.saldo(), 40000 - 11000, 'toen de bank het hoorde, stond de boeking al vast');
    await w.f.herstart();
    bank.laatGaan();
    assert.equal((await w.rij(id))[0], 'betaald');
    assert.equal(await w.saldo(), 40000 - 11000);
    assert.equal((await w.noteer(id, 'BANK-4')).status, 409, 'niemand noteert er een tweede naast');
    assert.deepEqual((await w.betaal(id)).body, r.body, 'nog eens drukken geeft hetzelfde antwoord');
    assert.equal(bank.betalingen(), 1);
  });
});
