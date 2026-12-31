/* Deze routes passeren dubbeltik, body-idempotentie en Idempotency-Key-cache.
   Het domein bewaakt actuele toegang en herhaling: een kale credential wordt
   nooit herhaald; een domeinbon volgt zijn eigen toegangs- en broncontrole. */
'use strict';

const ROUTES = new Set([
  'POST /api/chat/history',
  'POST /api/chat/send',
  'POST /api/ai',
  // Gezinscontacten herlezen het profieltoken; commDm bewaakt schrijfretries.
  'POST /api/rtf/social/dm',
  'POST /api/rtf/social/dm/send',
  'POST /api/rtf/social/connections',
  'POST /api/rtf/social/find',
  'POST /api/rtf/social/pin',
  'POST /api/rtf/social/pin/zoek',
  'POST /api/rtf/social/pin/connect',
  'POST /api/rtf/social/pin/live',
  'POST /api/rtf/social/pin/live/kijk',
  'POST /api/rtf/social/pin/live/verbind',
  'POST /api/rtf/social/connect',
  'POST /api/rtf/social/respond',
  'POST /api/rtf/social/oudervoeg',
  'POST /api/rtf/social/connect/intrek',
  'POST /api/rtf/link/los',
  'POST /api/rtf/link/koppelingen',

  // Chat en contacten herlezen toegang; commDm bezit de schrijfretry.
  'POST /api/member/dm',
  'POST /api/member/dm/send',
  'POST /api/member/connections',
  'POST /api/member/find',
  'POST /api/office/inzage', // iedere naamlezing vraagt actuele sessie en tijdelijk recht
  // Werkgeversinzage vraagt opnieuw bevoegdheid en naamvrijgave, ook bij retries.
  'POST /api/supplier/metier/naam',
  // Naamaflevering en toestemming worden bij iedere retry opnieuw beoordeeld.
  'POST /api/member/naam/delen/bereid',
  'POST /api/member/naam/delen/activeer',
  'POST /api/member/naam/delen/lees',
  // App-uitnodigingen tonen het 192-bit geheim eenmaal. Geen retrycache mag het bewaren.
  'POST /api/appstore/uitgever/toegang/uitnodigen',
  'POST /api/appstore/persoon/toegang/uitnodigen',
  /* Account- en personeelsroutes geven een sessie/PIN eenmalig terug. Een
     generieke retrycache zou die na intrekking vóór de echte deur herhalen. */
  'POST /api/auth/register',
  // Gezinseigenaar: maken geeft bij herhaling 409; een sessie is steeds nieuw.
  'POST /api/rtf/eigen-gezin/maak',
  'POST /api/rtf/eigen-gezin/sessie',
  'POST /api/rtf/eigen-gezin/koppel',
  'POST /api/rtf/eigen-ingang/uitnodig', // de link voor een kind van 18: elke keer een nieuwe, de vorige dicht
  // DemocratieOS: inschrijven eenmaal (daarna 409), vervangen geeft een nieuwe sleutel.
  'POST /api/office/democratie/partij/registreer',
  'POST /api/office/democratie/partij/sleutel',
  /* Roteren van de codeportalen (kern/rtfos/coderoteer.js, rtfclubs, stadsraad):
     elke oproep een nieuwe code, de vorige dicht. */
  'POST /api/rtfos/partner/code/roteren',
  'POST /api/rtfos/gemeente/code/roteren',
  'POST /api/rtfos/ondernemer/code/roteren',
  'POST /api/rtfkantoor/club/code/roteren',
  'POST /api/rtfkantoor/stadsraad/partner-code/roteren',
  // Human approval is consumed once; replay must reach current auth and the approval store.
  'POST /api/member/doe/bevestig',
  'POST /api/werving/verbind',
  'POST /api/supplier/staff/add',
  'POST /api/supplier/staff/reset-pin',
  'POST /api/office/reisbureau/klaarzetten',
  'POST /api/office/reisbureau/uitnodiging-roteer',
  'POST /api/reis/uitnodiging/nodig-uit',
  'POST /api/reis/uitnodiging/roteer',
  'POST /api/festival/groep',
  'POST /api/festival/groep/code',
  'POST /api/meet/maak',
  'POST /api/meet/code',
  'POST /api/samen/maak',
  'POST /api/samen/code',
  'POST /api/rtf/samen/maak',
  'POST /api/rtf/samen/code',
  'POST /api/supplier/apply/decide',
  'POST /api/supplier/staff/invite',
  'POST /api/supplier/staff/invite/roteer',
  'POST /api/member/spel/projectie-open',
  'POST /api/rtf/spel/projectie-open',
  'POST /api/projectie/koppel',
  'POST /api/rtgid/start',
  'POST /api/rtgid/roteer',
  /* Machine- en herstelsleutels (CODECREDENTIALS.json): API-poort, Stadsdoos,
     algemene pin, SCIM en IMAP. Elk antwoord draagt een geheim dat alleen als
     hash blijft, of trekt atomair een vorige in. */
  'POST /api/command/apipoort/sleutel',
  'POST /api/command/apipoort/roteer',
  'POST /api/office/stad/sleutel',
  'POST /api/office/stad/node/aanmeld',
  'POST /api/pin/vergeten',
  'POST /api/techniek/sso/scimsleutel',
  'POST /api/member/rtmail/imap/sleutel',
  'POST /api/supplier/rtmail/imap/sleutel',
  'POST /api/member/rtmail/imap/roteer',
  'POST /api/supplier/rtmail/imap/roteer',
  'POST /api/salon/deal/claim',
  'POST /api/salon/deal/claim/roteer',
  'POST /api/supplier/vracht/maak',
  'POST /api/supplier/vracht/volgcode/roteer',
  'POST /api/member/vluchten/incheck',
  'POST /api/member/vluchten/pass/roteer',
  // Tegoed-uitgifte: code eenmaal bij koop/rotatie; de domeinbon bevat geen code.
  'POST /api/pay/tegoed/koop',
  'POST /api/pay/tegoed/roteer',
  'POST /api/supplier/pay/tegoed/zet',
  'POST /api/supplier/pay/tegoed/roteer',
  // de afhaalcode van een bestelling: uitgeven is roteren (kern/afhaalcode.js)
  'POST /api/order/afhaalcode',
  /* De cadeaukaart (kern/cadeaukaart.js): de code staat alleen in het antwoord
     op de koop, de kassaverkoop en een rotatie; een herhaling krijgt de kaart
     zonder code. */
  'POST /api/giftcard/buy',
  'POST /api/giftcard/roteer',
  'POST /api/supplier/giftcard/sell',
  'POST /api/supplier/giftcard/roteer',
  // entreecode van een activiteitenticket en code van een vervoerbewijs:
  // tonen is roteren (kern/tickettoegang.js, kern/mobiliteit/kaarttoegang.js)
  'POST /api/ticket/toon',
  'POST /api/supplier/ticket/toon',
  'POST /api/supplier/ticket/deurverkoop',
  'POST /api/mob/kaart/toon',
  /* De vier restdeuren van B9: OV-incheckcode, bezorgcode, festivalpas en de
     incheckcode van een Foundation-activiteit. Elk antwoord hier draagt de kale
     code precies een keer (kern/ov/incheckcode.js, kern/modebezorg/bezorgcode.js,
     kern/festival/pas-toegang.js, kern/rtfos/activiteiten-deur.js). */
  'POST /api/ov/code',
  'POST /api/mode/bezorg/code',
  'POST /api/festival/pas',
  'POST /api/festival/verkoop/rond',
  'POST /api/festival/gast/pas/toon',
  'POST /api/rtfos/activiteit/inschrijven',
  'POST /api/rtfos/activiteit/incheckcode',
  /* kascode en tikcode (kern/pay/kasbak.js): uitgeven is roteren, en een retry
     met dezelfde sleutel krijgt 409 zonder code in plaats van een kopie. */
  'POST /api/pay/kascode',
  'POST /api/pay/tikcode',
  // de Arrival Pass: aanvragen en roteren tonen een pass die de server maakt (kern/arrivalpas.js)
  'POST /api/arrival/request',
  'POST /api/arrival/pass/roteer',
  /* De sessiesleutels van een werkruimte buiten productie (bedrijf/sleutels.js):
     elk van deze antwoorden draagt een verse sessie die alleen als hash blijft. */
  'POST /api/bedrijf/werkruimte/maak',
  'POST /api/bedrijf/lid/aanmeld',
  'POST /api/bedrijf/mijn',
  'POST /api/bedrijf/sleutel/roteer',
  'POST /api/tenant/bootstrap/mijn',
  'POST /api/account/start',
  /* De sleutel per Zaakdoos (kern/zaakdoos/sleutels.js): uitgeven is roteren, en
     het antwoord draagt de kale sleutel die daarna alleen als hash bestaat. */
  'POST /api/office/doos/sleutel',
  'POST /api/supplier/doos/sleutel',
  /* De horecabon en de polsband (kern/horeca/bon.js): de code staat alleen in
     het antwoord op maken, de eerste band-opwaardering en een rotatie; een
     herhaling krijgt de bon zonder code. */
  'POST /api/supplier/horeca/bon/maak',
  'POST /api/supplier/horeca/bon/roteer',
  'POST /api/supplier/horeca/club/band',
  /* De vier codedeuren van 27 september 2026 (lib/idemsleutels-nooit-codedeuren.js):
     elk van deze antwoorden draagt een kale code die alleen als hash blijft. */
  'POST /api/concern/uitnodigen', 'POST /api/concern/bulk/verstuur', 'POST /api/concern/uitnodiging/roteer',
  'POST /api/member/magnaat/teamkamer/maak', 'POST /api/member/magnaat/teamkamer/code',
  'POST /api/service/bevestiging/toon', 'POST /api/supplier/service/bevestiging/toon',
  'POST /api/office/kantoor/uitnodiging',
  // B14: kern/partnerpersoneelscode geeft de 128-bit code eenmaal.
  'POST /api/office/partnerkanaal/personeelscode',
  'POST /api/office/partnerkanaal/personeelscode/roteer',
  // de RTG Link-drager (B15, kern/link/cap-bak.js): de 128-bit code staat alleen in dit antwoord
  'POST /api/link/cap/maak',
  // B16: SSO-rotaties mogen niet herhaald of onthouden worden.
  'POST /api/techniek/sso', 'POST /api/techniek/sso/geheim', 'POST /api/techniek/sso/geheim/overlap/sluit',
  // B17: foundation/onderwijs/toegang toont les- en leerlingsleutels eenmaal.
  'POST /api/foundation/les/maak', 'POST /api/foundation/les/join', 'POST /api/foundation/les/code/roteer',
  // B25: het eenmalige stroomticket (foundation/onderwijs/stroomticket.js)
  'POST /api/foundation/les/stroomticket',
  // kern/rtc/ijs: verse TURN-credential en een tel per actor.
  'POST /api/ice',
  'POST /api/rtf/ice',
  'POST /api/foundation/gezin/ice',
  'POST /api/foundation/school/ice',
  // B17: foundation/gezinstoken geeft een verse sessie, daarna alleen een hash.
  'POST /api/foundation/gezin/maak', 'POST /api/foundation/gezin/inloggen',
  'POST /api/foundation/gezin/profiel/kies', 'POST /api/foundation/gezin/uitnodiging/accepteer',
  'POST /api/foundation/gezin/sessie/roteer', 'POST /api/rtf/kanaal',
  // B18/B19: gezinsdeur geeft code, stroomticket of verlengde sessie eenmaal.
  'POST /api/foundation/gezin/code/roteer', 'POST /api/foundation/gezin/stroom/ticket',
  'POST /api/foundation/gezin/sessie/verleng',
  /* De sessiestroom (kern/sessiestroom.js): een kortlevend stroomticket voor een
     live-stroom of video, en het belticket van een klas. */
  'POST /api/stroom/ticket', 'POST /api/foundation/school/belkanaal/ticket',
  // Steun herbeoordeelt bij elke retry de huidige sessie, ouderrol en toestemming.
  'POST /api/rtf/welzijn/steun/historie',
  'POST /api/rtf/welzijn/steun/toestemming',
  'POST /api/rtf/welzijn/steun/bewaar',
  'POST /api/rtf/welzijn/steun/import',
  'POST /api/rtf/welzijn/steun/ouderstatus',
  'POST /api/rtf/welzijn/steun/oudertoestemming',
  ...require('./antwoordcache-werk')
]);

const isEenmalig = (methode, pad) => ROUTES.has(
  String(methode || '').toUpperCase() + ' ' + String(pad || '').replace(/\/$/, '')
);

module.exports = { ROUTES, isEenmalig };
