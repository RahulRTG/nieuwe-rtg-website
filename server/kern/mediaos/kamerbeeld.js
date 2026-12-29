/* Het luisterkamerbeeld voor een deelnemer, met diens eigen afspeelrechten.
   Aanwezigheid komt van de bestaande eigenaar (./samen.js); kijken verandert niets. */
'use strict';
module.exports = ({ catalogus, codenaamVan, aanwezig }) => {
  /* Het beeld van een kamer door de ogen van EEN deelnemer: de aanwijzer, wie
     er is, en of DIT stuk voor HEM speelbaar is. Die laatste vraag hoort per
     persoon beantwoord te worden, anders belooft de kamer iets namens iemand
     anders. */
  function beeld(k, sess) {
    const wereld = catalogus.alles(sess);
    const s = k.stand && k.stand.stukId ? wereld.rijen.find(r => r.id === k.stand.stukId) : null;
    return {
      id: k.id, gastheer: codenaamVan(k.gastheer), ikGastheer: k.gastheer === sess.key,
      lijstId: k.lijstId || null,
      stand: k.stand || null,
      stuk: s || null,
      speelbaar: !!s,
      reden: s ? null : (k.stand && k.stand.stukId
        ? 'Dit stuk is er voor u niet: weggehaald door de maker, of het staat achter een deur die voor u dicht is. De anderen horen het wel.'
        : 'De gastheer heeft nog niets gekozen.'),
      mensen: aanwezig(k).map(x => codenaamVan(x)),
      genodigd: (k.genodigd || []).map(x => codenaamVan(x)),
      uitleg: 'Een luisterkamer deelt de aanwijzer, niet het geluid: iedereen speelt hetzelfde stuk op dezelfde ' +
        'seconde af met zijn eigen toestel. Wat u niet mag openen, hoort u hier ook niet.'
    };
  }
  return { beeld };
};
