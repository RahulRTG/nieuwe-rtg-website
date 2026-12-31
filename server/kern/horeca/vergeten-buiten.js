/* Account verwijderd: de vrije teksten op een bezorg- of afhaalrekening die
   over dit lid gaan (deel van ./vergeten.js). Wat er met de bestelling en met
   het geld gebeurde blijft staan; waarom, in iemands eigen woorden, niet. */
'use strict';
const rijen = (l) => (Array.isArray(l) ? l.filter((x) => x && typeof x === 'object') : []);

module.exports = function buitenTekstWeg(r, vergeetAankoop) {
  if (!r.bezorg && !r.afhaal) return;
  /* Op rekening van zijn bedrijf: wie het was en waarvoor. Die regel is van kern/aankoop en komt
     van kern/vergeten/positie.js mee; ontbreekt zij, dan stopt de wissing in plaats van iets te laten staan. */
  if (r.zakelijk) {
    if (typeof vergeetAankoop !== 'function') throw new Error('vergeten: de wisregel voor een zakelijke aankoop ontbreekt');
    vergeetAankoop(r.zakelijk);
  }
  // wat de zaak hem schreef toen zij een gerecht afwees; aan tafel staat er niet bij wiens gerecht
  for (const x of rijen(r.afgewezen)) x.reden = null;
  // waarom de bestelling stopte, de klacht met het antwoord, en wat de bezorger aan de deur noteerde
  if (r.stopt) r.stopt.reden = null;
  if (r.geannuleerd) r.geannuleerd.reden = null;
  if (r.incident) Object.assign(r.incident, { tekst: null, antwoord: null });
  for (const x of rijen(r.incidentEerder)) Object.assign(x, { tekst: null, antwoord: null });
  for (const x of rijen(r.nietThuis)) x.notitie = null;
  for (const c of rijen(r.correcties)) if (c.heleBestelling) c.reden = 'Bestelling gestopt';
};
