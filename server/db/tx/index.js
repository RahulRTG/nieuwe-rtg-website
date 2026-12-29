/* Transactie-index (orders/boekingen), in ALLE opslagmodi. De hete leespaden
   zoeken een order/boeking op ref, klant of zaak. Als lineaire scan over de array
   is dat O(N) per verzoek: met honderdduizenden levende tickets blokkeert elke
   aanvraag de event-loop. Deze secundaire indexen maken dat O(1) zonder de arrays
   zelf te veranderen: de waarheid blijft db.data.orders / db.data.boekingen.

   Zelfherstellend: wordt de array vervangen (archief, venster-kap, een Postgres-
   sync die de collectie overschrijft) of muteert iemand hem buiten de helpers om
   (lengte klopt niet meer), dan bouwt de index zichzelf lui opnieuw bij de
   eerstvolgende lezing. De indexsleutels (ref, klant, zaak) veranderen nooit na
   aanmaak; statuswissels muteren het object in-place en zijn dus automatisch
   zichtbaar via de index.

   Het Postgres-grootboek (RAM-venster + gepagineerde historie) staat in ./ledger;
   hier de index zelf. De gemaksnamen waar de app mee leest en schrijft -- welke
   collecties er zijn en wat hun grens is -- staan in ./namen.js: dit bestand
   ging met de vijfde collectie over de 10 kB-grens van de keuring, en dat is de
   naad waarop het rustig kan. Hier staat HOE de index werkt, daar WELKE namen
   dit huis erdoorheen stuurt. */
const state = require('../state');
const ledger = require('./ledger');
const verzoekcontext = require('../verzoekcontext');
// Wat buiten een grens valt, eerst naar het archief: ./staart.
const { bewaarStaart } = require('./staart');
const db = state.db;

// Index levert het RAM-venster en de enige autoritatieve collectiepoort aan de
// veegronde. De poort commit de kap vóór publicatie; een kale save() buiten een
// request zou in PostgreSQL juist het noodherstel en een readiness-dip starten.
function wire(bewerkCollectie) { ledger.wire({ txStaartNa, bewerkCollectie }); }

/* De klantsleutel komt uit ./collecties, en dat is geen omweg maar de reparatie
   van een duplicaat: hier stond `const txKlantVan = t => t.customerKey ||
   t.customerTier;` en in ledger.js stond exact dezelfde regel nog een keer.
   Zolang alleen orders en boekingen meededen viel dat niet op -- die dragen
   allebei customerKey. Een directe betaling draagt `key`, en dan wijst de ene
   kopie een klant aan waar de andere er geen ziet: de RAM-index vindt de
   betaling wel en het grootboek niet, of andersom. */
