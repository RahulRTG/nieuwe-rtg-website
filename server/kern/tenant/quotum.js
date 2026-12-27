/* Het tenantquotum tellen in de levende staat of een vergrendelde werkkopie.
   Contractkeuze en abonnementsrechten blijven bij de contracteigenaar. */
'use strict';
const { nu: klokNu } = require('../../lib/klok');
const UUR = 3600000;
module.exports = ({ pot, grenzenVan, haal, save }) => {
  /* ---------- het quotum ---------- */
  function uurteller(t) {
    const c = pot(t);
    const uur = Math.floor(klokNu() / UUR);
    if (!c.teller || c.teller.uur !== uur) c.teller = { uur, n: 0, geweigerd: 0 };
    return c.teller;
  }

  /* Hoe vaak de teller naar de SCHIJF gaat. De teller staat altijd in db.data
     en klopt dus binnen het proces tot op het verzoek; save() is de weg naar
     schijf, en die loopt bij SQLite langs een JSON.stringify van ELKE
     collectie. Per verzoek save() aanroepen maakt van elke LEESactie in een
     werkruimte een schrijfactie op het hele bestand.

     Dus: eerste verzoek van een uur, elke VLOEDLIJN verzoeken, en elke
     weigering. De prijs staat erbij: bij een herstart gaan hooguit
     VLOEDLIJN-1 tellingen verloren. Dit is een eerlijkheidsgrens en geen
     betaalmeter -- wie er structureel doorheen loopt haalt de grens ook met
     vierentwintig verzoeken minder. Zie TENANT.md. */
  const VLOEDLIJN = 25;

  /* Eén verzoek meetellen. Geeft terug of het nog mag. */
  function tel(org) {
    const t = haal(org);
    // PostgreSQL requests own an isolated copy: every change must be marked
    // for the response commit. save() only marks it here, without the SQLite
    // whole-file write that VLOEDLIJN deliberately avoids outside requests.
    const verzoek = require('../../db/verzoekcontext').huidige();
    return telTenant(t, save, verzoek?.open === true);
  }

  // Dezelfde contractregel op een tenant uit een vergrendelde werkkopie.
  // Geen cachelezing of write-behind: de bezitter commit teller en actie samen.
  function telInWerkkopie(t) {
    if (t !== null && (!t || typeof t !== 'object' || Array.isArray(t)))
      throw new TypeError('Een complete tenantwerkkopie of expliciet null is vereist.');
    return telTenant(t, () => {});
  }

  function telTenant(t, bewaar, perVerzoek = false) {
    if (!t) return { ok: true, buitenContract: true };
    const c = pot(t);
    const g = grenzenVan(c);
    const teller = uurteller(t);
    if (teller.n >= g.apiPerUur) {
      teller.geweigerd++;
      bewaar();                                 // een weigering is zeldzaam en telt zwaar
      return { ok: false, gebruikt: teller.n, grens: g.apiPerUur,
        reden: 'Deze organisatie zit aan haar uurgrens van ' + g.apiPerUur + ' verzoeken (pakket "' + c.pakket + '"). ' +
          'Over een uur telt hij opnieuw. Uitvoer van uw gegevens wordt nooit geweigerd.' };
    }
    teller.n++;
    if (perVerzoek || teller.n === 1 || teller.n % VLOEDLIJN === 0) bewaar();
    return { ok: true, gebruikt: teller.n, grens: g.apiPerUur };
  }

  return { uurteller, tel, telInWerkkopie, VLOEDLIJN };
};
