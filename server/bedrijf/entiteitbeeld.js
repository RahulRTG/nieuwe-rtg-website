/* RTG Werk OS (deellaag): WAT EEN MENS OVER DE KOPPELING AAN EEN ENTITEIT LEEST.

   Koppelen en losmaken beslist ./tekengrens.js, en wat de koppeling waard is
   ./entiteitkoppeling.js. Hier staan alleen de woorden erbij, voor het scherm
   Uitgaven (public/apps/werk/uitgaven.js). Dit bestand schrijft niets. */
'use strict';

module.exports = (sctx) => {
  const { kern } = sctx;

  /* Aan welke entiteit deze werkruimte hangt, en uit welke wie er kijkt kan kiezen: alleen die op
     ZIJN naam. Van een entiteit van een ander zegt dit dat hij er hangt, en niet hoe hij heet. */
  function entiteitKeuze(g) {
    const key = g.directie ? null : g.l.rtgKey, keuzes = key ? kern.concernWerk.entiteitKeuzes(key) : [];
    const eigen = keuzes.find(x => x.id === g.w.entiteitId) || null;
    return { gekoppeld: !!g.w.entiteitId, huidig: eigen ? eigen.id : null, naam: eigen ? eigen.naam : null, keuzes,
      uitleg: eigen ? 'Deze werkruimte hangt aan uw entiteit ' + eigen.naam + '.'
        : g.w.entiteitId ? sctx.wieMaaktLos(g.w) || 'Deze werkruimte hangt aan een entiteit van een ander. Alleen de eigenaar daarvan kan haar omhangen of losmaken.'
        : !key ? 'Niet gekoppeld. Koppelen doet een lid dat aan zijn eigen RTG-account hangt.'
        : keuzes.length ? 'Niet gekoppeld. Kies hieronder uw entiteit.'
        : 'Niet gekoppeld, en u heeft nog geen entiteit. Die maakt u in Concern.' };
  }

  /* Het antwoord als de werkruimte al aan de gekozen entiteit hangt. De keuzelijst begint bij
     haar, dus wie op de knop drukt zonder te kiezen, leest dit ook. Tot 27 december 2026 kreeg
     hij de zin van een nieuwe koppeling ("de zaak leest hierdoor niet mee"), en die las als "het
     meelezen staat uit" terwijl het aan bleef. Daarom staat de stand van nu erbij. */
  function alGekoppeld(g) {
    const lees = sctx.zaakLeest(g.w);
    return { ok: true, entiteitId: g.w.entiteitId, ongewijzigd: true,
      let: 'Er is niets gewijzigd. ' + entiteitKeuze(g).uitleg + ' Meelezen door uw zaak ' +
        (lees.stand === 'vervallen' ? 'is vervallen' : 'staat ' + lees.stand) + '. ' + lees.uitleg };
  }

  return { entiteitKeuze, alGekoppeld };
};