const { NAMEN, klantVan: txKlantVan, sleutelVan: txSleutelVan, behoudInVenster } = require('./collecties');
const txStaat = Object.fromEntries(NAMEN.map(n => [n, null]));
function txBouw(naam) {
  const arr = db.data[naam] || [];
  const st = { arr, len: arr.length, byRef: new Map(), byKlant: new Map(), byZaak: new Map() };
  for (const t of arr) {
    if (!t) continue;
    const s0 = txSleutelVan(naam, t);
    if (s0 != null && !st.byRef.has(s0)) st.byRef.set(s0, t); // .find-semantiek: de eerste (nieuwste) wint
    const k = txKlantVan(naam, t); if (k != null) { let l = st.byKlant.get(k); if (!l) st.byKlant.set(k, l = []); l.push(t); }
    const z = t.supplierCode; if (z != null) { let l = st.byZaak.get(z); if (!l) st.byZaak.set(z, l = []); l.push(t); }
  }
  txStaat[naam] = st;
  return st;
}
const verouderd = (st, arr) => !st || st.arr !== arr || st.len !== (arr ? arr.length : 0);
function txZorg(naam) {
  const st = txStaat[naam];
  return verouderd(st, db.data[naam]) ? txBouw(naam) : st;
}
// Nieuw ticket vooraan (nieuwste eerst), incrementeel in de index. Met
// achteraan:true blijft de oude push-volgorde van die ene kassaroute intact.
function txVoegToe(naam, t, opties) {
  /* EERST ZORGEN DAT DE COLLECTIE BESTAAT, en dat is geen overbodige regel.

     txBouw begint met `db.data[naam] || []`. Bestaat de collectie nog niet --
     een VERSE database, of een stand waarin nog nooit iets van dit soort is
     gemaakt -- dan is die `[]` een LOSSE array die nergens aan hangt. Het item
     wordt er netjes in gezet, txVoegToe geeft geen fout, en bij de volgende
     lezing ziet txZorg dat `st.arr !== db.data[naam]` en bouwt hij opnieuw op
     de echte (nog steeds afwezige) collectie. Het item is dan weg. Gemeten:
     zonder deze regel is `db.data.payBoekingen` na een toevoeging nog steeds
     `undefined`.

     Elke bestaande aanroeper ontliep dat toevallig -- directpay heeft een eigen
     ensure(), pay heeft grootboek(), en orders en boekingen bestaan al door de
     seed. Toevallig is geen bescherming: de volgende collectie die erbij komt
     heeft dat toeval niet, en de fout maakt geen enkel geluid. Repareer de
     oorzaak, niet het symptoom (LAT.md regel 1). */
  if (!Array.isArray(db.data[naam])) db.data[naam] = [];
  const achteraan = !!(opties && opties.achteraan), arr = db.data[naam];
  /* LUI (alleen payBoekingen, ./namen.js): een al verouderde index bouwen we
     niet op voor een rij. De volgende lezer bouwt hem via txZorg (txBouw
     houdt per sleutel de eerste, nieuwste rij). Gooit die herbouw (een rij
     met een getter die gooit; JSON.parse maakt geen getters), dan nu bij die
     lezer en niet bij de schrijver: de nieuwe rij staat er dan al in. De null
     onderaan moet: anders lijkt een oude index met toevallig de goede lengte
     weer geldig. */
  const lui = !!(opties && opties.lui) && !achteraan && verouderd(txStaat[naam], arr);
  const st = lui ? null : txZorg(naam);
  if (lui) { arr.unshift(t); t = arr[0]; } else {
    if (achteraan) st.arr.push(t); else st.arr.unshift(t);
    st.len++;
    t = achteraan ? st.arr[st.arr.length - 1] : st.arr[0]; // index de trackerproxy, niet het ruwe object
    const sl = txSleutelVan(naam, t);
    if (sl != null && (achteraan ? !st.byRef.has(sl) : true)) st.byRef.set(sl, t);
    const k = txKlantVan(naam, t); if (k != null) { let l = st.byKlant.get(k); if (!l) st.byKlant.set(k, l = []); if (achteraan) l.push(t); else l.unshift(t); }
    const z = t.supplierCode; if (z != null) { let l = st.byZaak.get(z); if (!l) st.byZaak.set(z, l = []); if (achteraan) l.push(t); else l.unshift(t); }
  }
  /* Grootboek-upsert (best-effort), binnen een verzoek PAS NA DE REQUESTCOMMIT:
     de rij raakt een andere tabel en stond anders ook na een mislukte commit --
     de sloophamer telde zo een 503-bestelling mee. Zonder context: direct. */
  if (ledger.actief() && !verzoekcontext.haakNaCommit(() => ledger.zet(naam, t))) ledger.zet(naam, t);
  // Alleen uitzetbare collecties kappen. Een archiefkopie vervangt geen geladen
  // boeking voor de bestaande domeinlezers; hun behoudcontract staat centraal.
  // Met een actief grootboek archiveert de veegronde vóór het verwijderen.
  const cap = opties && opties.cap;
  if (cap && !behoudInVenster(naam) && !ledger.actief() && arr.length > cap) {
    const weg = arr.slice(cap);
    if (bewaarStaart(naam, weg)) { arr.length = cap; if (!lui) txBouw(naam); }
  }
  if (lui) txStaat[naam] = null;
}
// De staart voorbij `max` (voor het RAM-venster van Fase B: eerst veilig naar
// het grootboek, daarna pas verwijderen). Verwijderen gaat op identiteit, zodat
// nieuwe toevoegingen tussendoor niets verschuiven.
function txStaartNa(naam, max) { txZorg(naam); return (db.data[naam] || []).slice(max); }
function txVerwijder(naam, items) {
  if (!items || !items.length) return;
  const weg = new Set(items);
  db.data[naam] = (db.data[naam] || []).filter(t => !weg.has(t));
  txBouw(naam);
}
const txMetRef = (naam, ref) => txZorg(naam).byRef.get(ref);
const txVanKlant = (naam, key) => txZorg(naam).byKlant.get(key) || [];
const txVanZaak = (naam, code) => txZorg(naam).byZaak.get(code) || [];
/* De gemaksnamen per collectie (welke naam, welke grens) staan in ./namen.js.
   Hierboven staat HOE de index werkt; daar staat WELKE collecties dit huis
   erdoorheen stuurt -- de kant die verandert als er een collectie bij komt. */
const namen = require('./namen')({ txMetRef, txVanKlant, txVanZaak, txVoegToe });

module.exports = {
  wire, initLedger: ledger.initLedger, initLedgerSqlite: ledger.initLedgerSqlite,
  afrondLedger: ledger.afrondLedger, vensterTopUp: ledger.vensterTopUp,
  resetLedgerStart: ledger.resetLedgerStart, ledgerStartKlaar: ledger.ledgerStartKlaar,
  ledgerStartGeneratie: ledger.ledgerStartGeneratie, controleerLedgerStart: ledger.controleerLedgerStart,
  ...namen,
  txStaartNa, txVerwijder,
  txLedgerActief: ledger.txLedgerActief, txLedgerVanKlant: ledger.txLedgerVanKlant,
  txLedgerAlles: ledger.txLedgerAlles, txLedgerSchrijf: ledger.txLedgerSchrijf, txZonderVeeg: ledger.txZonderVeeg,
  txLedgerVanZaak: ledger.txLedgerVanZaak, txLedgerTel: ledger.txLedgerTel,
  txLedgerAantal: ledger.txLedgerAantal, txVeegNu: ledger.txVeegNu,
  checkpointGrootboek: ledger.checkpointGrootboek
};
