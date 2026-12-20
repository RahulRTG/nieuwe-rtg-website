/* ============================================================================
   MUTATIECONTRACTEN -- WAT DE WEBSITEMAKER NAAR BUITEN BRENGT.

   Deel van ./mutatiecontracten.js. De leesroutes staan in
   ./mutatiecontracten-weblezen.js; hier de tien die werk doen.

   WAT DE PROEF ZAG. Sinds de idempotentieproef een site per kant bouwt, komt
   hij bij deze routes aan. Met een sleutel vangt de idem-poort de herhaling
   op. De kale ronde (twee woordelijk gelijke oproepen, geen sleutel: de
   dubbeltik) deed het werk twee keer, en beide keren veranderde `ledenSites`.

   WAAROM DAT BIJ ACHT VAN DE TIEN ZO HOORT. Publiceren, wijzigingen online
   zetten, uit de lucht halen en een moment plannen laten bij een herhaling
   dezelfde STAND achter, maar elke druk schrijft een regel in het spoor. Dat
   spoor is er om een reden die in kern/webmaker-spoor.js staat: naar buiten
   brengen is bij een zaak werk van de leiding, en "een goedkeuring waar geen
   verslag van is, is achteraf niet te controleren". Een druk samenvouwen
   haalt een handeling uit dat verslag. Het is dezelfde afweging als bij de
   giftstand in ./mutatiecontracten-samenvoeging.js.

   Er is een tweede reden, en die weegt zwaarder dan hij lijkt. Het lijf van
   live en offline is alleen { id }. Uit, aan en weer uit binnen vijf seconden
   zijn drie echte handelingen, en de derde is woordelijk gelijk aan de eerste.
   Een dubbeltikvenster zou die derde beantwoorden uit de kast ("offline")
   terwijl de site online staat. Daarom staat hier geen verklaring in
   lib/idemsleutels.js, en is dat geen vergeten werk.

   WAAROM HET BIJ HERSTEL ANDERS LIGT, en dit is een bevinding. Herstellen is
   volgens kern/webmaker-versies.js zelf een bewaring: de stand van vlak voor
   het herstel gaat vooraan de geschiedenis in. De versie wordt aangewezen met
   haar PLEK in die lijst, en die plek schuift dus op bij elke oproep. Twee
   keer { id, i: 0 } zet eerst de vorige versie terug en daarna de stand van
   daarvoor: de tweede oproep maakt de eerste ongedaan. Zo is het ontworpen
   ("wie zich vergist kan weer vooruit"), en dus staat de route hier als een
   bewuste tweede handeling. Wat dit contract NIET zegt, is dat een dubbeltik
   op die knop onschuldig is. Dat is hij niet, en het nette herstel is de
   versie aanwijzen met iets dat niet verschuift. Dat is een productbesluit en
   een eigen wijziging.

   NIET GEMETEN: plan met een leeg moment (de planning intrekken) en publiceer
   met een ander adres. De proef stuurde een lijf per route.
   ========================================================================== */
'use strict';

const AFGETEKEND = {
  door: 'Claude, handler per route gelezen op 17 december 2026 naast de meting; niet door een mens nagelezen',
  op: '2026-12-17'
};

const BEWIJS = {
  gemeten: 'volle idempotentieronde (IDEMPROEF.json): met een sleutel ving de idem-poort de herhaling op; ' +
    'de kale ronde, twee woordelijk gelijke oproepen zonder sleutel, slaagde twee keer en schreef beide ' +
    'keren in `ledenSites`',
  op: '2026-12-17'
};

const SPOOR = ' Elke druk krijgt een eigen regel in het spoor (kern/webmaker-spoor.js), het verslag van wie ' +
  'iets naar buiten bracht; samenvouwen zou een handeling uit dat verslag laten verdwijnen.';

const daad = (route, mutatieId, waarom) => [route, {
  mutatieId, herkomst: 'mens',
  semantiek: { klasse: 'nietHerhaalbaar' },
  toegang: { klasse: 'AUTHENTICATED' },
  stand: 'INTENTIONALLY_NON_IDEMPOTENT',
  waarom,
  bewijs: BEWIJS,
  afgetekend: AFGETEKEND
}];

/* Lid en zaak lopen door dezelfde functie in kern/webmaker-publiceren.js; bij
   de zaak staat managerOnly ervoor (routes/zaakweb.js) en draagt de spoorregel
   de naam van wie inlogde. */
const beide = (pad, id, waarom) => [
  daad('POST /api/site/' + pad, 'site.' + id, waarom),
  daad('POST /api/supplier/site/' + pad, 'supplier.site.' + id, waarom)
];

const CONTRACTEN = Object.fromEntries([
  ...beide('publiceer', 'publiceer',
    'publiceer() laat bij een herhaling hetzelfde adres en dezelfde online-stand achter, maar bevriest ' +
    'opnieuw wat er op dat moment in het concept staat (liveOp) en zet `bij` opnieuw.' + SPOOR),
  ...beide('live', 'live',
    'zetLive() brengt naar buiten wat er OP DAT MOMENT in het concept staat. Het lijf is alleen { id }, dus ' +
    'een tweede druk na een tussentijdse bewaring is woordelijk gelijk en toch een tweede publicatie.' + SPOOR),
  ...beide('offline', 'offline',
    'offline() laat bij een herhaling dezelfde stand achter (online: false). Het lijf is alleen { id }: ' +
    'uit, aan en weer uit zijn drie handelingen, en de derde is woordelijk gelijk aan de eerste.' + SPOOR),
  ...beide('plan', 'plan',
    'plan() laat bij een herhaling hetzelfde moment achter. Een planning zetten of intrekken is een ' +
    'besluit over wat er naar buiten gaat, en hoort net als de andere drie in het verslag.' + SPOOR),
  ...beide('herstel', 'herstel',
    'herstellen is zelf een bewaring (kern/webmaker-versies.js): de stand van vlak voor het herstel gaat ' +
    'vooraan de geschiedenis in, en de versie wordt aangewezen met haar plek in die lijst. Hetzelfde lijf ' +
    'wijst bij een tweede oproep dus een ANDERE versie aan; met i: 0 maakt de tweede de eerste ongedaan. ' +
    'Dat is het ontwerp ("wie zich vergist kan weer vooruit"), en het betekent ook dat een dubbeltik hier ' +
    'niet onschuldig is: zie de kop van dit bestand.')
]);

module.exports = { CONTRACTEN };
