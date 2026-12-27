/* De archivering van het RAM-venster is een eigen opslaghandeling.
   De ledger bezit de achterkant en de rijbanen; deze module bezit alleen
   het veegplan en de uitsluiting van overlappende rondes. De vensterpoort
   wordt laat gelezen, omdat tx/index haar pas na het laden bedraadt. */
'use strict';
const { COLLECTIES, NAMEN, sleutelVan } = require('./collecties');
const { veegplan } = require('./rij');
module.exports = ({ db, actief, venster, txBekend, txLedgerBulk, TX_KAP, TX_KOP }) => {
  let txVeegBezig = false;
  /* De veegronde: (1) backfill wat het grootboek nog niet kent (na een boot met
     een bestaande kv), (2) de hete kop opnieuw (statuswissels), (3) de staart
     voorbij het venster veilig wegschrijven en dan pas uit het RAM halen.
     Gepaced (TX_KAP per ronde) zodat een grote achterstand nooit de event-loop
     blokkeert maar in rustige stappen wegloopt. */
  async function txVeegNu() {
    if (!actief() || txVeegBezig || !db.writable) return;
    txVeegBezig = true;
    try {
      for (const naam of NAMEN) {
        const arr = db.data[naam] || [];
        const onbekend = arr.filter(t => t && sleutelVan(naam, t) != null && !txBekend[naam].has(sleutelVan(naam, t))).slice(0, TX_KAP);
        if (onbekend.length) await txLedgerBulk(naam, onbekend);
        if (arr.length) await txLedgerBulk(naam, arr.slice(0, TX_KOP));
        if (arr.length > COLLECTIES[naam].ramMax) {
          const plan = veegplan(naam, arr, venster().txStaartNa(naam, COLLECTIES[naam].ramMax)
            .slice(-TX_KAP).filter(t => t && sleutelVan(naam, t) != null));
          if (plan.items.length) {
            await txLedgerBulk(naam, plan.items); // eerst duurzaam in het grootboek...
            if (typeof venster().bewerkCollectie !== 'function') throw new Error('tx-veegronde mist de collectietransactie');
            const verwijderd = await venster().bewerkCollectie(naam, plan.verwijder);
                                                   // ...dan autoritatief uit het venster
            if (verwijderd) console.log('[tx] ' + verwijderd + ' ' + naam + ' voorbij het venster naar het grootboek verhuisd; ' + (db.data[naam] || []).length + ' in het RAM.');
          }
        }
      }
    } catch (e) { console.warn('[tx] veegronde mislukt:', e.message); }
    finally { txVeegBezig = false; }
  }
  /* Werk dat rijen leest en teruggeschreven wil hebben zonder dat er een veegronde
     tussendoor komt. Een timerronde slaat dan gewoon over. */
  async function txZonderVeeg(werk) {
    while (txVeegBezig) await new Promise(klaar => setTimeout(klaar, 5));
    txVeegBezig = true;
    try { return await werk(); } finally { txVeegBezig = false; }
  }
  return Object.assign(txVeegNu, { zonderVeeg: txZonderVeeg });
};
