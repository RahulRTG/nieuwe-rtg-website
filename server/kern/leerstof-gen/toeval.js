/* De zes schoolreeksen delen dezelfde cryptografische trekking. Schudden
   werkt op een kopie: een opgave verandert nooit de woordenbank of opties
   van een volgende leerling. */
'use strict';
const crypto = require('crypto');
const r = n => crypto.randomInt(0, n);
const kies = arr => arr[r(arr.length)];
function schud(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/* Het volgnummer in een sessie (nr) loopt de vormen langs, zodat een sessie of
   toets ze allemaal bevat. Zonder nummer is het een gewone trekking. */
const beurt = (lijst, nr) => (Number.isInteger(nr) ? lijst[nr % lijst.length] : kies(lijst));
module.exports = Object.freeze({ r, kies, schud, beurt });
