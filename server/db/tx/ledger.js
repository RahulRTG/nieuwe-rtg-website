/* Transactie-grootboek (tx_ledger). Orders en boekingen staan als GEINDEXEERDE
   RIJEN buiten het procesgeheugen (soort+ref als sleutel, klant/zaak/at
   geindexeerd). Het werkgeheugen houdt alleen een VENSTER van de recentste items
   (TX_RAM_*); alles daarbuiten leeft in het grootboek en is via de gepagineerde
   lezers bereikbaar. Zo blijft de kv-blob klein (goedkope flush) en verdwijnt de
   laatste O(alles)-serialisatie.

   Deze module kent de opslag niet: hij bouwt rijen en vraagt bladzijden op bij een
   ACHTERKANT (./pgachter of ./sqliteachter). Daardoor werkt dezelfde veeg- en
   vensterlogica in de Postgres-stand en in de SQLite-stand -- die laatste is de
   standaardopslag, en daar hield een groeiende `orders` tot nu toe de laatste
   O(alles)-serialisatie in stand.

   Verlies-vrij per constructie: de veegronde schrijft de staart EERST (upsert,
   idempotent) naar het grootboek en haalt hem pas daarna uit het RAM. Nieuwe
   items gaan bij aanmaak direct (best-effort) mee; statuswissels van recente
   items neemt de veegronde mee via de hete kop. Zonder achterkant is dit inert.
   Afgesplitst uit tx/index.js; het RAM-venster en de autoritatieve
   collectietransactie komen via wire() binnen. */
const state = require('../state');
const db = state.db;

// welke collecties er zijn en hoe ze eruitzien: ./collecties (een plek)
const { COLLECTIES, NAMEN, TX_SOORT, sleutelVan } = require('./collecties');
/* Hoe een item een grootboekrij wordt (en terug): ./rij. Daar staat ook waarom
   het tijdstip genormaliseerd wordt -- zonder dat komt payBoekingen in
   Postgres-stand nergens, en zonder enige melding. */
const { txDedup, tijdstipVan, rijVan, lees } = require('./rij');

// Het RAM-venster + de opslagpoort komen uit tx/index (injectie voorkomt een
// circulaire require: index gebruikt onze zet(), wij gebruiken hun venster).
// De veegronde mag nooit rechtstreeks db.data muteren en daarna save() roepen:
// in PostgreSQL is dat buiten een request terecht een herstelpad dat readiness
// sluit. De collectietransactie leest, kapt en publiceert dezelfde collectie
// atomair zonder een tussentijdse lokale fantoomstand.
let venster = { txStaartNa: () => [], bewerkCollectie: null };
function wire(v) { venster = Object.assign({}, venster, v); }

const TX_VEEG_MS = Number(process.env.TX_VEEG_MS || 30000);
const TX_KAP = Number(process.env.TX_KAP || 20000);      // max staart-items per veegronde (tegen event-loop-stalls)
const TX_KOP = Number(process.env.TX_KOP || 500);        // hete kop die elke ronde opnieuw meegaat (statuswissels)
const txBekend = Object.fromEntries(NAMEN.map(n => [n, new Set()])); // refs waarvan we weten dat ze in het grootboek staan
/* `zet()` is best-effort en wordt bewust niet door de route afgewacht. Zonder
   ordening kan zo'n oude, losse upsert NA een veegronde landen en een verse
   status terugzetten. Reserveer daarom per soort+sleutel een baan. Verschillende
   transacties blijven parallel; alleen twee versies van dezelfde rij wachten. */
const txBaan = new Map();
const baanSleutel = (naam, item) => naam + '\u0000' + String(sleutelVan(naam, item));
function opBaan(sleutels, werk, controleer) {
  const voor = sleutels.map(k => txBaan.get(k)).filter(Boolean);
  const taak = Promise.all(voor.map(p => p.catch(() => {}))).then(() => { controleer(); return werk(); });
  for (const k of sleutels) txBaan.set(k, taak);
  return taak.finally(() => { for (const k of sleutels) if (txBaan.get(k) === taak) txBaan.delete(k); });
}
function txLedgerActief() { return !!startstatus.achter(); }
// de WAL van het grootboek platslaan voor een backup; zonder achterkant inert
function checkpointGrootboek() { const achter = startstatus.achter(); try { return !!(achter && achter.checkpoint && achter.checkpoint()); } catch (e) { return false; } }

