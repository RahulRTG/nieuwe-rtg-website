/* Herhaalregels van de inrichting van een zaak; de contracten staan in
   ./mutatiecontracten-inrichting.js. */
'use strict';
const SLEUTELS = {
  'POST /api/supplier/inrichting': { leest: true },
  'POST /api/supplier/inrichting/basis': { nietIdempotent: true, waarom: 'een prijs heen, terug en weer heen zetten moet elke keer doorgaan; dezelfde prijs twee keer geeft dezelfde stand' },
  'POST /api/supplier/inrichting/rij': { nietIdempotent: true, waarom: 'na het weghalen van een regel hoort dezelfde oproep hem opnieuw te maken; staat hij er al, dan volgt een 409' },
  'POST /api/supplier/inrichting/rij/weg': { nietIdempotent: true, waarom: 'weghalen, opnieuw toevoegen en weer weghalen moet elke keer doorgaan; is hij al weg, dan volgt een 404' }
};
module.exports = { SLEUTELS };
