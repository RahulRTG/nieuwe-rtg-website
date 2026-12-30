/* Settlement (deelmodule): HET FOUNDATION-DEEL VAN EEN BETAALDE FACTUUR.

   DE AFDRACHT MAG DE SETTLEMENT NIET BLOKKEREN -- EN OOK NIET VERDWIJNEN.
   Hier stond een lege catch: mislukte de boeking van het Foundation-deel,
   dan was de factuur betaald en wist niemand dat de bijdrage ontbrak. De
   provider biedt een geslaagde betaling niet opnieuw aan, dus er kwam ook
   geen tweede kans. Nu blijft een mislukte afdracht als open post staan
   (db.data.afdrachtOpen), met een foutregel in het log, en haalt
   haalAfdrachtenIn() hem later in. boekAfdracht is per factuur idempotent:
   een tweede poging na een halve eerste boekt niet dubbel. */
'use strict';
const { klokbeurt } = require('../lib/klokbeurt');

module.exports = ({ db, save, fonds, log }) => {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/settlement-afdracht', bezit: { afdrachtOpen: 'lijst' } });
  async function boek(opdracht) {
    try { await fonds.boekAfdracht(opdracht); }
    catch (e) { zetAfdrachtOpen(opdracht, e); }
  }
  function zetAfdrachtOpen(opdracht, fout) {
    const rijen = eigen.bak('afdrachtOpen');
    let rij = rijen.find(x => x.invoiceId === opdracht.invoiceId && x.wie === opdracht.wie);
    if (!rij) { rij = { ...opdracht, sinds: new Date().toISOString(), pogingen: 0 }; rijen.push(rij); }
    rij.pogingen += 1; rij.laatst = new Date().toISOString();
    rij.fout = String((fout && fout.message) || fout || 'onbekend').slice(0, 200);
    if (log && log.error) log.error('settlement: afdracht aan de RTFoundation NIET geboekt; staat als open post',
      { factuur: opdracht.invoiceId, betaalId: opdracht.betaalId, pogingen: rij.pogingen, fout: rij.fout });
    try { save(); } catch (e) { /* de ledenstaat wordt hierna bewaard; de open post staat in het log */ }
  }
  /* De inhaalronde: elke open afdracht nog eens, een voor een. Wat lukt gaat van
     de lijst; wat weer mislukt blijft staan met een hogere teller. */
  async function haalAfdrachtenIn() {
    const uit = { geprobeerd: 0, geboekt: 0, open: 0 };
    for (const rij of eigen.kijk('afdrachtOpen').slice()) {
      uit.geprobeerd++;
      try {
        await fonds.boekAfdracht({ invoiceId: rij.invoiceId, wie: rij.wie, bijdrage: rij.bijdrage,
          betaalId: rij.betaalId, omschrijving: rij.omschrijving });
        const rijen = eigen.bak('afdrachtOpen'), i = rijen.indexOf(rij);
        if (i >= 0) rijen.splice(i, 1);
        uit.geboekt++;
        if (log && log.info) log.info('settlement: open afdracht alsnog geboekt', { factuur: rij.invoiceId });
      } catch (e) { zetAfdrachtOpen(rij, e); }
    }
    uit.open = eigen.kijk('afdrachtOpen').length;
    if (uit.geboekt) save();
    return uit;
  }
  /* De klok van de inhaalronde. Hij kijkt eerst of er iets ligt; meestal is dat
     niets. Hij start hier en niet in server.js, zodat de open post en wie hem
     inhaalt bij elkaar staan. */
  setInterval(() => klokbeurt('afdracht-inhaal', haalAfdrachtenIn,
    { als: () => eigen.kijk('afdrachtOpen').length > 0 }),
  Number(process.env.AFDRACHT_INHAAL_MS || 15 * 60000)).unref();
  return { boek, haalAfdrachtenIn, afdrachtenOpen: () => eigen.kijk('afdrachtOpen').map(x => ({ ...x })) };
};
