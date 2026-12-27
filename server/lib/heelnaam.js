/* EEN CODENAAM IN EEN TEKST, ALS HELE NAAM.

   Wissen op codenaam zoekt in wat een ander schreef ("Dag Amberen Vos, dat is geen
   probleem"). Een gewone includes() raakt dan ook wie er alleen op lijkt: een codenaam is
   een paar woorden met een staart van vier tekens ("Amberen Vos 1A2B"), en de vaste
   namen van de demo hebben die staart niet. "Amberen Vos" staat dus letterlijk in de naam
   van een ander, en dan verloor die ander zijn gegevens.

   De regel: voor en na de naam staat geen letter of cijfer, en heeft de naam zelf geen
   staart, dan volgt er ook geen. De spatie voor de staart had vroeger een punt erbij
   ("Gouden Ibis · AEF1"); beide vormen tellen.

   HOOFDLETTERS TELLEN NIET MEE. Een medewerker typt de naam over, vaak in kleine letters. In
   kleine letters is wat er volgt pas een staart als er een cijfer in zit: "deed" en "cafe"
   passen ook in vier tekens van 0 tot f, en "Amberen Vos deed navraag" gaat over Amberen Vos.

   IN EEN HELE WAARDE ZOEKEN gaat met `keerIn`, nooit met noemt(JSON.stringify(x)). Daar staat
   een regeleinde als twee tekens, een schuine streep en een n, en die n telt als letter voor de
   naam: wie op een nieuwe regel begon, werd tot 27 december 2026 niet gevonden.

   Hier staan ook de twee teksten die een ander daarna leest: WEG waar een naam stond, en
   OP_VERZOEK waar woorden stonden. */
'use strict';

const HEEFT_STAART = /[ ·][0-9A-F]{4}$/;
const VOOR = '(?<![\\p{L}\\p{N}])', NA = '(?![\\p{L}\\p{N}])';
const UITGESCHREVEN = /\\(?:u[0-9a-f]{4}|[^u])/g; // zo schrijft JSON een regeleinde, een tab, een aanhalingsteken
const GEEN_STAART = '(?! (?:· )?(?:[0-9A-F]{4}|(?=[0-9A-Fa-f]{0,3}[0-9])[0-9A-Fa-f]{4})' + NA + ')';
/* Een teken van de naam, in beide schrijfwijzen. Niet met de vlag `i`: die zou ook voor de
   staart gelden. */
function teken(t) {
  const k = t.toLowerCase(), g = t.toUpperCase();
  return k !== g && k.length === 1 && g.length === 1 ? '[' + k + g + ']' : t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* `noemt(tekst)`: staat de naam er als hele naam in? `keerIn(waarde)`: hoe vaak staat hij in deze
   waarde, in welke tekst of sleutel dan ook? `zonder(tekst, inPlaats)`: dezelfde tekst met iets
   anders op die plek. Zonder naam is het antwoord nee, en blijft een tekst zoals hij is. */
module.exports = function heelnaam(naam) {
  const n = String(naam == null ? '' : naam).trim();
  if (!n) return { noemt: () => false, keerIn: () => 0, zonder: (tekst) => tekst };
  const patroon = VOOR + [...n].map(teken).join('') + NA + (HEEFT_STAART.test(n) ? '' : GEEN_STAART);
  const een = new RegExp(patroon, 'u'), alle = new RegExp(patroon, 'gu');
  return {
    noemt: (tekst) => typeof tekst === 'string' && een.test(tekst),
    keerIn: (waarde) => ((JSON.stringify(waarde) || '').replace(UITGESCHREVEN, ' ').match(alle) || []).length,
    zonder: (tekst, inPlaats) => (typeof tekst === 'string' ? tekst.replace(alle, () => inPlaats) : tekst)
  };
};
module.exports.WEG = '(verwijderd)';
module.exports.OP_VERZOEK = '(op verzoek verwijderd)';
