/* DE CODES DIE EEN VOORBEELDZAAK DRAAGT, en hoe zij heet. Een zaakcode volgt uit de naam van de zaak, dus
   zonder deze lijst kreeg een echte Clara de code van de voorbeeldzaak Clara. Een nieuwe zaak krijgt daarom
   nooit zo'n code (kern/leverancier/zaak.js, kern/aanmeldingen/bedrijf-plan.js). De basis staat er meteen
   in; wat de start verder zaait komt erbij (kern/initdata/voorbeelden.js).

   `herken` is voor een database van voor het merkteken `geseed`: code, naam, genre en plaats samen. */
'use strict';
const IS = ['name', 'type', 'city'];
const zaken = new Map();
const noteer = lijst => { for (const s of lijst) zaken.set(s.code, IS.map(k => s[k])); };
noteer(require('./leveranciers').suppliers);

module.exports = { is: code => zaken.has(code), noteer,
  herken: s => { const v = zaken.get(s.code); return !!v && IS.every((k, i) => v[i] === s[k]); } };
