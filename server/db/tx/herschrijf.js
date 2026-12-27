/* RIJEN VAN EEN KLANT HERSCHRIJVEN IN HET GROOTBOEK, voor een wissing (AVG art. 17,
   server/opzet/vergeetrest.js). Anders dan de lezers van ./ledger.js slikt dit geen fout: wie een
   rij wil schoonmaken moet weten dat het niet lukte. Doe het binnen txZonderVeeg() (./vegen.js),
   anders zet een veegronde er een oude stand overheen. */
'use strict';
const BLAD = 200;

module.exports = ({ startstatus, txLedgerBulk, TX_SOORT, lees }) => {
  async function txLedgerAlles(naam, klant) {
    const achter = startstatus.achter(), alles = [];
    if (!achter || !klant) return alles;
    for (let blad = null; !blad || blad.length === BLAD;) {
      blad = await achter.vanSleutel(TX_SOORT[naam], 'klant', klant, BLAD, alles.length);
      alles.push(...blad);
    }
    return lees(alles);
  }
  // zonder grootboek (de json-opslag) valt er niets te herschrijven
  async function txLedgerSchrijf(naam, items) {
    if (startstatus.achter()) await txLedgerBulk(naam, items, startstatus.bind());
  }
  return { txLedgerAlles, txLedgerSchrijf };
};
