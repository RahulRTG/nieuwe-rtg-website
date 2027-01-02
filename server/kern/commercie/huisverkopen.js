/* EEN HOTELKAMER EN EEN BESTELLING BIJ RTG ETEN ALS VERKOOP VIA RTG (PRIJZEN.md par. 9.3.8).

   Alleen lezen, in de vorm die ./commissierekening.js al kent; de uitkomst komt op het verblijf
   of de rekening zelf te staan. Wat meetelt:

   - een kamer die een lid via RTG boekte: na het uitchecken. De gast kan dan niets meer open
     hebben staan (../verblijf/receptie.js). Minibar en restaurant zijn de eigen kassa;
   - een bestelling bij RTG Eten om te bezorgen of af te halen: na de overdracht en de betaling,
     zonder fooi en zonder bezorgkosten;
   - op rekening van een bedrijf: pas als de factuur is betaald.

   GEEN TERUGWERKENDE KRACHT. `koperPas` staat op de boeking sinds deze regel geldt. Ontbreekt
   het veld, dan is de boeking van ervoor en telt zij niet mee.

   WORDT HET BEDRAG LAGER (correctie, creditnota), dan rekent de commissie met wat overblijft.
   Is er al ingehouden, dan is het verschil een teruggave naar verhouding. */
'use strict';
const { totalen } = require('../eten/orderbeeld-basis');
const { saldo } = require('../facturatie/afwikkeling');

const OVERGEDRAGEN = ['geleverd', 'opgehaald'];

module.exports = ({ verblijven, rekeningen, factuurVan }) => {
  const voldaan = z => { const f = z.factuur && factuurVan(z.factuur.id); return !!f && saldo(f).openMinor === 0; };
  const gecrediteerd = z => ((z && z.creditnotas) || []).reduce((n, c) => n + c.centen, 0);

  /* `over`: wat de koper na correcties betaalt. Zolang er al een commissie is vastgesteld,
     blijft het bedrag van toen de maat en is het verschil de teruggave. */
  function verkoop(rij, over, velden) {
    const c = rij.verkoopcommissie, toen = c && c.status !== 'uit-te-zoeken' ? c.verkoopCenten : over;
    const terug = Math.max(0, toen - over), deels = over > 0 && c && c.status !== 'verrekend';
    const v = { ...velden, customerTier: rij.koperPas || null, price: toen / 100, total: toen / 100,
      refunded: terug > 0 && !deels, ...(terug > 0 ? { terugbetaling: { bedrag: terug / 100 } } : {}) };
    if (rij.zakelijk) v.zakelijk = rij.zakelijk;
    Object.defineProperty(v, 'paid', { enumerable: true, get: () => (rij.zakelijk ? voldaan(rij.zakelijk) : velden.betaald) });
    for (const veld of ['verkoopcommissie', 'koperBesluit'])
      Object.defineProperty(v, veld, { enumerable: true, get: () => rij[veld], set: x => { rij[veld] = x; } });
    return v;
  }
  // geheel gecorrigeerd voordat er iets was vastgesteld: er is niets verkocht
  const telt = (rij, over) => rij.koperPas !== undefined && (over > 0 || !!rij.verkoopcommissie);

  function kamers(code) {
    return verblijven().filter(b => b.supplierCode === code && b.status === 'uitgecheckt').flatMap(b => {
      const over = Math.round(b.totaal * 100) - gecrediteerd(b.zakelijk);
      return telt(b, over) ? [{ soort: 'verblijf', v: verkoop(b, over, { ref: b.ref, supplierCode: code, titel: b.roomName,
        at: b.at, paidAt: b.uitgechecktAt, status: b.status, betaald: true }) }] : [];
    });
  }

  /* De gerechten met hun deel van de korting, op de cent. */
  function gerechten(rek) {
    const t = totalen(rek), uit = [];
    let korting = t.korting, bruto = t.bruto;
    for (const r of rek.regels || []) {
      const som = r.gecorrigeerd ? 0 : r.centen * r.aantal;
      if (!som) continue;
      const af = Math.round(korting * som / bruto);
      korting -= af; bruto -= som;
      if (!r.bezorgkosten && som > af) uit.push({ name: r.naam, station: r.station, ...(r.btwCat ? { btwCat: r.btwCat } : {}), qty: 1, price: (som - af) / 100, centen: som - af });
    }
    return uit;
  }
  function bestellingen(code) {
    return rekeningen(code).filter(r => OVERGEDRAGEN.includes((r.fulfillment || {}).status)).flatMap(r => {
      const items = gerechten(r), over = items.reduce((n, i) => n + i.centen, 0);
      return telt(r, over) ? [{ soort: 'bestelling', v: verkoop(r, over, { ref: 'ETEN-' + r.id, supplierCode: code, items,
        at: r.geopendAt || r.at, paidAt: r.geslotenAt, betaald: r.status === 'betaald',
        status: r.fulfillment.status === 'geleverd' ? 'bezorgd' : 'opgehaald' }) }] : [];
    });
  }

  return { huisverkopenVia: code => [...kamers(code), ...bestellingen(code)] };
};
