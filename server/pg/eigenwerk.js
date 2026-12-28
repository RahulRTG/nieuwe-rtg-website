/* PostgreSQL-opslag, deel "eigen werk": wat een verzoek zelf al in een collectie had
   gezet, in de VROEGE commit van diezelfde collectie (het waarom staat in
   ../db/verzoekwijziging.js). Gedeeld door de twee paden die midden in een verzoek
   vastleggen: ./collectietransactie.js en ./economische-boeking.js.

   Het eigen werk komt boven op de stand die de transactie net op slot nam, met
   DEZELFDE samenvoeging als aan het eind van het verzoek (./verzoektransactie.js).
   Veranderde een ander intussen hetzelfde, dan botst het hier al, en rolt de hele
   stap terug. `spoor` draagt het heen (`eigen`) en weer terug (`eigenMee`): alleen wat
   werkelijk is gecommit laat de werkkopie daarna los. En `bewerkt` is wat de bewerker
   in handen had: de gedeelde stand krijgt daar een eigen kopie van. */
'use strict';

module.exports = function eigenWerk(spoor, schrijver) {
  const eigen = (schrijver && spoor && spoor.eigen) || new Map();
  if (spoor) Object.assign(spoor, { eigenMee: false, bewerkt: [] });
  return {
    is: eigen.size > 0,
    /* `leeg` is wat de bewerker krijgt als het verzoek de collectie zelf had weggehaald. */
    bij(k, rij, waarde, leeg) {
      const w = eigen.get(k);
      if (!w) return waarde;
      const samen = schrijver.voegSamen(w, rij, JSON.stringify(waarde));
      return samen.bestaat ? samen.waarde : leeg;
    },
    gecommit() { if (eigen.size) spoor.eigenMee = true; },
    inHanden(sleutel, waarde, json) { if (spoor) spoor.bewerkt.push({ sleutel, waarde, json }); }
  };
};
