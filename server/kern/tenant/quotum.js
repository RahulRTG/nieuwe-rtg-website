/* Het tenantquotum tellen in de levende staat, in een vergrendelde werkkopie, of op
   PostgreSQL buiten het verzoek om. Contractkeuze en abonnementsrechten blijven bij
   de contracteigenaar.

   OP POSTGRESQL HOORT DE TELLING NIET BIJ HET VERZOEK. Elk verzoek werkt daar op een
   eigen kopie die pas na het antwoord vastligt. Telde het daarin mee, dan was ook elke
   LEZER een schrijver, en de verzoeken tussen twee vloedlijnen hadden geen save(): de
   opslag weigerde ze (500), en onder een contract ging geen scherm van het Werk OS en
   geen reisaanvraag meer open. Dus: tellen in het geheugen, en het getelde in een eigen
   transactie OPTELLEN bij wat er staat. Een verzoek dat zelf wordt teruggedraaid telt
   zo ook mee, en twee servers tellen op in plaats van elkaar te overschrijven. Bij een
   herstart gaan hooguit de laatste vijf seconden verloren. */
'use strict';
const { nu: klokNu } = require('../../lib/klok');
const { losVanVerzoek } = require('../../lib/losvanverzoek');
const { bijNieuweRonde } = require('../../db/terugdraaien');
const UUR = 3600000, SPOEL_MS = 5000;
const nuUur = () => Math.floor(klokNu() / UUR);

module.exports = ({ pot, lees, grenzenVan, haal, save }) => {
  /* ---------- het quotum ---------- */
  function uurteller(t) {
    const c = pot(t), uur = nuUur();
    if (!c.teller || c.teller.uur !== uur) c.teller = { uur, n: 0, geweigerd: 0 };
    return c.teller;
  }

  let eigenCommit = null, gepland = null;
  const erbij = new Map();   // org -> { uur, n, geweigerd }: geteld, nog niet in de opslag
  const hangEigenCommit = (bewerkCollectie) => { eigenCommit = bewerkCollectie; };

  /* Wat er dit uur is verbruikt. Lezen legt niets aan: ook geen contractvak of verse teller. */
  function verbruikt(t) {
    const uur = nuUur(), staat = lees(t).teller, e = erbij.get(t.org);
    return (staat && staat.uur === uur ? staat.n : 0) + (e && e.uur === uur ? e.n : 0);
  }

  function telErbij(org, uur, veld, aantal) {
    let e = erbij.get(org);
    if (!e || e.uur !== uur) erbij.set(org, e = { uur, n: 0, geweigerd: 0 });
    e[veld] += aantal;
    if (gepland) return;
    gepland = losVanVerzoek(setTimeout, () => { gepland = null; spoel(); }, SPOEL_MS);
    if (gepland.unref) gepland.unref();
  }

  async function spoel() {
    const batch = [...erbij];
    erbij.clear();
    if (!batch.length) return;
    try {
      await eigenCommit('tenants', (kaart) => {
        for (const [org, e] of batch) {
          const t = kaart && Object.hasOwn(kaart, org) ? kaart[org] : null;
          if (!t || e.uur !== nuUur()) continue;   // vertrokken, of het uur is om: dan doet het er niet meer toe
          const teller = uurteller(t);
          teller.n += e.n; teller.geweigerd += e.geweigerd;
        }
      });
    } catch (fout) {   // terug in het geheugen; de volgende ronde neemt het mee
      for (const [org, e] of batch) for (const veld of ['n', 'geweigerd']) telErbij(org, e.uur, veld, e[veld]);
    }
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

  const vol = (c, g, n) => ({ ok: false, gebruikt: n, grens: g.apiPerUur,
    reden: 'Deze organisatie zit aan haar uurgrens van ' + g.apiPerUur + ' verzoeken (pakket "' + c.pakket + '"). ' +
      'Over een uur telt hij opnieuw. Uitvoer van uw gegevens wordt nooit geweigerd.' });

  /* Eén verzoek meetellen. Geeft terug of het nog mag. */
  function tel(org) {
    const t = haal(org);
    // Zonder eigen commit hoort de telling bij het verzoek, en dan moet elke wijziging gemeld zijn.
    if (!t || !eigenCommit) return telTenant(t, save, require('../../db/verzoekcontext').huidige()?.open === true);
    const c = lees(t), g = grenzenVan(c), n = verbruikt(t), over = n >= g.apiPerUur;
    const uur = nuUur(), veld = over ? 'geweigerd' : 'n';
    telErbij(t.org, uur, veld, 1);
    // begint de server dit verzoek zelf opnieuw (db/herkans.js), dan telt het toch maar een keer
    bijNieuweRonde(() => { const e = erbij.get(t.org); if (e && e.uur === uur) e[veld]--; });
    return over ? vol(c, g, n) : { ok: true, gebruikt: n + 1, grens: g.apiPerUur };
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
      return vol(c, g, teller.n);
    }
    teller.n++;
    if (perVerzoek || teller.n === 1 || teller.n % VLOEDLIJN === 0) bewaar();
    return { ok: true, gebruikt: teller.n, grens: g.apiPerUur };
  }

  return { verbruikt, tel, telInWerkkopie, hangEigenCommit, spoel, VLOEDLIJN };
};
