/* De archivering van het RAM-venster is een eigen opslaghandeling.
   De ledger bezit de achterkant en de rijbanen; deze module bezit alleen
   het veegplan en de uitsluiting van overlappende rondes. De vensterpoort
   wordt laat gelezen, omdat tx/index haar pas na het laden bedraadt. */
'use strict';
const { COLLECTIES, NAMEN, sleutelVan, behoudInVenster } = require('./collecties');
const { veegplan } = require('./rij');
module.exports = ({ db, actief, bindRonde, venster, txBekend, txLedgerBulk, TX_KAP, TX_KOP }) => {
  let taak = null, stil = null;
  /* De veegronde: (1) backfill wat het grootboek nog niet kent (na een boot met
     een bestaande kv), (2) de hete kop opnieuw (statuswissels), (3) de staart
     voorbij het venster veilig wegschrijven en dan pas uit het RAM halen.
     Gepaced (TX_KAP per ronde) zodat een grote achterstand nooit de event-loop
     blokkeert maar in rustige stappen wegloopt. */
  async function voer() {
    const ronde = bindRonde(), poort = venster(), basis = db.data;
    const controleer = () => {
      ronde.controleer();
      if (!db.writable || db.data !== basis) throw new Error('De veegbron is vervangen of niet meer schrijfbaar.');
    };
    const schrijf = async (naam, items) => {
      controleer();
      const duurzaam = await txLedgerBulk(naam, items, { ...ronde, controleer });
      controleer();
      if (duurzaam !== true) throw new Error('tx-veegronde mist duurzame bulkbevestiging');
    };
    for (const naam of NAMEN) {
      controleer();
      const arr = db.data[naam] || [];
      const onbekend = arr.filter(t => t && sleutelVan(naam, t) != null && !txBekend[naam].has(sleutelVan(naam, t))).slice(0, TX_KAP);
      if (onbekend.length) await schrijf(naam, onbekend);
      if (arr.length) await schrijf(naam, arr.slice(0, TX_KOP));
      const actueel = db.data[naam] || []; // de collectie kan tijdens archivering vervangen zijn
      if (!behoudInVenster(naam) && actueel.length > COLLECTIES[naam].ramMax) {
        const plan = veegplan(naam, actueel, poort.txStaartNa(naam, COLLECTIES[naam].ramMax)
          .slice(-TX_KAP).filter(t => t && sleutelVan(naam, t) != null));
        if (plan.items.length) {
          await schrijf(naam, plan.items); // eerst duurzaam in het grootboek...
          if (typeof poort.bewerkCollectie !== 'function') throw new Error('tx-veegronde mist de collectietransactie');
          const verwijderd = await poort.bewerkCollectie(naam, verzameling => {
            controleer(); return plan.verwijder(verzameling); // ...dan autoritatief uit het venster
          });
          controleer();
          if (verwijderd) console.log('[tx] ' + verwijderd + ' ' + naam + ' voorbij het venster naar het grootboek verhuisd; ' + (db.data[naam] || []).length + ' in het RAM.');
        }
      }
    }
  }
  function txVeegNu() {
    if (taak) return taak;
    if (stil) return Promise.resolve(); // een wissing herschrijft rijen; de volgende ronde veegt weer
    if (!actief() || !db.writable) return Promise.resolve();
    const lopend = voer().catch(e => { console.warn('[tx] veegronde mislukt:', e.message); })
      .finally(() => { if (taak === lopend) taak = null; });
    taak = lopend;
    return taak;
  }
  /* Werk dat rijen leest en teruggeschreven wil hebben zonder dat er een veegronde tussendoor
     komt (../../opzet/vergeetrest.js). Een timerronde slaat dan over. */
  txVeegNu.zonderVeeg = async (werk) => {
    while (taak || stil) await (taak || stil);
    const lopend = Promise.resolve().then(werk);
    stil = lopend.catch(() => {}).finally(() => { stil = null; });
    return lopend;
  };
  // De start wacht alleen op deze eigen ronde, geen algemeen platformslot.
  txVeegNu.wacht = () => taak || Promise.resolve();
  return txVeegNu;
};
