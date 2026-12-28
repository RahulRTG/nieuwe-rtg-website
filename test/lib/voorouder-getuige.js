/* VOORLADER VOOR EEN PROEFSERVER (NODE_OPTIONS=-r <dit bestand>).

   Schrijft bij het afsluiten op of het voorouderslot in DIT proces dicht was, welke
   modules er al geladen waren voordat het dichtging, en wat er gaandeweg is
   bijgekomen bij wat alle objecten delen. De server zegt daar zelf nergens iets
   over, en dat hoort zo: het is geen stand die iemand omzet.
   Hoort bij test/voorouderslot.test.js. */
'use strict';
const fs = require('node:fs'), Module = require('node:module');
const uit = process.env.RTG_PROEF_SLOT;
if (!uit) throw new Error('voorouder-getuige.js zonder RTG_PROEF_SLOT: waar moet de getuigenis heen?');
const gedeeld = () => [...Object.getOwnPropertyNames(Object.prototype), ...Object.getOwnPropertyNames(Object)];
const toen = new Set(gedeeld());
const dicht = () => !Object.isExtensible(Object.prototype) && !Object.isExtensible(Object) && !('__proto__' in {});
const ervoor = [], echt = Module._load;
Module._load = function (naam, ouder, ...rest) {
  const open = !dicht(), wat = echt.call(this, naam, ouder, ...rest);
  if (open && ouder && !Module.isBuiltin(naam)) ervoor.push(naam);   // zonder ouder is het de server zelf
  return wat;
};
process.on('exit', () => fs.writeFileSync(uit, JSON.stringify({ dicht: dicht(), ervoor, erbij: gedeeld().filter(n => !toen.has(n)) })));
