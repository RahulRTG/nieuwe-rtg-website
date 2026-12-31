/* WAT HET LID HOORT ALS ZIJN PAS NAAR GAST GAAT (besluit van 30 december 2026).

   Twee vaste momenten: vooraf, met de datum, en op de dag zelf. Bewaard in zijn bel via
   `meldLid`, dezelfde weg als ./bericht.js. Een bericht dat niet aankomt houdt de overgang
   niet tegen; de tekst volgt de stem van de pas. */
'use strict';

module.exports = ({ meldLid, PASSEN = {}, datum }) => {
  function meld(accountId, c, title, tekst) {
    const def = PASSEN[c.pas] || {};
    try { if (typeof meldLid === 'function') meldLid('user-' + accountId, { icon: 'pas', title, body: tekst(def.stem === 'u', def.naam || 'pas') }); }
    catch (e) { console.error('[naar gast] bericht niet bezorgd'); }
  }
  const dag = t => datum(new Date(t).toISOString());
  return {
    vooraf: (id, c, gastOp) => meld(id, c, 'Lidmaatschap loopt af', (u, naam) => (u ? 'U heeft uw ' : 'Je hebt je ') + naam +
      ' opgezegd. Op ' + dag(gastOp) + (u ? ' wordt uw pas vanzelf een gratis gastpas. Uw' : ' wordt je pas vanzelf een gratis gastpas. Je') +
      ' account en facturen blijven.' + (u ? ' Wilt u lid blijven, trek dan' : ' Wil je lid blijven, trek dan') + ' de opzegging voor die dag in bij Lidmaatschap.'),
    wachttijd: (id, c, dagen) => meld(id, c, 'Lidmaatschap is afgelopen', u =>
      'Over ' + dagen + (u ? ' dagen wordt u gast. Was dit een vergissing, neem dan contact op.' : ' dagen word je gast. Was dit een vergissing, neem dan contact op.')),
    ingetrokken: (id, c) => meld(id, c, 'Opzegging ingetrokken', (u, naam) => (u ? 'Uw ' : 'Je ') + naam +
      ' loopt door zoals afgesproken, met hetzelfde bedrag en dezelfde termijnen.'),
    gast: (id, c) => meld(id, c, 'De pas is nu een gastpas', (u, naam) => (u ? 'Uw ' : 'Je ') + naam + ' is vandaag geëindigd. ' +
      (u ? 'U heeft nu een gratis gastpas. Log opnieuw in; uw' : 'Je hebt nu een gratis gastpas. Log opnieuw in; je') + ' account en facturen blijven.')
  };
};