async function txLedgerZet(naam, t) {
  const achter = startstatus.achter();
  if (!achter || !t || sleutelVan(naam, t) == null) return;
  const { controleer } = startstatus.bind();
  const rij = rijVan(naam, t), sleutel = baanSleutel(naam, t);
  try {
    await opBaan([sleutel], () => achter.upsert([rij]), controleer);
    controleer();
    txBekend[naam].add(sleutelVan(naam, t));
  } catch (e) { /* eventueel-consistent: de veegronde (backfill/kop) probeert het opnieuw */ }
}
async function txLedgerBulk(naam, items, ronde) {
  const { bron: achter, controleer } = ronde;
  controleer();
  const schoonItems = txDedup(naam, items);
  if (!schoonItems.length) return true;
  const rijen = schoonItems.map(t => rijVan(naam, t));
  await opBaan(schoonItems.map(t => baanSleutel(naam, t)), () => achter.upsert(rijen), controleer);
  controleer();
  for (const t of schoonItems) txBekend[naam].add(sleutelVan(naam, t));
  return true;
}
// Gepagineerde lezers: geindexeerd op (soort, klant/zaak, at), nooit een scan.
async function txLedgerVanKlant(naam, klant, limit, offset) {
  const achter = startstatus.achter();
  if (!achter) return [];
  try { return lees(await achter.vanSleutel(TX_SOORT[naam], 'klant', klant, Math.min(200, limit || 25), Math.max(0, offset || 0))); }
  catch (e) { return []; }
}
async function txLedgerVanZaak(naam, zaak, limit, offset) {
  const achter = startstatus.achter();
  if (!achter) return [];
  try { return lees(await achter.vanSleutel(TX_SOORT[naam], 'zaak', zaak, Math.min(200, limit || 25), Math.max(0, offset || 0))); }
  catch (e) { return []; }
}
async function txLedgerTel(naam, klant) {
  const achter = startstatus.achter();
  if (!achter) return 0;
  try { return await achter.tel(TX_SOORT[naam], klant != null ? klant : null); }
  catch (e) { return 0; }
}
// Synchrone, gecachete totalen (zelfde patroon als ledenGidsAantal): de
// KPI-lezers blijven synchroon en krijgen een teller die hooguit ~10 s achterloopt.
const txN = Object.fromEntries(NAMEN.map(n => [n, 0]));
let txNAt = 0;
function txLedgerAantal(naam) {
  const achter = startstatus.achter();
  if (achter && Date.now() - txNAt > 10000) {
    txNAt = Date.now();
    (async () => { try { for (const n of NAMEN) txN[n] = await txLedgerTel(n); } catch (e) {} })();
  }
  return txN[naam] || 0;
}
// Archivering deelt de geordende rijschrijver; nooit een tweede upsert-pad.
const txVeegNu = require('./vegen')({
  db, actief: () => startstatus.klaar(), bindRonde: () => startstatus.bind(true),
  venster: () => venster, txBekend, txLedgerBulk, TX_KAP, TX_KOP
});
// Een begonnen fysieke write kan niet worden teruggeroepen. Laat de eigen
// ronde (ook haar collectiecommit) en bestaande rijbanen uitlopen vóór start.
async function wachtOpSchrijvers() {
  await txVeegNu.wacht();
  while (txBaan.size) await Promise.allSettled([...new Set(txBaan.values())]);
}

/* Eén lifecycle bij deze bestaande eigenaar: een schema is nog geen uitgevoerde
   topup. De generatiecontrole omsluit ook de RAM-publicatie van oud herstel. */
const maakTopup = require('./topup');
const startstatus = require('./startstatus')({
  namen: NAMEN, veeg: txVeegNu, veegMs: TX_VEEG_MS, wachtOpSchrijvers,
  beoordeelBron: (achter, controleer) => achter.naam === 'sqlite'
    ? require('./boekingenbron')({ db, achter, controleer }) : null,
  herstel: (achter, controleer, log) => maakTopup({
    db: { get data() { controleer(); return db.data; } }, achter: () => achter,
    COLLECTIES, NAMEN, TX_SOORT, sleutelVan, lees
  })(log)
});
const initLedger = (pool, log) => startstatus.init(() => require('./pgachter')(pool), log);
const initLedgerSqlite = (opslag, log) => startstatus.init(() => require('./sqliteachter')(opslag), log);
function resetLedgerStart() {
  startstatus.reset();
  for (const n of NAMEN) { txBekend[n].clear(); txN[n] = 0; }
  txNAt = 0;
}
function afrondLedger() {
  const achter = startstatus.achter();
  if (achter && achter.afronden) achter.afronden();
}
function vensterTopUp(log) {
  // Een opslagstand zonder ledger behoudt zijn bestaande inerte hulpfunctie.
  // Geen schema of gereedheid ontstaat hierdoor; initfouten blijven afwijzen.
  if (!startstatus.achter() && startstatus.stand().fase === 'niet-gestart') return Promise.resolve({});
  return startstatus.vul(log);
}
module.exports = { checkpointGrootboek,
  /* Welke collecties een rij-voor-rij grootboek achter zich hebben. Dit is de
     ENIGE plek waar dat staat; de opslaglaag leidt er zijn afsluit-volgorde uit
     af (server/pg/sync.js). Zou die er een eigen lijstje van maken, dan lopen
     de twee vroeg of laat uit elkaar -- en dat is precies hoe de uitstelregel
     ooit collecties is gaan dekken die er nooit in stonden. */
  TX_SOORT, COLLECTIES,
  tijdstipVan,   // doorgegeven uit ./rij om hem te kunnen toetsen
  wire, actief: txLedgerActief, zet: txLedgerZet,
  ...require('./herschrijf')({ startstatus, txLedgerBulk, TX_SOORT, lees }), txZonderVeeg: txVeegNu.zonderVeeg,
  txLedgerActief, txLedgerVanKlant, txLedgerVanZaak, txLedgerTel, txLedgerAantal, txVeegNu,
  initLedger, initLedgerSqlite, afrondLedger, vensterTopUp, resetLedgerStart,
  ledgerStartKlaar: startstatus.klaar, ledgerStartGeneratie: startstatus.generatie, controleerLedgerStart: startstatus.controleer
};
