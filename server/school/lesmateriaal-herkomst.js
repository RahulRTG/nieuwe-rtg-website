/* School (deelmodule): eigen uitleg en materiaal van buiten in een lesmodule.
   Hoort bij ./lesmateriaal.js.

   Beide mogen zeggen over welk leerdoel ze gaan; dan tellen ze mee als aanbod
   naast de les van RTG. Materiaal van buiten telt pas mee als vaststaat op welke
   grond het gebruikt wordt. Rechten op werken die BINNEN RTG worden uitgegeven,
   regelt LibraryOS; dit is alleen de verklaring bij een verwijzing naar buiten. */
const { DOELEN } = require('../kern/leerstof');
const { leesCasus } = require('../kern/lescasus');
const { leesLink, GRONDEN } = require('../kern/lesroute');

const DAG = /^\d{4}-\d{2}-\d{2}$/;

/* Vult het stuk `s` aan uit de invoer `x`; geeft een foutmelding of null. */
function leesEigen(s, x, schoon, oud) {
  if (s.soort === 'uitleg') { s.tekst = schoon(x.tekst, 8000); if (!s.tekst) return 'Een stuk uitleg heeft tekst nodig.'; }
  else if (s.soort === 'casus') { const r = leesCasus(x.casus, schoon); if (r.error) return r.error; s.casus = r.casus; }
  else { s.url = leesLink(x.url); if (!s.url) return 'Geef een volledig https-adres op.'; }
  const doel = String(x.doel || '').trim();
  if (doel && !Object.hasOwn(DOELEN, doel)) return 'Dit leerdoel staat niet in de leerlijn.';
  if (doel) s.doel = doel;
  /* Wat AI voorbereidde, blijft dat dragen: een bestaand stuk raakt het merk niet
     kwijt als een oproep het weglaat. */
  if (s.soort === 'uitleg' && (x.ai || (oud && oud.ai))) s.ai = { nagekeken: x.ai ? x.ai.nagekeken === true : oud.ai.nagekeken };

  // overgenomen tekst hoort ook van iemand; bij eigen uitleg blijft dit leeg
  const g = x.gebruik;
  if (s.soort === 'casus' || (!g && s.soort === 'uitleg')) return null; // een casus schrijft u zelf
  if (!g) return doel ? 'Zeg op welke grond u dit materiaal gebruikt; pas dan telt het mee bij een leerdoel.' : null;
  if (!GRONDEN.includes(g.grond)) return 'Kies een grond: ' + GRONDEN.join(', ') + '.';
  const houder = schoon(g.houder, 120), tot = String(g.tot || '').trim();
  if (!houder) return 'Noem de maker of uitgever van dit materiaal.';
  if (tot && !DAG.test(tot)) return 'Schrijf de einddatum als JJJJ-MM-DD.';
  if (g.grond === 'licentie' && !tot) return 'Een licentie heeft een einddatum nodig.';
  s.gebruik = { grond: g.grond, houder, tot: tot || null, ingetrokken: g.ingetrokken === true };
  return null;
}

module.exports = { leesEigen };
