/* EEN BETALING DIE AL LIEP TOEN DE EIGENAAR WEGGING (bedrijf/entiteitbetaling.js,
   bedrijf/uitgave.js, kern/bank/entiteit.js).

   Een uitgave gaat van de rekening van een entiteit zolang haar eigenaar in de
   werkruimte werkt (test/entiteitbetaling-vertrek.test.js). Die controle mag geen
   betaling doormidden knippen. Zou zij een herhaalde druk alleen maar weigeren, dan
   bleef een uitgave die de bank al had uitgevoerd voor altijd op "niet betaald" staan
   -- en betaalde de werkruimte haar buiten RTG nog een keer.

   Daarom, en telkens met het SALDO als bewijs:

   1. de bank boekte wel, maar de aantekening ontbreekt (de server stopte ertussenin):
      niemand noteert een tweede betaling, en wie opnieuw drukt haalt de aantekening
      op bij de bank. Ook als de werkruimte intussen los is;
   2. de betaling kwam nooit bij de bank aan: er gaat alsnog niets van haar rekening.
      Pas als vaststaat dat er niets is geboekt, mag er buiten RTG worden betaald;
   3. de bank zegt zelf nee: dan is er niets gestart, en blijft er niets hangen;
   4. de vraag aan de bank boekt nooit iets, ook niet als er nog een poging loopt. En
      staat het geld in een ander grootboek, dan heet zij nooit "zeker niet geboekt";
   5. valt de server weg terwijl de bank bezig is, dan weet RTG daarna nog dat er een
      betaling liep. Op PostgreSQL staat dat in test/entiteitbetaling.pg.test.js.

   Wat er gebeurt als het recht vervalt TERWIJL de bank bezig is, staat in
   test/uitgave-betaalstart.test.js: dat vraagt een bank die op bevel wacht.

   Draai los: node --test test/entiteitbetaling-gestart.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { wereld, kort } = require('./lib/entiteitgeld');

const rij = async (w, id) => (await w.lijst(w.dan.context)).uitgaven.find((u) => u.id === id);

test('1. geboekt maar niet genoteerd, en dan gaat de eigenaar weg: een keer betaald, en dat staat er ook', { timeout: 240000 }, async () => {
  const w = await wereld({ RTG_STORE: 'json' }), { v, eva } = w;
  try {
    assert.equal((await w.kies('entiteit', eva.context)).status, 200);
    const buiten = await w.uitgave(120), binnen = await w.uitgave(130, w.prive);
    const kenmerk = {};
    for (const id of [buiten, binnen]) {
      const r = await w.betaal(id);
      assert.equal(r.status, 200, kort(r));
      kenmerk[id] = r.body.uitgave.betaald.kenmerk;
    }
    const over = 40000 - 12000 - 13000;
    assert.equal(await w.saldo(), over);

    /* De server stopte nadat de bank boekte en voordat de uitgave op betaald stond. */
    await w.storing((u) => { for (const id of [buiten, binnen]) { delete u[id].betaald; delete u[id].betaalBon; } });
    assert.deepEqual([(await rij(w, buiten)).stand, !!(await rij(w, buiten)).betaalGestart], ['goedgekeurd', true], 'zo ziet zo een storing eruit');
    await w.vertrekt(eva);

    const dubbel = await w.noteer(buiten, 'BANK-1');
    assert.equal(dubbel.status, 409, 'een tweede betaling buiten RTG wordt niet genoteerd: ' + kort(dubbel));
    assert.match(dubbel.body.error, /Betalen vanaf de entiteit/, 'en het antwoord zegt hoe u ziet wat er gebeurde');

    const na = await w.betaal(buiten);
    assert.equal(na.status, 200, 'de aantekening komt alsnog: ' + kort(na));
    assert.equal(na.body.uitgave.betaald.kenmerk, kenmerk[buiten], 'met het kenmerk van de bank zelf');
    assert.equal((await rij(w, buiten)).stand, 'betaald');
    assert.equal(await w.saldo(), over, 'zonder tweede afschrijving');

    /* Eva maakt de werkruimte los. Dan vervallen ook de goedkeuringen (zij horen bij de
       entiteit van toen), en toch is deze uitgave betaald. */
    assert.equal((await w.los(v.token)).status, 200);
    assert.equal((await w.noteer(binnen, 'BANK-2')).status, 409);
    const ook = await w.betaal(binnen);
    assert.equal(ook.status, 200, kort(ook));
    assert.equal(ook.body.uitgave.betaald.kenmerk, kenmerk[binnen]);
    assert.equal(await w.saldo(), over);
  } finally { await w.f.sluit(); }
});

