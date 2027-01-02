/* ============================================================================
   HET LEERHUIS -- lessen uit gestopte pogingen, per vraag bij de bron gelezen.

   Alleen een leerhuis van een RTF-stad heeft ze, en alleen die van de EIGEN
   stad; daarnaast het onderzoek dat het Living Lab zelf OPENBAAR maakte en dat
   op "gestopt" staat. Een niet-gepubliceerd of ingetrokken onderzoek doet niet
   mee: publiceren is een besluit van een mens, en dit is geen omweg eromheen.
   De graad is "vermoed"; hier wordt niets kennis (praktijkvoorstellen.js).
   ========================================================================== */
'use strict';

function maakLessen({ rtfos, livinglab }) {
  return function lessenVan(bron) {
    if (!bron || bron.soort !== 'rtf-stad') return [];
    const os = rtfos(), lab = livinglab();
    return (os ? os.lessenVanStad(bron.id) : []).concat(lab ? lab.publicatie.gestopteLessen() : []);
  };
}

module.exports = { maakLessen };
