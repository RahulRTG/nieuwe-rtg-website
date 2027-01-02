/* Gestopt en openbaar: de lessen die het leerhuis mag lezen. Alleen wat het lab zelf voor de
   buitenwereld schreef (./publicatie.js); geen conclusies en geen mensen. */
'use strict';
module.exports = S => function gestopteLessen() {
  return S().studies.filter(s => s.publicatie && !s.publicatie.ingetrokken && s.besluit && s.besluit.soort === 'gestopt')
    .slice(-100).reverse().map(s => ({ soort: 'onderzoek', id: s.id, naam: s.titel,
      reden: s.publicatie.nietGewerkt || s.publicatie.gevonden, oorzaak: null, graad: 'vermoed', at: s.publicatie.at }));
};
