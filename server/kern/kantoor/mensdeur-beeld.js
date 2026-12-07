'use strict';

/* DE UITSLAG. Bewust drie bakken en geen percentage: een route die alleen
   anoniem wordt gebruikt is werk, een route die alleen op naam wordt gebruikt
   kan vandaag al dicht, en een route die beide ziet vraagt een gesprek. Een
   samengesteld cijfer eroverheen zou die drie verschillen wegpoetsen, en dat
   is precies wat BEWIJSMACHINE.md verbiedt.

   De nog niet gespoelde buffer wordt hier over de opgeslagen stand
   GEPROJECTEERD en niet weggeschreven: een leesverzoek is nooit een verborgen
   schrijfactie. */
function mensdeurBeeld(beeld) {
  const rijen = Object.values(beeld).map(r => ({
    pad: r.pad, metMens: r.metMens, zonderMens: r.zonderMens,
    ...(r.overgelopen === undefined ? {} : { overgelopen: r.overgelopen })
  }));
  const alleenAnoniem = rijen.filter(r => r.zonderMens > 0 && r.metMens === 0);
  const alleenOpNaam = rijen.filter(r => r.metMens > 0 && r.zonderMens === 0);
  const beide = rijen.filter(r => r.metMens > 0 && r.zonderMens > 0);
  const verzoeken = rijen.reduce((s, r) => s + r.metMens + r.zonderMens, 0);
  return {
    uitleg: 'Runtime schaduwmeting van de kantoordeur: per route hoe vaak er een ' +
      'bewezen mens achter zat. Telt alleen; houdt niets tegen.',
    grens: 'Een teller en geen journaal: geen wie, geen wanneer, geen volgorde. ' +
      'Een route die hier NIET staat is niet aangeroepen sinds de meting loopt -- ' +
      'dat is iets anders dan "wordt nooit anoniem gebruikt".',
    verzoeken,
    padenGezien: rijen.length,
    alleenAnoniem: alleenAnoniem.length,
    alleenOpNaam: alleenOpNaam.length,
    beide: beide.length,
    /* De werklijst, en die is met opzet gesorteerd op hoeveel het gebruikt
       wordt: wie de deur dichtzet, doet dat het eerst waar het pijn doet. */
    werklijst: alleenAnoniem.sort((a, b) => b.zonderMens - a.zonderMens).slice(0, 50),
    kanNuAlDicht: alleenOpNaam.sort((a, b) => b.metMens - a.metMens).slice(0, 50)
  };
}

module.exports = mensdeurBeeld;
