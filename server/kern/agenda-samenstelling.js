/* Eén samenstelling van de persoonlijke agenda en haar kalender/projecties.
   De domeinen blijven eigenaar van boekingen en reserveringen; hun lezers
   worden geïnjecteerd. De reserveringslezer is tijdens startup laat gebonden. */
'use strict';
module.exports = deps => {
  const basis = require('./agenda').maakAgenda(deps), pro = require('./agenda-pro').maakAgendaPro(deps);
  return Object.assign({}, basis, pro, {
    // horen er anderen bij, dan gaat een wijziging langs de weg die hen bijwerkt (./agenda-bewaren.js)
    async wijzig(eigenaar, data) {
      const uit = await pro.wijzigGedeeld(eigenaar, data);
      if (uit && uit.error) return uit;
      return uit && data.gedaan == null ? uit : basis.wijzig(eigenaar, uit ? { id: data.id, gedaan: data.gedaan } : data);
    },
    contextDomein: require('./agenda-context')(deps)
  });
};
