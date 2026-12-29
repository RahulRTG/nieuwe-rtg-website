/* PostgreSQL-opslag, deel "eigen werk": wat een verzoek zelf al in een collectie had
   gezet, in de VROEGE commit van diezelfde collectie (het waarom staat in
   ../db/verzoekwijziging.js). Gedeeld door de twee paden die midden in een verzoek
   vastleggen: ./collectietransactie.js en ./economische-boeking.js.

   Het eigen werk komt boven op de stand die de transactie net op slot nam, met
   DEZELFDE samenvoeging als aan het eind van het verzoek (./verzoektransactie.js).
   Veranderde een ander intussen hetzelfde, dan botst het hier al, en rolt de hele
   stap terug. `spoor` draagt het heen (`eigen`) en weer terug (`eigenMee`): alleen wat
   werkelijk is gecommit laat de werkkopie daarna los. En `bewerkt` is wat de bewerker
   in handen had: de gedeelde stand krijgt daar een eigen kopie van.

   DE BEWERKER VAN EEN BOEKING KIJKT OOK ELDERS. Of geld weg mag, hangt af van wat er
   vastgezet of geoormerkt staat, en dat zijn andere collecties dan de saldi. Wat het
   verzoek DAAR al had klaarstaan, zag hij niet: een borg die net werd geind telde nog
   mee als vastgezet, en innen was "onvoldoende saldo". `rondom` laat het hem zien
   zolang hij kijkt. Vastleggen doet het eind van het verzoek. */
'use strict';

module.exports = function eigenWerk(spoor, schrijver) {
  const eigen = (schrijver && spoor && spoor.eigen) || new Map();
  if (spoor) Object.assign(spoor, { eigenMee: false, bewerkt: [] });
  // een lege bak die een lezer klaarlegde is geen werk
  const iets = w => w.basisBestaat || !['[]', '{}'].includes(w.waardeJson);
  return {
    /* `meer`: er gaat werk mee waar de sleutel van deze stap niets over zegt (../db/vroegestap.js) */
    is: eigen.size > 0, meer: [...eigen.values()].some(iets), heeft: k => eigen.has(k),
    /* `leeg` is wat de bewerker krijgt als het verzoek de collectie zelf had weggehaald. */
    bij(k, rij, waarde, leeg) {
      const w = eigen.get(k);
      if (!w) return waarde;
      const samen = schrijver.voegSamen(w, rij, JSON.stringify(waarde));
      return samen.bestaat ? samen.waarde : leeg;
    },
    rondom(dataNu, werk) {
      const terug = [];
      try {
        for (const w of schrijver && spoor && spoor.elders ? spoor.elders() : []) {
          const k = w.sleutel, had = Object.hasOwn(dataNu, k), was = dataNu[k];
          const samen = schrijver.voegSamen(w, had ? { weg: false } : null, had ? JSON.stringify(was) : null);
          terug.push([k, had, was]);
          if (samen.bestaat) dataNu[k] = samen.waarde; else delete dataNu[k];
        }
        return werk();
      } finally {
        for (const [k, had, was] of terug.reverse()) if (had) dataNu[k] = was; else delete dataNu[k];
      }
    },
    gecommit() { if (eigen.size) spoor.eigenMee = true; },
    inHanden(sleutel, waarde, json) { if (spoor) spoor.bewerkt.push({ sleutel, waarde, json }); }
  };
};
