/* VOORLADER VOOR EEN PROEFSERVER (NODE_OPTIONS=-r <dit bestand>).

   Schrijft bij het afsluiten op of het voorouderslot in DIT proces dicht was, welke
   modules er al geladen waren voordat het dichtging, en wat er gaandeweg veranderde
   aan wat alle objecten delen: erbij gekomen, weggehaald of vervangen. Dat laatste
   telt mee omdat een vervangen functie dezelfde naam houdt. De server zegt daar zelf
   nergens iets over, en dat hoort zo: het is geen stand die iemand omzet.
   Hoort bij test/voorouderslot.test.js. */
'use strict';
const fs = require('node:fs'), Module = require('node:module');
const uit = process.env.RTG_PROEF_SLOT;
if (!uit) throw new Error('voorouder-getuige.js zonder RTG_PROEF_SLOT: waar moet de getuigenis heen?');
/* Elke eigen naam op de voorouder en op Object, en op de functies die daaraan hangen. */
function plaat() {
  const kaart = new Map();
  const neem = (waar, wat, dieper) => {
    for (const [naam, d] of Object.entries(Object.getOwnPropertyDescriptors(wat))) {
      const inhoud = 'value' in d ? d.value : d.get;
      kaart.set(waar + '.' + naam, inhoud);
      if (dieper && typeof inhoud === 'function' && inhoud !== Object) neem(waar + '.' + naam, inhoud, false);
    }
  };
  neem('voorouder', Object.prototype, true); neem('Object', Object, true);
  return kaart;
}
const toen = plaat();
const dicht = () => Object.isSealed(Object.prototype) && Object.isFrozen(Object) && !('__proto__' in {});
const ervoor = [], echt = Module._load;
Module._load = function (naam, ouder, ...rest) {
  const open = !dicht(), wat = echt.call(this, naam, ouder, ...rest);
  if (open && ouder && !Module.isBuiltin(naam)) ervoor.push(naam);   // zonder ouder is het de server zelf
  return wat;
};
process.on('exit', () => {
  const nu = plaat();
  fs.writeFileSync(uit, JSON.stringify({ dicht: dicht(), ervoor,
    erbij: [...nu.keys()].filter(n => !toen.has(n)), weg: [...toen.keys()].filter(n => !nu.has(n)),
    vervangen: [...nu].filter(([n, v]) => toen.has(n) && !Object.is(toen.get(n), v)).map(([n]) => n) }));
});
