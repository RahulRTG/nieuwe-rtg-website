/* School (deelmodule): de regels van een eigen toetsvraag. Zuiver, geen opslag;
   de routes staan in ./vragenbank.js.

   1. EEN KEUZE WORDT LETTERLIJK VERGELEKEN. Bij "amsterdam" of "Amsterdam" is
      de hoofdletter de vraag. Bij een kort antwoord telt hij juist niet mee.
   2. EEN TOETS DRAAGT ZIJN EIGEN KOPIE. Wie een vraag later verbetert of
      weggooit, verandert geen toets waar een klas al mee bezig is.
   3. IEDER ANDERE VRAGEN, ALS DE BANK GROOT GENOEG IS. Er wordt per leerling
      geloot uit de vragen bij een leerdoel. */
'use strict';
const { randomInt } = require('node:crypto');
const { gebruikDicht } = require('../kern/lesroute');

const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();

/* `v` is een vraag zoals hij in een toets staat: { v, a, opties, ook, eigen }. */
function isGoed(v, antwoord) {
  if (v.eigen && v.opties) return String(antwoord == null ? '' : antwoord) === v.a;
  const g = norm(antwoord);
  return g === norm(v.a) || (v.ook || []).some(x => norm(x) === g);
}

const MAX_VOORRAAD = 40; // per leerdoel; genoeg om te loten, en een toets blijft klein
function schud(rij, n) {
  const over = rij.slice(), uit = [];
  while (uit.length < n && over.length) uit.push(over.splice(randomInt(over.length), 1)[0]);
  return uit;
}

const bruikbaar = (bank, doel, dag) => (bank || []).filter(q => q.doel === doel && !gebruikDicht(q, dag));

/* De voorraad voor een toets: per leerdoel een kopie. Geeft { voorraad } of
   { tekort } met wat er mist. `nodig` zegt per leerdoel hoeveel vragen er in
   de toets komen. */
function voorraadVoor(bank, doelen, nodig, dag) {
  const voorraad = {}, tekort = [];
  for (const doel of doelen) {
    const rij = bruikbaar(bank, doel, dag);
    if (rij.length < nodig(doel)) tekort.push({ doel, zijn: rij.length, nodig: nodig(doel) });
    voorraad[doel] = schud(rij, MAX_VOORRAAD).map(q => ({ id: q.id, v: q.v, a: q.a, opties: q.opties, ook: q.ook, gebruik: q.gebruik }));
  }
  return tekort.length ? { tekort } : { voorraad };
}

/* Loot `n` verschillende vragen. De kopie in de toets blijft zoals hij is,
   behalve het RECHT: dat kijken we na in de bank van nu. Is het verlopen of
   ingetrokken, dan valt de vraag af; zijn er dan te weinig, dan is het null. */
function loot(voorraad, bank, doel, n, dag) {
  const nu = new Map((bank || []).map(q => [q.id, q.gebruik]));
  const rij = ((voorraad || {})[doel] || []).filter(q => !gebruikDicht({ gebruik: nu.has(q.id) ? nu.get(q.id) : q.gebruik }, dag));
  if (rij.length < n) return null;
  return schud(rij, n).map(q => ({ doel, v: q.v, a: q.a, opties: q.opties || null, ook: q.ook || [], eigen: q.id }));
}

module.exports = { isGoed, bruikbaar, voorraadVoor, loot };
