/* VOORBEELDZAKEN EN ECHTE ZAKEN UIT ELKAAR HOUDEN.

   Elke start zaait de voorbeeldwereld opnieuw, ook een echte server; buiten Magnaat Test gaat zij meteen
   daarna weer weg, met haar personeel (./index.js). Het merkteken `geseed` zegt wat er weg mag. Het werd op
   de CODE gezet, en een code volgt uit de naam: een echte Clara kan CLARA heten. Zo'n zaak was na een
   herstart een voorbeeldzaak, en dus weg.

   Daarom ziet het zaaien de bestaande zaken niet: zij liggen zolang apart en komen er onveranderd weer bij.
   Een voorbeeld dat er al stond houdt zijn teken, en op een database van voor het teken herkent
   seed/voorbeeldcodes.js het. Wat er nog niet stond komt erbij, met het teken. */
'use strict';
const voorbeeldcodes = require('../../seed/voorbeeldcodes');

/* De Mall zette deze drie neer (kern/mall/demozaken.js) voordat zij een teken kregen. */
const UIT_DE_MALL = [['ORFEVRE', 'Maison Orfèvre', 'retail'], ['CUIRHUIS', 'Le Cuir', 'retail'], ['HOEVE', 'Hoeve del Sol', 'boerderij']]
  .map(([code, name, type]) => ({ code, name, type, city: 'Ibiza' }));

/* legApart(zaken) bewaart wat er stond; de functie die hij teruggeeft krijgt wat er gezaaid is en geeft de lijst
   die het wordt. */
module.exports = function legApart(zaken, ensureSupplierDefaults) {
  const bestaand = Array.isArray(zaken) ? zaken : [];

  return function terug(gezaaid) {
    voorbeeldcodes.noteer([...UIT_DE_MALL, ...gezaaid]);
    for (const s of bestaand) {
      ensureSupplierDefaults(s);
      if (voorbeeldcodes.herken(s)) s.geseed = true;
    }
    const er = new Set(bestaand.map(s => s.code));
    for (const s of gezaaid) if (!er.has(s.code)) bestaand.push(Object.assign(s, { geseed: true }));
    return bestaand;
  };
};
