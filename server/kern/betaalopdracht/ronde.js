/* De betaalopdrachten, deel "ronde": de klok die afmaakt wat openstaat. Zij is het
   vangnet onder elke crash: alles wat zij nodig heeft staat in de rij en niets in
   het geheugen, dus elke server kan hem draaien. Krijgt de gedeelde ctx van ./index. */
'use strict';
const { eigenStap } = require('./aanbieden');

module.exports = (ctx, { rijLezen, vind }) => {
  const { nu, klacht, STATUS, AF } = ctx;

  /* De ronde: alles wat aan de beurt is opnieuw indienen. Draait niet over
     zichzelf heen, want twee rondes zouden dezelfde opdracht twee keer bij de rail
     aanbieden -- de idempotentiesleutel vangt dat op, maar erop leunen is geen ontwerp.

     Een opgegeven opdracht (MISLUKT) blijft liggen: die is al zes keer
     geprobeerd en het geld is terug. Hem weer oppakken is een besluit van het
     kantoor, geen werk van een tik. Een INGEDIENDE of ONBEKENDE wordt nooit
     opnieuw aangeboden maar nagevraagd: blijven aanbieden is op den duur een
     tweede betaling.

     De klok geeft `stap` mee (../bank/rondes.js): elke stap een eigen vastlegging (./inzending.js). */
  let bezig = false;
  async function ronde({ tot, stap = eigenStap } = {}) {
    if (bezig) return { ok: true, overgeslagen: true, reden: 'er loopt al een ronde' };
    bezig = true;
    const grens = Number.isFinite(tot) ? tot : nu();
    let gedaan = 0, gelukt = 0, opgegeven = 0, nagevraagd = 0;
    // alleen GEBOEKT wordt aangeboden; wat de rail al heeft of kan hebben, wordt nagevraagd (./navraag.js)
    const klaar = x => x.status === STATUS.GEBOEKT && (x.volgendeAt || 0) <= grens && !(x.beurt && x.beurt.tot > grens);
    const haakOpen = x => x.status === STATUS.AFGEWIKKELD && x.afwikkelingNodig && !x.afwikkelingVerwerktAt;
    const elk = async (wie, doe) => {
      for (const id of rijLezen().filter(wie).map(x => x.id))
        await stap(async () => { const o = vind(id); if (o && wie(o)) await doe(o); });
    };
    try {
      for (const id of rijLezen().filter(x => ctx.navragen.aanDeBeurt(x, grens)).map(x => x.id)) {
        if (await ctx.navragen.vraag(id, { stap })) nagevraagd++;
      }
      for (const id of rijLezen().filter(klaar).map(x => x.id)) {
        if (!klaar(vind(id) || { status: STATUS.AFGEWIKKELD })) continue;   // intussen anders beslist
        let r = null;
        try { r = await ctx.inStappen(id, { stap }); }
        catch (e) { klacht('deze opdracht botste; de volgende ronde kijkt opnieuw', { id, fout: String((e && e.message) || e) }); }
        if (!r || !r.gedaan) continue;
        gedaan++;
        const na = (r.beeld && r.beeld.status) || null;
        if (na === STATUS.INGEDIEND || na === STATUS.AFGEWIKKELD) gelukt++;
        if (na === STATUS.MISLUKT || na === STATUS.TERUGGEBOEKT) opgegeven++;
      }
      /* Crash tussen externe bevestiging en de interne claim-/ledgerfinalisatie:
         AFGEWIKKELD blijft waar over de rail, maar is pas klaar als ook de hook
         duurzaam is verwerkt. De ronde herstelt precies die naad. */
      await elk(haakOpen, ctx.verwerkAfwikkeling);
    } finally { bezig = false; }
    return { ok: true, gedaan, gelukt, opgegeven, nagevraagd };
  }

  return { ronde };
};
