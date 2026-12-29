/* Leesbevoegdheden van het AI-stuur, per rol. Schrijf- en voorstelrechten
   blijven afzonderlijke lijsten bij beleid-lijsten.js. */
'use strict';
/* LEZEN: haalt op en verandert niets. Wie hier iets bij zet dat schrijft,
   verplaatst een bevoegdheid zonder het te merken -- daarom staat de scheiding
   met KLEIN hieronder, en niet in een commentaarregel. */
const LEZEN = Object.freeze({
  member: [
    // Experience scheidt privébewijs en werkbonnen via actuele actor- en werkruimtecontrole.
    /^\/api\/experience\/evidence$/,
    // Eigen klantprojectie; service controleert de sessiesleutel bij iedere lezing.
    /^\/api\/service\/(mijn|zaak)$/,
    // Bestaande lidprojectie; pas en eigendom worden opnieuw door de domeinroute getoetst.
    /^\/api\/member\/bureau\/lus\/(zaak|zaken)$/,
    /^\/api\/bestanden\/mijn$/,
    /^\/api\/kantoorpakket\/(mijn|open|versies|uitslag)$/,
    /^\/api\/onderwijs\/(advies|ladder|mijn)$/,
    /^\/api\/leerstof\/(vakken|les)$/,
    /^\/api\/bijles\/gesprek$/,
    /^\/api\/mediaos\/(wereld|stuk)$/,
    /^\/api\/agenda\/(mijn|mijn-lijst|bereik|ics)$/,
    /^\/api\/locatie\/mijn$/,
    /^\/api\/asset\/(document|mijn)$/,
    /^\/api\/site\/(mijn|haal|versies|spoor|cijfers|sjablonen|sjabloon|fotos)$/,
    /^\/api\/meet\/mijn$/,
    /^\/api\/pay\/(overzicht|tiks)$/,
    /^\/api\/bank\/(overzicht|rekening|afschrift|rente-voorbeeld|passen|krediet|terugkerend|advies|hart|inzichten|vastelasten)$/,
    /^\/api\/bookings\/mine$/,
    // bewaart niets; besluit 11-10-2026 (MAATSTAF.md 7k)
    /^\/api\/knelpunt$/,
    /^\/api\/reisbureau\/mijn$/ // zie test/stuur-niveaus.test.js
  ],
  supplier: [
    // Alleen toegewezen onderdelen; de zaakcode komt uit de sessie, nooit uit modelinvoer.
    /^\/api\/supplier\/concierge\/opdrachten$/,
    /^\/api\/supplier\/state$/,
    /^\/api\/supplier\/agenda\/lijst$/,
    /^\/api\/supplier\/rtmail\/(inbox|verzonden|ongelezen)$/,
    /^\/api\/supplier\/site\/(mijn|haal|versies|spoor|cijfers)$/,
    /^\/api\/supplier\/pay\/overzicht$/
  ],
  staff: [
    /^\/api\/staff\/fluister\/profiel$/,
    /^\/api\/staff\/ov\/(dienst|lijnen)$/,
    /^\/api\/staff\/mob\/kaart\/storingen$/
  ],
  /* HET KANTOOR, UITSLUITEND OP TONEN (besluit C2 van de eigenaar, 25 september
     2026). Geen nieuwe gezagstrede en geen muterende kantoormacht: `office`
     staat hier en in GEEN van de twee lijsten eronder, en daar staat hij met
     opzet als lege lijst zodat een toevoeging een zichtbare bewerking is.

     VIER PADEN: ze schrijven niets (gemeten), tonen TOTALEN en geen mensen, en
     gaan over RTG als onderneming. Bewust NIET: /office/state en
     /payroll/overzicht (mensen), /kosten/overzicht en /kosten/vooruitblik (per
     drager), /command/gezondheid (zet alarmen) en /service/stand (verzet een zaak).

     De AI kan nooit meer dan de mens die hem aanroept: /economie/werelden en
     /kosten/periode hangen achter de boardroom, dus een medewerker op naam
     zonder boardroomtoegang krijgt daar gewoon de weigering van de route zelf. */
  /* /api/office/bedrijfsmaat kwam er op 27 september 2026 bij, NADAT de
     idempotentieproef hem gemeten had (beschermd, geen effect in de opslag) --
     eerder zou onbekendeEffectpaden zijn gestegen. Hij toont alleen wat door de
     groepspoort komt, dus de AI ziet onder de grens geen getal en geen aantal. */
  office: [
    /^\/api\/command\/puls$/,
    /^\/api\/office\/bedrijfsmaat$/,
    /^\/api\/office\/economie\/werelden$/,
    /^\/api\/office\/kosten\/periode$/
  ]
});


module.exports = LEZEN;
