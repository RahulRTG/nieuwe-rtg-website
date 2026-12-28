/* DE BEURT OM EEN AANVRAAG UIT TE VOEREN (./tweedehandtekening.js).

   Van twee die tegelijk tekenen krijgt er een haar. `neem` zet daarvoor een merk op de aanvraag, in een eigen
   stap onder het slot en voordat er iets gebeurt. `klaar` wordt zij pas met het werk zelf: kan dat niet worden
   vastgelegd omdat een ander verzoek net hetzelfde veranderde, dan is er niets gebeurd, staat zij er nog, en
   mag dezelfde collega het opnieuw doen -- precies wat de melding dan vraagt. Een nee of een fout van de
   handeling zelf verbruikt haar wel (punt 2 in de kop daar).

   KLAAR EN NIET MEER BESTAAN IS NIET HETZELFDE. Zou het werk haar gewoon weghalen, dan botst het niet met een
   ander die haar intussen introk of overnam: twee keer weg is hetzelfde weg, en dan lezen er twee dat zij het
   deden. `klaar` draagt daarom de beurt die haar uitvoerde, en die is van niemand anders. Bij de volgende
   aanraking gaat de regel van tafel.

   Het merk van een server die wegviel telt na twee minuten niet meer. Elke handeling achter deze deur draagt
   een voornemen of een kenmerk van zichzelf, dus wat die server al deed gebeurt daarna niet nog eens. */
'use strict';
const crypto = require('node:crypto');
const WEG_MS = 2 * 60 * 1000;

module.exports = ({ db, save, bewerkCollectie, nu }) => {
  const hier = crypto.randomUUID(), lopend = new Set();
  const stap = doe => bewerkCollectie({ kantoorHandtekeningen: 'lijst' }, kast => doe(kast.kantoorHandtekeningen));
  /* Voert iemand haar nu uit: hier zeker, en op een andere server zolang zijn merk vers is. */
  const elders = a => !!a.bezig && a.bezig.hier !== hier && nu() - a.bezig.at < WEG_MS;
  const loopt = a => lopend.has(a.id) || elders(a);

  function haal(lijst, id) {
    const i = lijst.findIndex(x => x.id === id && !x.klaar);
    if (i < 0) return null;
    return loopt(lijst[i]) ? { bezet: true } : { ...lijst.splice(i, 1)[0] };
  }

  /* De aanvraag, { bezet } als een ander haar nu uitvoert, of null als zij er niet meer is. */
  async function neem(id) {
    if (lopend.has(id)) return { bezet: true };
    lopend.add(id);
    let a = null;
    try {
      a = await stap(lijst => {
        const x = lijst.find(y => y.id === id && !y.klaar);
        if (!x) return null;
        if (elders(x)) return { bezet: true };
        x.bezig = { hier, at: nu(), beurt: crypto.randomUUID() };
        return { ...x };
      });
    } finally { if (!a || a.bezet) lopend.delete(id); }
    return a;
  }

  /* Haar beurt: `doe` voert uit, en met het werk van dit verzoek is zij klaar. Valt de handeling om, dan gaat
     zij meteen van tafel, want van dat verzoek blijft verder niets staan. */
  async function voer(id, doe) {
    const a = await neem(id);
    if (!a || a.bezet) return { bezet: !!a };
    try {
      const uit = await doe(a);
      const rij = (db.data.kantoorHandtekeningen || []).find(x => x.id === id);
      // duurde het zo lang dat een andere server haar overnam, dan legt dit verzoek niets meer vast
      if (!rij || (rij.bezig || {}).beurt !== a.bezig.beurt) return { bezet: true };
      rij.klaar = a.bezig.beurt; rij.lijf = {}; delete rij.bezig; save();
      return { a, uit };
    } catch (e) {
      lopend.delete(id);
      try { await stap(lijst => haal(lijst, id)); } catch (e2) { /* de eerste fout gaat voor; het merk vervalt vanzelf */ }
      throw e;
    } finally { lopend.delete(id); }
  }

  return { voer, loopt, trekIn: id => stap(lijst => haal(lijst, id)) };
};
