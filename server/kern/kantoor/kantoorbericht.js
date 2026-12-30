/* EEN BERICHT AAN HET KANTOOR DAT BLIJFT STAAN (30 december 2026).

   Het kantoor is geen sleutel in de meldingenbak: niemand leest een bak 'kantoor'
   (../../opzet/meldingen.js). Een live-sein verdwijnt als er niemand kijkt. Dit bericht
   gaat daarom naar de eigen bel van elke mens met de kantoorrol, en naar die van de
   eigenaar. Er staat nooit een naam van een lid in; alleen de codenaam of de zaak. */
'use strict';
const eigenaar = require('../../eigenaar');

module.exports = ({ kantoorHouders, accounts, notify }) => function meldKantoor(note) {
  const sleutels = new Set(kantoorHouders().map(h => h.key));
  try { const u = accounts.findByLogin(eigenaar.eigenaarEmail()); if (u) sleutels.add('user-' + u.id); }
  catch (e) { /* geen eigenaar bekend: dan de anderen */ }
  for (const key of sleutels) {
    try { notify(key, note); } catch (e) { console.error('[kantoorbericht] niet bezorgd'); }
  }
  return sleutels.size;
};
