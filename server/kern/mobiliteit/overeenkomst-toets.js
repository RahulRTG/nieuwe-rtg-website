/* Geldigheid en verkoopbereik van een vervoerdersovereenkomst.
   Vraagt de actuele overeenkomsten op en schrijft geen contract of betaling. */
'use strict';
module.exports = ({ datum, vandaag, schoon, overeenkomstenVan, PRODUCTEN }) => {
  /* Geldt deze overeenkomst nu? Altijd met een reden, want "geen kaartje
     beschikbaar" laat een baliemedewerker raden of het contract verlopen is,
     ingetrokken, of nooit getekend. */
  function overeenkomstGeldig(o, opDatum) {
    const d = datum(opDatum) || vandaag();
    if (!o) return { geldig: false, reden: 'er is geen overeenkomst met deze vervoerder' };
    if (o.ingetrokken) return { geldig: false, reden: 'de overeenkomst is ingetrokken op ' + o.ingetrokken.at.slice(0, 10) };
    if (!o.van || !o.tot) return { geldig: false, reden: 'de overeenkomst heeft geen looptijd' };
    if (d < o.van) return { geldig: false, reden: 'de overeenkomst begint pas op ' + o.van };
    if (d > o.tot) return { geldig: false, reden: 'de overeenkomst is verlopen op ' + o.tot };
    if (!o.getekendDoor) return { geldig: false, reden: 'de overeenkomst is niet ondertekend' };
    return { geldig: true, reden: 'geldig tot ' + o.tot };
  }

  /* De geldige overeenkomst voor een vervoerder op een dag. Meerdere kunnen er
     zijn (een verlengde loopt naast een aflopende); de eerste die geldt wint. */
  function overeenkomstVoor(vervoerder, opDatum) {
    for (const o of overeenkomstenVan(schoon(vervoerder, 20))) {
      const g = overeenkomstGeldig(o, opDatum);
      if (g.geldig) return { overeenkomst: o, geldig: true, reden: g.reden };
    }
    const alle = overeenkomstenVan(schoon(vervoerder, 20));
    if (!alle.length) return { overeenkomst: null, geldig: false, reden: 'er is geen overeenkomst met deze vervoerder' };
    // geen enkele geldt: geef de reden van de meest recente terug, die zegt het meest
    const laatste = alle[alle.length - 1];
    return { overeenkomst: null, geldig: false, reden: overeenkomstGeldig(laatste, opDatum).reden };
  }

  /* Mag er een kaartje van dit product op deze lijn verkocht worden? Dit is de
     enige vraag die de kaartverkoop stelt, en het antwoord draagt zijn reden. */
  function magVerkopen(vervoerder, lijnId, product, opDatum) {
    const v = overeenkomstVoor(vervoerder, opDatum);
    if (!v.geldig) return { mag: false, reden: v.reden };
    const o = v.overeenkomst;
    if (!PRODUCTEN.includes(product)) return { mag: false, reden: 'onbekend product ' + product };
    if (!(o.producten || []).includes(product))
      return { mag: false, reden: 'de overeenkomst dekt geen ' + product + ' (wel: ' + (o.producten || []).join(', ') + ')' };
    if (!(o.lijnen || []).includes(lijnId))
      return { mag: false, reden: 'de overeenkomst dekt lijn ' + lijnId + ' niet' };
    return { mag: true, reden: v.reden, overeenkomst: o };
  }

  return { overeenkomstGeldig, overeenkomstVoor, magVerkopen };
};
