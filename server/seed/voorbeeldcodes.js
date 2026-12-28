/* DE CODES DIE EEN VOORBEELDZAAK DRAAGT. Een zaakcode volgt uit de naam van de zaak, dus zonder deze lijst
   kreeg een echte Clara de code van de voorbeeldzaak Clara. Een nieuwe zaak krijgt daarom nooit zo'n code
   (kern/leverancier/zaak.js, kern/aanmeldingen/bedrijf-plan.js). De basis staat er meteen in; wat de
   start verder zaait komt erbij (kern/initdata/voorbeelden.js). */
'use strict';
const codes = new Set(require('./leveranciers').suppliers.map(s => s.code));

module.exports = { is: code => codes.has(code), noteer: lijst => { for (const s of lijst) codes.add(s.code); } };
