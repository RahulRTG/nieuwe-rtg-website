/* BANKINGOS -- wat is hier "hetzelfde verzoek"? De bank stuurt een eigen herhaalsleutel mee.
   Het kantoor niet: een gelijk voorstel levert het bestaande op, en een tweede afrekening
   vindt een verschil van nul (kern/bankingos/afrekening.js). */
'use strict';
const SLEUTELS = {
  'POST /api/bedrijf/bankingos/beeld': { leest: true },
  'POST /api/bedrijf/bankingos/uitvoer': { leest: true },
  'POST /api/bedrijf/bankingos/doe': { velden: ['idem'] },
  'POST /api/office/bankingos': { leest: true },
  'POST /api/office/bankingos/voorstel': { zelfdeVerzoek: true },
  'POST /api/office/bankingos/afrekenen': { zelfdeVerzoek: true }
};
module.exports = { SLEUTELS };
