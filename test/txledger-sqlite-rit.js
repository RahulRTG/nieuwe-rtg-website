/* Driver voor test/txledger-sqlite.test.js (GEEN .test.js: draait als kindproces).
   Bestuurt de db-laag rechtstreeks op de SQLITE-opslag en print een JSON-resultaat
   op de laatste regel. Een apart proces omdat het grootboek en de sqlite-
   verbindingen in modulescope leven; dit proces sluit hard af. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-txledger-sqlite-'));
process.env.RTG_DATA_DIR = TMP;
process.env.RTG_STORE = 'sqlite';
process.env.DATABASE_URL = '';
process.env.PG_URL = '';
process.env.RTG_ENC_KEY = 'toets-sleutel-voor-de-grootboek-rit';
process.env.TX_RAM_ORDERS = '10';
process.env.TX_RAM_BOEKINGEN = '8';
process.env.TX_RAM_DIRECTBETALINGEN = '5';
process.env.TX_RAM_BETAALVERZOEKEN = '4';
process.env.TX_KOP = '3';
process.env.TX_KAP = '1000';

// De WAL hoort erbij: een verse rij kan daar nog in staan in plaats van in het
// hoofdbestand, en dan zou "staat het leesbaar op schijf" onterecht nee zeggen.
const walTekst = p => fs.existsSync(p + '-wal') ? fs.readFileSync(p + '-wal', 'latin1') : '';
const slaap = ms => new Promise(r => setTimeout(r, ms));
// Wat er gebeurt terwijl de start het grootboek leest: op een vast moment, bij de eerstvolgende bladzijde.
const achterPad = require.resolve('../server/db/tx/sqliteachter'), maakAchter = require(achterPad);
let bijLezen = null;
require.cache[achterPad].exports = opslag => {
  const achter = maakAchter(opslag), recent = achter.recent;
  achter.recent = (...wat) => { const uit = recent.apply(achter, wat), f = bijLezen; bijLezen = null; if (f) f(); return uit; };
  return achter;
};

(async () => {
  const dbmod = require('../server/db');
  const { db, load, save, startSqliteSync, ordersVoegToe, orderMetRef, boekingenVoegToe,
    directBetalingenVoegToe, betaalVerzoekenVoegToe, payBoekingenVoegToe,
    txLedgerTel, txLedgerVanKlant, txLedgerVanZaak, txVeegNu, txLedgerActief } = dbmod;
  const { vensterTopUp } = require('../server/db/tx');
  load();
  await startSqliteSync();    // eerst de volledige herstelstart, daarna testmutaties

  db.data.orders = []; db.data.boekingen = [];
  db.data.directBetalingen = []; db.data.betaalVerzoeken = []; db.data.payBoekingen = [];
  const BASIS = Date.parse('2026-01-01T00:00:00Z');
  const maakOrder = i => ({ ref: 'RTG-O-SQ' + i, supplierCode: 'KIKUNOI', customerKey: 'user-1', customerTier: 'rtg',
    total: 10 + i, paid: true, status: 'geserveerd', at: new Date(BASIS + i * 1000).toISOString() });
  for (let i = 0; i < 30; i++) ordersVoegToe(maakOrder(i));
  for (let i = 0; i < 15; i++) boekingenVoegToe({ ref: 'RTG-B-SQ' + i, kind: 'ticket', supplierCode: 'PONTO',
    customerKey: 'user-2', price: 40, paid: true, status: 'bevestigd', at: new Date(BASIS + i * 1000).toISOString() });
  /* De twee geldcollecties. Ze hebben ANDERE veldnamen dan een order (key in
     plaats van customerKey, bedrag in plaats van total), en juist daar zou een
     grootboek stilletjes nullen en lege klanten opleveren. Daarom worden ze
     hieronder ook echt teruggezocht op klant en op codenaam. */
  for (let i = 0; i < 12; i++) directBetalingenVoegToe({ ref: 'DP-SQ' + i, key: 'user-9', codename: 'ALK',
    supplierCode: 'PONTO', supplierName: 'Ponto', bedrag: 500 + i, betaalwijze: 'kaart',
    at: new Date(BASIS + i * 1000).toISOString() });
  for (let i = 0; i < 6; i++) betaalVerzoekenVoegToe({ ref: 'BV-SQ' + i, supplierCode: 'PONTO',
    supplierName: 'Ponto', naarCodename: 'Alk', bedrag: 700 + i, status: 'open',
    at: new Date(BASIS + i * 1000).toISOString() });
  save();

  // hoe groot is de kv-rij `orders` VOORDAT het venster gekapt is?
  const { DatabaseSync } = require('node:sqlite');
  const kvRij = (naam) => {
    const d = new DatabaseSync(path.join(TMP, 'store.db'));
    try { const r = d.prepare('SELECT val FROM kv WHERE key = ?').get(naam); return r ? r.val : ''; }
    finally { d.close(); }
  };
  const blobBytesVoor = kvRij('orders').length;

  await txVeegNu();   // staart eerst naar het grootboek, dan pas uit het RAM

  const ramOrders = db.data.orders.length;
  const ramBoekingen = db.data.boekingen.length;
  const ledgerOrders = await txLedgerTel('orders');
  const ledgerBoekingen = await txLedgerTel('boekingen');
  const historie = await txLedgerVanKlant('orders', 'user-1', 25, 10);
  const ramBetalingen = db.data.directBetalingen.length;
  const ramVerzoeken = db.data.betaalVerzoeken.length;
  const ledgerBetalingen = await txLedgerTel('directBetalingen');
  const ledgerVerzoeken = await txLedgerTel('betaalVerzoeken');
  // op de EIGEN sleutels teruglezen: een betaling op key, een verzoek op codenaam
  const betalingenVanLid = await txLedgerVanKlant('directBetalingen', 'user-9', 50, 0);
  const verzoekenVanCodenaam = await txLedgerVanKlant('betaalVerzoeken', 'alk', 50, 0);

  // statuswissel op een venster-item: de volgende veegronde neemt hem mee (hete kop)
  const kop = db.data.orders[0];
  kop.status = 'terugbetaald';
  await txVeegNu();
  const naMutatie = (await txLedgerVanZaak('orders', 'KIKUNOI', 5, 0)).find(o => o.ref === kop.ref);

  save();
  const ruweBlob = kvRij('orders');
  const kluis = require('../server/kluis');
  const blobOrders = JSON.parse(kluis.ontsleutel(ruweBlob)).length;
  const grootboekPad = path.join(TMP, 'grootboek.db');
  const ruwGrootboek = fs.existsSync(grootboekPad) ? fs.readFileSync(grootboekPad, 'latin1') : '';


  /* ==== RTG PAY: EEN TIJDSTIP IN MILLISECONDEN, EN EEN VENSTER VOORBIJ EEN
     BLADZIJDE (TAKEN.md 4.39) ====

     Twee dingen in EEN ronde, omdat ze dezelfde rijen nodig hebben.

     (1) Een pay-boeking draagt `at` als GETAL (Date.now()), waar de vier andere
         collecties een ISO-tekst dragen. De Postgres-kolom is een timestamptz,
         en beide wegen naar het grootboek slikken een mislukte insert: zonder
         normalisatie blijft `payLedger` gewoon op nul staan terwijl er nergens
         een fout te zien is.

     (2) Er worden er ZEVENHONDERD gemaakt, met opzet meer dan de bladzijde van
         vijfhonderd waar vensterTopUp het ooit bij liet. Gaat de blob verloren
         (de crash binnen het trage-flush-venster), dan hoort de start het hele
         venster terug te halen en niet de eerste bladzijde ervan. */
  const PAY_N = 700;
  for (let i = 0; i < PAY_N; i++) payBoekingenVoegToe({ id: 'PB-SQ' + i, van: 'lid:a', naar: 'lid:b',
    centen: 100 + i, soort: 'boeking', oms: 'rit', ref: null, at: BASIS + i * 1000 });
  await txVeegNu();
  const payLedger = await txLedgerTel('payBoekingen');

  // de blob is de crash niet doorgekomen; het grootboek heeft alles nog
  db.data.payBoekingen = [];
  await vensterTopUp();
  const payTopUp = db.data.payBoekingen.length;
  const payNieuwsteEerst = !!(db.data.payBoekingen[0] && db.data.payBoekingen[0].id === 'PB-SQ' + (PAY_N - 1));
  /* En een tweede ronde op een venster dat al klopt hoort NIETS te doen: geen
     dubbele regels, geen andere volgorde, en niet eens een nieuwe array. Zo
     blijft een herstart die twee keer bijvult even goed als een die dat een keer
     doet. */
  const voorTweede = db.data.payBoekingen;
  const tweede = await vensterTopUp();
  const payTweedeRondeRaakteNiets = db.data.payBoekingen === voorTweede &&
    db.data.payBoekingen.length === payTopUp;
  /* DE PRIJS VAN DIE TWEEDE RONDE. Hij hoort EEN bladzijde te lezen en dan te
     stoppen, want die bladzijde gaf al niets nieuws. Zonder die stopregel
     pagineert hij door tot het grootboek op is -- hier 700 rijen in plaats van
     500, en bij een volle collectie tot ramMax. Dat is geen gedragsverschil
     maar wel de helft van de reparatie, dus staat het getal er. */
  const payTweedeRondeLas = (tweede.payBoekingen && tweede.payBoekingen.gelezen) || 0;

  /* ==== EEN GAT AAN DE VOORKANT IS ACHTERSTAND, EEN GAT ERACHTER IS OPZET ====

     De kv-blob wordt in zijn geheel weggeschreven, dus een blob die achterloopt
     mist de NIEUWSTE rijen. Ontbreekt er iets ouders, dan is het met opzet weg:
     voorbij het venster gerold, of gearchiveerd. Dat hoort niet terug te komen.
     Tussen de bladzijden door komt er hier ook een nieuwe rij bij, zoals een
     huisklok dat kan doen. */
  const alle700 = db.data.payBoekingen.slice();
  db.data.payBoekingen = alle700.slice(0, 200);
  await vensterTopUp();
  const payGatAchteraanN = db.data.payBoekingen.length;
  db.data.payBoekingen = alle700.slice(600);
  bijLezen = () => payBoekingenVoegToe({ id: 'PB-TUSSENDOOR', van: 'lid:a', naar: 'lid:b', centen: 1, soort: 'boeking',
    oms: 'rit', ref: null, at: BASIS + PAY_N * 1000 });
  await vensterTopUp();
  const payGatVooraan = db.data.payBoekingen.map(b => b.id);
  const payGatVooraanGoed = payGatVooraan.length === PAY_N + 1 && new Set(payGatVooraan).size === PAY_N + 1 &&
    payGatVooraan[0] === 'PB-TUSSENDOOR' && db.data.payBoekingen.every((b, i, a) => i === 0 || a[i - 1].at >= b.at);

  const vensterNogVindbaar = !!orderMetRef(kop.ref);
  const opRefUitVenster = !!orderMetRef(db.data.orders[1] && db.data.orders[1].ref);
  const historieIsOud = historie.every(o => !db.data.orders.some(r => r.ref === o.ref));

  /* ==== WAT GEARCHIVEERD IS, KOMT NIET TERUG ====

     Het archief (server/archief.js) haalt een afgeronde, oude bestelling uit de
     lijst en telt hem op; zijn rij in het grootboek blijft staan. Kwam hij bij de
     volgende start terug in de lijst, dan ging hij nog een keer het archief in en
     telde de omzet dubbel. Een vol venster mist zijn nieuwste rij net zo goed. */
  const DAG = 86400000, nieuweOrder = (ref, dagen, status) => ({ ref, supplierCode: 'KIKUNOI', customerKey: 'user-7',
    customerTier: 'rtg', total: 19, paid: true, status, at: new Date(Date.now() - dagen * DAG).toISOString() });
  const { archiveerNu, stat } = require('../server/archief')({ db, save, DATA_DIR: TMP });
  db.data.orders = [];
  for (const [ref, dagen, status] of [['OPEN-OUD', 120, 'nieuw'], ['KLAAR-OUD', 100, 'opgehaald'], ['KLAAR-NU', 2, 'opgehaald']])
    ordersVoegToe(nieuweOrder(ref, dagen, status));
  await txVeegNu();
  archiveerNu();
  const archiefRondes = [];
  for (let i = 0; i < 2; i++) {
    await vensterTopUp();                                  // zoals bij elke start
    archiveerNu();
    archiefRondes.push([db.data.orders.map(o => o.ref).join(), stat().aantal, stat().omzetBetaald].join(' '));
  }
  db.data.orders = db.data.orders.filter(o => o.ref === 'OPEN-OUD');
  await vensterTopUp();
  const archiefNaGat = db.data.orders.map(o => o.ref).join();
  db.data.orders = [];
  await vensterTopUp();
  const archiefNaLeeg = db.data.orders.map(o => o.ref).join();
  for (let i = 0; i < 10; i++) ordersVoegToe(nieuweOrder('VOL' + i, 1 - i / 100, 'nieuw'));
  await txVeegNu();
  db.data.orders = db.data.orders.filter(o => o.ref !== 'VOL9').concat(nieuweOrder('KLAAR-NU', 2, 'opgehaald'));
  await vensterTopUp();
  const volVenster = [db.data.orders[0].ref, db.data.orders.length].join(' ');

  /* ==== EEN BOEKING DIE NIET DOORGAAT, LAAT GEEN RIJ ACHTER ==== */
  const { maakSleutel } = require('../server/db/economische-identiteit');
  const boek = id => dbmod.economischeBoekingEenmaal({ sleutel: maakSleutel('pay-oplaad', [id]), afdruk: 'a'.repeat(64),
    identiteit: { domein: 'pay', van: 'extern:kaart', naar: 'lid:z', centen: 25, soort: 'zaak', ref: id },
    collecties: ['paySaldi', 'payBoekingen'] }, () => {
    const rij = { id, van: 'extern:kaart', naar: 'lid:z', centen: 25, soort: 'zaak', ref: id, at: Date.now() };
    const s = db.data.paySaldi; s['lid:z'] = (s['lid:z'] || 0) + 25; s['extern:kaart'] = (s['extern:kaart'] || 0) - 25;
    payBoekingenVoegToe(rij); save();
    return { ok: true, boeking: rij };
  });
  const sqlOpslag = regel => { const d = new DatabaseSync(path.join(TMP, 'store.db')); try { d.exec(regel); } finally { d.close(); } };
  const rijen = async () => (await slaap(50), txLedgerTel('payBoekingen'));
  db.data.paySaldi = db.data.paySaldi || {}; save();
  const eerste = await boek('BOEK1'), naEerste = await rijen();
  sqlOpslag("CREATE TRIGGER proef BEFORE INSERT ON economische_boekingen BEGIN SELECT RAISE(ABORT, 'proef'); END");
  const mislukt = await boek('BOEK2').then(() => 'ging door', e => /proef/.test(e.message) ? 'mislukt' : e.message);
  const naMislukt = await rijen();
  sqlOpslag('DROP TRIGGER proef');
  await vensterTopUp();                                    // en ook een start zet er geen neer
  const opnieuw = await boek('BOEK2'), naOpnieuw = await rijen();
  const boeking = [eerste.ok, naMislukt - naEerste, mislukt, opnieuw.ok, naOpnieuw - naMislukt, db.data.paySaldi['lid:z']].join(' ');

  console.log(JSON.stringify({
    actief: txLedgerActief(),
    ramOrders, ramBoekingen, ledgerOrders, ledgerBoekingen,
    historieN: historie.length,
    historieIsOud,
    mutatieStatus: naMutatie && naMutatie.status,
    ramBetalingen, ramVerzoeken, ledgerBetalingen, ledgerVerzoeken,
    betalingenVanLid: betalingenVanLid.length,
    verzoekenVanCodenaam: verzoekenVanCodenaam.length,
    // klopt het BEDRAG in de rij, of staat er een 0 omdat de veldnaam niet paste?
    betalingBedragOk: betalingenVanLid.every(b => b.bedrag >= 500),
    vensterNogVindbaar, opRefUitVenster,
    blobOrders, blobBytesVoor, blobBytesNa: ruweBlob.length,
    grootboekBestand: fs.existsSync(grootboekPad),
    // Versleuteling-at-rest: de INHOUD (data-kolom) hoort onleesbaar te zijn. De
    // sleutelkolommen (ref, klant, zaak) staan bewust wel leesbaar op schijf --
    // je kunt niet indexeren op wat je niet kunt lezen, en precies zo doet de
    // Postgres-kant het ook. Privacy zit erin doordat `klant` een codenaam-sleutel
    // is; echte namen staan in de gescheiden kluis, niet hier.
    // `customerTier` bestaat alleen BINNEN de data-kolom, dus dit meet echt de
    // inhoud. `status` en `ref` zijn eigen kolommen en dus geen goede maatstaf.
    inhoudLeesbaar: /customerTier/.test(ruwGrootboek + walTekst(grootboekPad)),
    sleutelLeesbaar: /RTG-O-SQ/.test(ruwGrootboek + walTekst(grootboekPad)),
    payLedger, payTopUp, payNieuwsteEerst, payTweedeRondeRaakteNiets, payTweedeRondeLas,
    payGatAchteraanN, payGatVooraanGoed, archiefRondes, archiefNaGat, archiefNaLeeg, volVenster, boeking
  }));
  await dbmod.flushBijAfsluiten();
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
