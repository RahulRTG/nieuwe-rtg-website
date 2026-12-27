/* DE VOLGERS VAN EEN ZAAK, ALS EEN VAN HEN WEGGAAT (AVG art. 17).

   Een zaak houdt op haar eigen kaart bij wie haar in De Salon volgt: `salon.volgers`, een
   lijst met de sleutels van leden. Volgen en ontvolgen doet het lid zelf
   (routes/member/salon-etalage.js). Bij elke nieuwe post krijgt elke sleutel in die lijst een
   melding (./zaak.js salonNaarVolgers). Bleef een sleutel na "verwijder mijn gegevens" staan,
   dan legde de volgende post opnieuw een melding klaar voor iemand die er niet meer is, en
   telde de zaak hem mee als volger.

   Geen save(): kern/vergeten.js legt een wissing in een keer vast. */
'use strict';
const doorgang = require('../vergeten/doorgang');

// bij hoeveel zaken hij volger was; waar geen lijst is, komt er geen
function vergeet(db, key) {
  const tak = doorgang(db);
  let geraakt = 0;
  for (const s of (key && tak('suppliers')) || []) {
    const volgers = s && s.salon && s.salon.volgers;
    if (!Array.isArray(volgers) || !volgers.includes(key)) continue;
    s.salon.volgers = volgers.filter((k) => k !== key);
    geraakt++;
  }
  return geraakt;
}

module.exports = { vergeet };
