/* RTG School: wat betekent een andere uitgave van de kerndoelen voor het werk dat
   er al ligt? Een school kiest tot 2031 zelf wanneer zij overgaat.

   Tussen de reeks van 2006 en die van 2026 is geen enkele eis dezelfde. Een kale
   lijst van verschillen zegt dan alleen "alles". Daarom gaat dit over de lessen,
   opdrachten en toetsen van de klas zelf:
   - `mee`    het leerdoel hoort ook bij een eis in de nieuwe reeks. Kan mee, maar een
              mens leest het na, want de eis is anders geformuleerd;
   - `los`    het leerdoel hoorde bij de oude reeks en bij geen eis in de nieuwe;
   - `open`   eisen van de nieuwe reeks waar voor deze klas nog iets voor ontbreekt.

   Het rust op dezelfde koppeling als de rest: een voorstel tot een vakspecialist
   hem heeft nagekeken. `los` is dus geen opdracht om iets weg te gooien. */
'use strict';
const { DOELEN } = require('./leerstof-bibliotheek');
const { activiteiten } = require('./leerplan');
const { rtgDoelen } = require('./leerstof-officieel');

const COMPLEET = ['aangeboden', 'voor-school', 'ander-jaar'];
const eisenBij = (u, doel) => u.eisen.filter(e => (rtgDoelen(e) || []).includes(doel)).map(e => e.code);

/* `beeldNieuw` is het beeld van de nieuwe reeks uit leerplan-officieel.js. */
function overstapNaar(klassen, dag, oud, nieuw, beeldNieuw) {
  const mee = [], los = [];
  for (const k of klassen) {
    // een les heeft meer stukken; hij staat hier een keer, met al zijn leerdoelen
    const werk = new Map();
    for (const a of activiteiten(k, dag)) {
      if (a.vervallen || !a.zichtbaar) continue;
      const w = werk.get(a.soort + a.id) || { soort: a.soort, titel: a.titel, doelen: new Set() };
      for (const d of a.doelen) if (eisenBij(oud, d).length) w.doelen.add(d);
      werk.set(a.soort + a.id, w);
    }
    for (const w of werk.values()) {
      if (!w.doelen.size) continue;
      const doelen = [...w.doelen], eisen = [...new Set(doelen.flatMap(d => eisenBij(nieuw, d)))];
      (eisen.length ? mee : los).push({ soort: w.soort, titel: w.titel, klas: k.naam || null, eisen,
        zonder: doelen.filter(d => !eisenBij(nieuw, d).length).map(d => DOELEN[d].naam) });
    }
  }
  return { van: oud.id, naar: nieuw.id, mee, los,
    open: beeldNieuw.eisen.filter(e => !COMPLEET.includes(e.stand)).map(e => ({ code: e.code, kort: e.kort, stand: e.stand })) };
}
module.exports = { overstapNaar };
