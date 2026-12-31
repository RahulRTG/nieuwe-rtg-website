'use strict';
/* Alleen cacheboekhouding: een verdwenen rijobject laat geen zwakke
   verwijzing achter in een gesloten pagina. De paginabytes en nummers
   blijven bij audit-projectie; deze laag leest of wijzigt die nooit.

   Staartkaarten worden bij append gekopieerd. Daarom registreren we pas
   bij sluiten van een pagina, en bij een nieuwe lezing van zo'n pagina.
   Een oud callback mag een inmiddels vervangen verwijzing niet verwijderen.
   Ook de kaart zelf wordt zwak vastgehouden: een rij die elders blijft leven
   mag geen afgedankte snapshot via deze administratie vasthouden. */
const { WeakRef, FinalizationRegistry } = globalThis;
module.exports = () => {
  const kaartRefs = new WeakMap();
  const opruimer = new FinalizationRegistry(({ kaart, nr, ref }) => {
    const doel = kaart.deref();
    if (doel && doel.get(nr) === ref) doel.delete(nr);
  });
  function volg(waarde, kaart, nr, ref) {
    let zwak = kaartRefs.get(kaart);
    if (!zwak) { zwak = new WeakRef(kaart); kaartRefs.set(kaart, zwak); }
    opruimer.register(waarde, { __proto__: null, kaart: zwak, nr, ref });
  }
  function sluit(kaart) {
    for (const [nr, ref] of kaart) {
      const waarde = ref.deref();
      if (waarde) volg(waarde, kaart, nr, ref);
      else kaart.delete(nr);
    }
  }
  return { volg, sluit };
};