test('2. gestart maar nooit bij de bank aangekomen: er gaat alsnog niets van haar rekening', { timeout: 240000 }, async () => {
  const w = await wereld({ RTG_STORE: 'json' }), { eva, dan } = w;
  try {
    assert.equal((await w.kies('entiteit', eva.context)).status, 200);
    const net = await w.uitgave(100, w.prive), eerder = await w.uitgave(110, w.prive), sepa = await w.uitgave(120);
    await w.vertrekt(eva);
    const start = (minuten) => ({ entiteitId: w.E, door: dan.id, at: new Date(Date.now() - minuten * 60000).toISOString() });
    await w.storing((u) => { u[net].betaalGestart = start(1); u[eerder].betaalGestart = start(20); u[sepa].betaalGestart = start(20); });

    /* Zo kort geleden kan een andere server er nog mee bezig zijn. */
    const wacht = await w.betaal(net);
    assert.equal(wacht.status, 409, kort(wacht));
    assert.match(wacht.body.error, /kwartier/);
    assert.equal((await w.noteer(net, 'BANK-3')).status, 409, 'tot dan ook niet buiten RTG');

    /* Een overboeking binnen RTG: de bank weet zeker dat zij niet is gedaan. */
    const niet = await w.betaal(eerder);
    assert.equal(niet.status, 409, 'betaald wordt er niet meer: ' + kort(niet));
    assert.match(niet.body.error, /er is niets betaald/i);
    assert.match(niet.body.error, /eigenaar van de gekoppelde entiteit/i, 'en waarom het nu ook niet meer kan');
    assert.equal((await rij(w, eerder)).betaalGestart, null, 'de start is vervallen');
    assert.equal((await w.noteer(eerder, 'BANK-4')).status, 200, 'en dan mag het buiten RTG');

    /* Een SEPA-opdracht kan de bank al hebben bereikt: onbekend is geen nee. */
    const weetniet = await w.betaal(sepa);
    assert.equal(weetniet.status, 409, kort(weetniet));
    assert.match(weetniet.body.error, /niet zeker/);
    assert.match(weetniet.body.error, /RTG/, 'met wie het wel kan nagaan');
    assert.equal((await w.noteer(sepa, 'BANK-5')).status, 409);
    assert.equal(await w.saldo(), 40000, 'er ging niets van de rekening van Eva');
  } finally { await w.f.sluit(); }
});

test('3. zegt de bank zelf nee, dan is er niets gestart en blijft de uitgave niet hangen', { timeout: 240000 }, async () => {
  const w = await wereld(), { eva } = w;
  try {
    assert.equal((await w.kies('entiteit', eva.context)).status, 200);
    const groot = await w.uitgave(500), nog = await w.uitgave(900);
    const nee = await w.betaal(groot);
    assert.equal(nee.status, 402, 'er staat 400 euro op de rekening: ' + kort(nee));
    assert.equal((await rij(w, groot)).betaalGestart, null, 'er is niets gebeurd, dus er loopt ook niets');
    await w.ontvangst(20000);
    assert.equal((await w.betaal(groot)).status, 200, 'met genoeg saldo gaat zij gewoon door');
    assert.equal(await w.saldo(), 60000 - 50000);

    assert.equal((await w.betaal(nog)).status, 402);
    await w.vertrekt(eva);
    assert.equal((await w.noteer(nog, 'BANK-6')).status, 200, 'na een nee van de bank mag het buiten RTG');
    assert.equal(await w.saldo(), 10000);
  } finally { await w.f.sluit(); }
});

/* De echte bank, zonder server. `wacht` houdt een vastlegging op zolang de toets wil.
   Met `motor` staat het geld in het grootboek van de Rust-motor; die wordt hier nooit
   gebeld, want vragen boekt niet. */
async function echteBank(motor) {
  const db = { data: {} }, save = () => {};
  let wacht = Promise.resolve();
  const bijeen = async (werk) => { const r = await werk(); await wacht; return r; };
  const opdrachten = require('../server/kern/betaalopdracht')({ d: () => db.data, save, crypto, nu: () => 1, log: { warn() {} },
    railInzenden: async () => ({ id: 'rail-1', status: 'ingepland' }) });
  const stand = { RTG_MOTOR_GELD: motor ? 'motor' : undefined, RTG_MOTOR_GELD_URL: motor ? 'http://127.0.0.1:9' : undefined };
  const zet = (o) => Object.entries(o).map(([k, v]) => { const oud = process.env[k]; if (v === undefined) delete process.env[k]; else process.env[k] = v; return [k, oud]; });
  const eerder = zet(stand); let bank;
  try {
    ({ bank } = require('../server/kern/bank')({ db, save, bijeen, crypto, schoon: (s, n) => String(s || '').slice(0, n), betaal: {}, pay: {},
      bankregie: require('../server/kern/bankregie').maakBankregie({ db, save, bijeen }), keyVanCodenaam: async (c) => ({ key: c }),
      accounts: {}, sseToCustomer() {}, betaalOpdrachten: opdrachten }));
  } finally { zet(Object.fromEntries(eerder)); }
  bank.entiteitRekeningZet({ open: true, wie: 'toets' });
  const van = (await bank.entiteitRekeningOpen({ entiteitId: 'ENT-A', naam: 'A' })).rekening.iban;
  const naar = (await bank.entiteitRekeningOpen({ entiteitId: 'ENT-B', naam: 'B' })).rekening.iban;
  if (!motor) assert.equal(bank.boek({ van: 'extern:emissie', naar: van, centen: 50000, soort: 'proef' }).ok, true);
  return { db, bank, van, naar, houd: () => { let vrij; wacht = new Promise((r) => { vrij = r; }); return () => { wacht = Promise.resolve(); vrij(); }; },
    stand: () => JSON.stringify([db.data.bankSaldi, db.data.bankBoekingen, db.data.betaalOpdrachten || []]) };
}

