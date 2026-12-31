/* PRODUCTEN AAN EEN SALON-BERICHT VAN EEN ZAAK (eigenaarsbesluit 30 december 2026).

   Op het bericht staat alleen WELK product het is. Naam, prijs en voorraad komen bij elke
   lezing uit de catalogus van de zaak (kern/mall/zaakproducten.js), zodat een oud bericht nooit
   een oude prijs toont. Bestellen gebeurt op de bestaande plek van dat product: hier is geen
   mandje. Een product dat weg of uitverkocht is, blijft staan en zegt dat. */
'use strict';

const MAX_PRODUCTEN = 6;
const zelfde = (a, b) => a.soort === b.soort && a.id === b.id;

module.exports = ({ productenVan }) => {
  /* De keuze van de zaak: alleen eigen producten, elk een keer. */
  function kiesProducten(zaakcode, gekozen) {
    if (gekozen == null) return { producten: [] };
    if (!Array.isArray(gekozen)) return { error: 'Kies producten uit uw eigen aanbod.', status: 400 };
    if (gekozen.length > MAX_PRODUCTEN) return { error: 'U kunt hooguit ' + MAX_PRODUCTEN + ' producten aan een bericht hangen.', status: 400 };
    const eigen = gekozen.length ? productenVan(zaakcode) : [], uit = [];
    for (const g of gekozen) {
      const p = eigen.find(x => g && zelfde(x, { soort: String(g.soort || ''), id: String(g.id || '') }));
      if (!p) return { error: 'Dit product staat niet in uw eigen aanbod. Kies opnieuw.', status: 400 };
      if (!uit.some(x => zelfde(x, p))) uit.push({ soort: p.soort, id: p.id });
    }
    return { producten: uit };
  }

  /* Wat de kijker ziet, zoals het nu is. */
  function toonProducten(post) {
    if (!post.partnerCode || !Array.isArray(post.producten) || !post.producten.length) return [];
    const nu = productenVan(post.partnerCode);
    return post.producten.map(ref => {
      const p = nu.find(x => zelfde(x, ref));
      if (!p) return { soort: ref.soort, id: ref.id, stand: 'weg', pagina: null };
      return { ...p, stand: p.uitverkocht ? 'uitverkocht' : 'te-koop', pagina: p.uitverkocht ? null : p.pagina };
    });
  }

  const productKeuze = zaakcode => ({ max: MAX_PRODUCTEN, producten: productenVan(zaakcode) });
  return { kiesProducten, toonProducten, productKeuze };
};
