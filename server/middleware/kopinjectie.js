/* De kopinjecties van de voordeur: stempelaar, hand en handattribuut.

   Een eigen bestand omdat ../voordeur.js er met dit blok erin over de 10 KB
   ging (keuringsregel 13) -- en dat klopte: het bezorgen van een pagina en wat
   er in de <head> van die pagina hoort, zijn twee onderwerpen. De VOLGORDE die
   hier wordt bewaakt is de reden dat dit bij elkaar staat:

     1. de STEMPELAAR (inline): moet voor elk ander script, anders is er al een
        stijlblok gemaakt voordat hij er is;
     2. in Magnaat de SANDBOX-BLOKKADE (gezet door herschrijfketen): het eerste
        EXTERNE script, want een blokkade achter een ander extern script komt te
        laat (test/middleware.test.js 4b);
     3. dan pas shared/hand.js. Twee takken raakten deze volgorde tegelijk -- de
        een verhuisde de magnaat-herschrijving, de ander hing de hand aan de
        stempel -- en samen stond de hand voor de blokkade. */
'use strict';
const { STIJLSTEMPEL } = require('./csp');
const { script: aiBeleidScript } = require('./ai-browser-beleid');

function kopinjecties(html, nonce, req, res, magnaat, env) {
  /* De stempelaar voor stijlen die een script zelf maakt, als eerste in de
     <head>. Hij moet voor elk ander script staan, anders is er al een blok
     gemaakt voordat hij er is. Geen <head>? Dan vooraan het document; een
     browser hangt hem daar alsnog in de head die hij zelf aanmaakt. */
  /* De stempelaar eerst, dan de hand. STIJLSTEMPEL moet voor elk ander
     script staan (zie hierboven); shared/hand.js maakt geen stijlblokken en
     mag er dus achter. Hij staat wel VOOR de rest van de pagina, want hij
     corrigeert het attribuut hieronder als de cookie achterliep -- en dat
     moet gebeurd zijn voordat er iets getekend wordt. Zo hoeven er geen 257
     losse scripttags voor. */
  const stijl = '<script nonce="' + nonce + '">' + STIJLSTEMPEL + '</script>';
  /* De browserpolicy komt direct na de stijlstempel en vóór elk appscript.
     Daardoor kan een gedeeld script de harde serverstand lezen zonder eerst
     een asynchrone API-aanroep te doen -- een herkenner zou anders al kunnen
     zijn gestart. */
  const aiBeleidTag = aiBeleidScript(nonce, env);
  /* DE FOUTMELDER, huisbreed en zo vroeg als mag.

     Hij stond op EEN van de 277 schermen (apps/app.html, met een eigen tag),
     en dat was precies de verkeerde helft van de belofte: een fout die niemand
     ziet bestaat wel, maar alleen op het beginscherm. De reden dat hij hier
     hoort en niet in 276 losse scripttags is dezelfde als bij de hand en de
     sprong -- en scherper: een melder die op de helft van de schermen ontbreekt,
     laat je geloven dat het daar niet stukgaat.

     ZIJN PLEK IS VOOR DE HAND EN NA DE STEMPELAAR. Voor de hand, want hij hoort
     ook de fouten van de hand en de sprong te vangen; na de stempelaar, want die
     moet het eerste script blijven (anders is er al een stijlblok gemaakt voordat
     hij er is). In Magnaat gaat hij, net als de hand, achter de sandbox-blokkade:
     die blijft het eerste EXTERNE script (test/middleware.test.js 4b).

     EN HIJ WORDT NOOIT TWEE KEER GEZET. Draagt een pagina hem zelf al, dan blijft
     die staan -- twee melders zouden elke fout dubbel melden en allebei hun eigen
     drie-per-bezoek-grens tellen. */
  const heeftAl = /src="[^"]*\/shared\/foutmelder\.js/.test(html);
  const foutTag = heeftAl ? '' : '<script src="/shared/foutmelder.js" nonce="' + nonce + '"></script>';
  const handTag = '<script src="/shared/hand.js" nonce="' + nonce + '"></script>';
  /* DE SPRONG OP ELKE PAGINA (shared/sprong.js): een tik naar elke functie,
     waar u ook staat. Hij hoort hier en niet in 276 losse scripttags om
     dezelfde reden als de hand hierboven -- en vooral: een korte weg die op
     de helft van de schermen ontbreekt, is geen korte weg maar een verrassing.

     ACHTERAAN EN MET defer, want hij tekent pas iets als de pagina er staat
     en mag nooit voor de stempelaar of de blokkade komen. Zonder ledensessie
     doet hij niets; dat besluit staat in het script zelf, want alleen daar is
     te zien of er iemand is ingelogd. */
  const sprongTag = '<script src="/shared/sprong.js" defer nonce="' + nonce + '"></script>';
  /* In Magnaat gaat de hand ACHTER de blokkade: de sandbox-tag (net na
     <head> gezet door herschrijfPagina) hoort het eerste EXTERNE script te
     blijven -- een blokkade achter een ander extern script komt te laat
     (test/middleware.test.js 4b). De stempelaar mag ervoor: inline. */
  html = /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, (m) => m + stijl)
    : stijl + html;
  html = html.replace(stijl, stijl + aiBeleidTag);
  const sandboxTag = /(<script[^>]*\/apps\/magnaat-sandbox\.js[^>]*><\/script>)/i;
  html = magnaat && sandboxTag.test(html)
    ? html.replace(sandboxTag, (m) => m + foutTag + handTag)
    : html.replace(aiBeleidTag, aiBeleidTag + foutTag + handTag);
  html = html.replace(handTag, handTag + sprongTag);
  /* LINKS- OF RECHTSHANDIG, voordat er iets getekend is.

     De duimboog van een linkshandige is het spiegelbeeld van die van een
     rechtshandige, en het huis beweegt daarin mee (shared/hand.js). Zou dat
     pas in de browser gebeuren, dan klapt het scherm van een linkshandige
     bij elke start zichtbaar om -- dus zet deze laag het attribuut er hier
     al in, uit de cookie die shared/hand.js bijhoudt.

     DE COOKIE IS NIET DE WAARHEID, alleen het transport naar deze kant.
     localStorage is de waarheid; shared/hand.js trekt de twee bij elk laden
     gelijk. Loopt de cookie achter (een blad uit de servicewerker-cache),
     dan corrigeert dat script het attribuut alsnog -- dan flikkert het een
     keer, in plaats van altijd.

     Alleen twee woorden komen erdoor. Wat er verder in die cookie staat is
     van buiten en hoort nooit in een attribuut te belanden. */
  const hand = /(?:^|;\s*)rtg_hand=(links|rechts)(?:;|$)/.exec(String(req.headers.cookie || ''));
  if (hand && /<html[^>]*>/i.test(html)) {
    html = html.replace(/<html(?![^>]*\bdata-hand=)/i, '<html data-hand="' + hand[1] + '"');
    /* Anders serveert een tussenliggende cache het blad van de een aan de
       ander. Vary staat verderop al voor Accept-Encoding; dit hoort ernaast. */
    res.setHeader('Vary', 'Cookie, Accept-Encoding');
  }
  return html;
}

module.exports = { kopinjecties };