test('4. vragen wat er van een betaling werd, boekt nooit iets', async () => {
  const x = await echteBank(), { bank } = x;
  const binnen = { entiteitId: 'ENT-A', naarIban: x.naar, begunstigde: 'B', centen: 1000, oms: 'Uitgave', sleutel: 'W:u1' };
  const buiten = { ...binnen, naarIban: 'NL91ABNA0417164300', sleutel: 'W:u2' };
  const voor = x.stand(), vraag = bank.entiteitBetaal.uitkomst;
  for (const [wat, b, zeker] of [['binnen RTG', binnen, true], ['naar buiten', buiten, false]]) {
    const r = await vraag(b);
    assert.ok(r.error && !r.ok, wat + ': geen betaling, dus geen uitkomst');
    assert.equal(r.nietGeboekt, zeker, wat + ': alleen binnen RTG is zeker dat er niets is gedaan');
  }
  assert.ok((await vraag({ ...binnen, entiteitId: 'ENT-WEG' })).error, 'een entiteit zonder rekening');
  assert.equal(x.stand(), voor, 'geen boeking, geen opdracht');

  /* Staat het geld in de motor, dan kan die de boeking hebben terwijl RTG haar niet
     terugkreeg. Dan is ook binnen RTG niets zeker. */
  const m = await echteBank(true);
  assert.equal(m.bank.geldModus, 'motor');
  const inMotor = await m.bank.entiteitBetaal.uitkomst({ ...binnen, naarIban: m.naar });
  assert.deepEqual([!!inMotor.error, inMotor.nietGeboekt], [true, false]);

  /* Een poging die nog loopt: de vraag wacht op haar antwoord en boekt niet zelf. */
  const los = x.houd(), poging = bank.entiteitBetaal(binnen);
  await new Promise((r) => setImmediate(r));
  const tijdens = vraag(binnen); los();
  const [eerst, antwoord] = [await poging, await tijdens];
  assert.equal(antwoord.boeking.id, eerst.boeking.id);
  const na = x.stand();
  assert.equal((await vraag(binnen)).boeking.id, eerst.boeking.id, 'en daarna weet de bank het nog');
  const uit = await bank.entiteitBetaal(buiten);
  assert.equal((await vraag(buiten)).opdrachtId, uit.opdrachtId);
  assert.equal(bank.saldoVan(x.van), 50000 - 1000 - 1000 - (uit.tarief || 0));
  assert.notEqual(x.stand(), na, 'de betaling zelf telde wel');

  /* Ook een bevroren rekening geeft antwoord over wat er al gebeurd was. */
  x.db.data.bankRekeningen[x.van].bevroren = true;
  assert.equal((await vraag(binnen)).boeking.id, eerst.boeking.id);
});

test('5. valt de server weg terwijl de bank bezig is, dan betaalt niemand haar daarna nog eens', { timeout: 240000 }, async () => {
  const bank = require('./lib/wachtbank')(), { wachtOpWaarde } = require('./helper');
  let w;
  try {
    w = await wereld(bank.omgeving);
    assert.equal((await w.kies('entiteit', w.eva.context)).status, 200);
    const id = await w.uitgave(120);
    bank.houd();
    const lopend = w.betaal(id).catch((e) => e);
    await wachtOpWaarde(() => bank.opdrachten().length === 1, { ms: 15000, wat: 'de opdracht bij de bank' });
    await w.f.herstart();
    assert.ok((await lopend) instanceof Error, 'het verzoek is met de server verdwenen');
    bank.laatGaan();
    assert.deepEqual([(await rij(w, id)).stand, !!(await rij(w, id)).betaalGestart], ['goedgekeurd', true]);
    assert.equal((await w.noteer(id, 'BANK-7')).status, 409);
    const r = await w.betaal(id);
    assert.equal(r.status, 200, kort(r));
    // de opdracht staat al vast: wat de bank ermee deed vraagt de ronde na, deze druk biedt niets aan
    assert.deepEqual([bank.opdrachten().length, bank.betalingen()], [1, 1], 'er gaat geen tweede opdracht naar de bank');
    assert.equal((await rij(w, id)).stand, 'betaald');
  } finally { bank.laatGaan(); if (w) await w.f.sluit(); bank.weg(); }
});
