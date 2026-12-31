'use strict';
/* IS DEZE MANDREGEL AL BESTELD? Een mand die na het bestellen doet alsof er niets
   is gebeurd, laat iemand twee keer bestellen.

   Er komt geen stand bij in de mand: het antwoord wordt bij elke blik afgeleid
   uit de bestellingen van het lid (kern/mall/bestellingen.js, waar elke regel zegt
   welk aanbod erin zit). Zo klopt het vanzelf als de bestelling later wordt
   geannuleerd of geweigerd: dan is de mandregel weer gewoon open.

   Een bestelling telt alleen als ze NA de keuze in de mand is geplaatst. Wie
   hetzelfde nog eens in de mand legt, heeft een nieuwe keuze gemaakt. */
const PAGINA = '/apps/mijnmall.html#bestellingen';

module.exports = ({ bestellingenVan }) => {
  const tijd = (at) => (typeof at === 'number' ? at : Date.parse(at || '')) || 0;

  /* koopbaarId -> de laatste bestelling. Valt de Mall om, dan weten we het niet:
     de regels blijven dan open staan, zoals voorheen. */
  function perKoopbaar(sleutel, codenaam) {
    const uit = new Map();
    let lijst = [];
    try { lijst = (bestellingenVan && bestellingenVan(sleutel, codenaam) || {}).bestellingen || []; } catch (e) { return uit; }
    for (const b of lijst) {
      if (b.stand === 'afgezegd') continue;
      for (const id of b.koopbaarIds || []) {
        const al = uit.get(id);
        if (!al || tijd(b.at) > tijd(al.at)) uit.set(id, b);
      }
    }
    return uit;
  }

  function splits(regels, sleutel, codenaam) {
    if (!regels.length) return { open: [], besteld: [] };
    const per = perKoopbaar(sleutel, codenaam), open = [], besteld = [];
    for (const r of regels) {
      const b = per.get(r.koopbaarId);
      if (!b || tijd(b.at) < (r.bij || r.at || 0)) { open.push(r); continue; }
      besteld.push({ koopbaarId: r.koopbaarId, aantal: r.aantal, titel: b.titel, aanbieder: b.aanbieder,
        ref: b.id, status: b.status, statusLabel: b.statusLabel, pagina: PAGINA });
    }
    return { open, besteld };
  }

  return { splits };
};
