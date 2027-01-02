#!/usr/bin/env node
'use strict';
/* ============================================================================
   DE REFUNDMIGRATIE -- welke lezer van `paid` kan mee naar de tegenboeking?

   WAAR DIT UIT KOMT. De eigenaar heeft besloten dat een terugstorting een
   TEGENBOEKING is en geen wisser: een eenmaal geboekte verkoop is historische
   waarheid, en de terugbetaling is een nieuwe economische gebeurtenis die ernaar
   verwijst, met een eigen datum. Voor BESTELLINGEN is dat op 13 september 2026
   uitgevoerd (kern/fiscaal/omzetposten.js telt twee gebeurtenissen per bon).

   Rides, tickets en boekingen zijn NIET mee, en dat is geen vergeetpost. `paid`
   betekent daar nog "het geld staat bij de zaak", en hun annuleerweg zet die
   vlag op false. Zet je die semantiek om zonder de lezers na te lopen, dan
   verandert er van alles stil: een omzet die niet meer daalt, een uitgave die
   blijft staan, en -- het duurst -- een grendel die aan `paid` hing en nu open
   staat.

   DAT LAATSTE IS GEEN THEORIE: bij de ORDERS hing de grendel op een tweede
   terugstorting aan `paid`, en zonder grendel op `refunded` stuurde dezelfde bon
   twee keer geld terug. Dat verschil moest gelezen worden, niet geraden.

   WAT DIT SCRIPT DOET: het TELT de lezers per collectie en per bestand, en
   VERKLAART ze niet -- elke lezer staat op `onbekend` tot een mens hem indeelt
   (zoals scripts/ritmigratie.js); liever `onbekend` dan een gok.

   DRIE STANDEN, en de derde is geen tussenstand maar een ANDER soort regel:

     om         is meegegaan met de tegenboeking (of hoefde niets te
                wijzigen). Draagt `gedaan`: wat ermee gebeurd is.
     geen-werk  beweegt vanzelf mee, meestal omdat hij ook de status leest en
                een terugstorting op een eindstand zet. Draagt `gedaan`.
     wacht      is INGEDEELD maar zijn collectie is nog niet om. Draagt
                `tedoen`: wat er moet gebeuren op de dag dat zij omgaat. Dit is
                de bak waar rides, tickets en boekingen in horen te belanden --
                een lezer die daar staat is GELEZEN, en dat is precies het
                verschil met `onbekend`.

   DRIE SOORTEN LEZER, en het onderscheid bepaalt het RISICO:

     toont      laat aan een mens zien of er betaald is. Breekt zichtbaar:
                iemand ziet "betaald" bij een teruggestorte bon.
     telt       telt geld op (omzet, uitgaven, meters). Breekt STIL: een
                bedrag dat niet meer daalt valt niemand op.
     grendel    beslist of iets mag (nog een keer betalen, nog een keer
                terugstorten). Breekt het duurst: geld beweegt twee keer.

   Draaien:  npm run refundmigratie        (print)
             npm run refundmigratie:vast   (schrijft REFUNDMIGRATIE.json)
   ============================================================================ */
const fs = require('fs');
const path = require('path');
const { stempel } = require('./lib/stempel');

const WORTEL = path.join(__dirname, '..');
const DOEL = path.join(WORTEL, 'REFUNDMIGRATIE.json');
const VAST = process.argv.includes('--vastleggen');

/* De vier collecties waar `paid` een betaalstand draagt. `orders` staat erbij
   omdat de kaart moet laten zien dat DIE af is -- een migratiekaart die alleen
   het openstaande werk toont, verliest zijn nulpunt. */
const COLLECTIES = ['orders', 'rides', 'tickets', 'boekingen'];

/* HANDGESCHREVEN, EN ALLEEN WAT GELEZEN IS. Wat een regel DOET met `paid` is te
   zien; of hij na de omzetting nog klopt is een oordeel. Elke regel draagt
   daarom een reden. Dit script controleert alleen dat de plek nog bestaat --
   niet dat het oordeel klopt (dezelfde grens als scripts/ritmigratie.js). */
const LEZERS = {
  /* --- orders: OM, op 13 september 2026 --- */
  'server/kern/fiscaal/omzetposten.js': { collectie: 'orders', soort: 'telt', stand: 'om',
    wat: 'welke bestelling en boeking omzet dragen, met de tegenboeking ernaast; de maandboekhouding en de onderneming lezen hier',
    gedaan: 'telt twee gebeurtenissen per bon: de verkoop op paidAt, de terugstorting negatief op refundedAt' },
  'server/kern/fiscaal/rapporten.js': { collectie: 'orders', soort: 'telt', stand: 'om',
    wat: 'de omzet, btw en betaalwijzen van een dag in het Z-rapport',
    gedaan: 'telt twee gebeurtenissen per bon, net als omzetposten.js: de verkoop op paidAt, de terugstorting negatief op refundedAt' },
  'server/kern/afhaalcode-toegang.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'of een bestelling een afhaalcode mag krijgen (open en betaald of aan de balie)',
    gedaan: '`open()` sluit `refunded` zelf uit, dus een teruggestorte bon krijgt geen code, ook al staat `paid` nog' },
  'server/kern/afhaalcode.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'of de kassa bij het uitgeven nog moet afrekenen',
    gedaan: 'de claim toetst eerst `open()` (sluit `refunded` uit) en leest `paid` pas daarna' },
  'server/kern/commercie/commissierekening.js': { collectie: 'orders', soort: 'telt', stand: 'om',
    wat: 'of er commissie op een verkoop staat, en hoeveel daarvan terug moet',
    gedaan: 'vraagt levering en betaling, en rekent bij `refunded` het deel van de commissie terug dat bij het teruggestorte bedrag hoort' },
  'server/routes/supplier/orders/afhandeling.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'de terugstortroute van de zaak',
    gedaan: 'de grendel hangt nu aan `refunded`; hing hij aan `paid`, dan kon dezelfde bon twee keer geld terugsturen' },
  'server/routes/supplier/orders/terugstorten.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'de terugstortroute van de zaak en het weigeren van een betaalde bon',
    gedaan: 'de grendel hangt aan `refunded`; het geld wordt eerst geboekt en pas dan verandert de bon, `paid` blijft staan' },
  'server/routes/supplier/vervoer.js': { collectie: 'rides', soort: 'grendel', stand: 'wacht',
    wat: 'een betaalde rit die de vervoerder weigert: eerst het geld terug, dan de stand',
    tedoen: 'sluit `refunded` al uit, maar zet `paid` nog op false zoals de rest van de ritten; gaan rides om, dan moet `paid` hier blijven staan' },
  'server/kern/lidacties/betalen.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'weigert een tweede betaling van dezelfde bon',
    gedaan: 'de `refunded`-grendel staat nu VOOR die op `paid`, anders leest een teruggestorte bon als "Al betaald"' },
  'server/kern/ervaring/leden/betaalnaloop.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'vraagt na of een onbetaalde bestelling of rit toch is betaald, als het antwoord van RTG Pay wegviel',
    gedaan: 'slaat elke rij met `paid` of `refunded` over; een gestopte rij gaat alleen terug als er een merk van een open betaling op staat' },
  'server/kern/pay/laatbetaald.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'geeft een betaling terug die pas na het annuleren bleek te zijn gelukt',
    gedaan: 'weigert bij `paid` en bij `refunded`; zet `paid` nooit, want er is niets verkocht, en boekt via de ene terugweg met vaste sleutel' },
  'server/kern/commercie/prijsbon.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'laat een prijsmelding alleen toe op een betaalde bon, en houdt het rechtzetten tegen na een terugstorting',
    gedaan: 'leest `paid` en `refunded` samen, met de eindstatussen erbij; een teruggestorte bestelling of boeking geeft geen recht op een verschil' },
  'server/kern/ervaring/leden/annuleren.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'de tweede terugstortweg: het LID annuleert',
    gedaan: 'zet `paid` niet meer op false, anders gaf dezelfde gebeurtenis twee cijfers al naar gelang wie annuleerde' },
  'server/kern/ervaring/leden/ritkosten.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'een rit die te laat is geannuleerd of waar niemand kwam: het lid krijgt terug wat boven de afgesproken kosten ligt',
    gedaan: 'boekt eerst de terugstorting en zet daarna `refunded` met een datum; `paid` blijft staan; staat `refunded` er al, dan is het een herhaling en geen tweede terugstorting' },
  'server/kern/live.js': { collectie: 'orders', soort: 'toont', stand: 'om',
    wat: 'de betaalstand in de live-stand van het lid',
    gedaan: 'leest nu `paid && !refunded`; anders zag het lid "betaald" bij een teruggestorte bon' },
  'server/kern/eten/orderbeeld-legacy.js': { collectie: 'orders', soort: 'toont', stand: 'om',
    wat: 'betaald/openstaand bedrag op het orderbeeld',
    gedaan: 'beide nul bij een terugstorting; een teruggestorte bon is niet betaald en ook niet openstaand' },
  'server/routes/member/zakelijk.js': { collectie: 'orders', soort: 'telt', stand: 'om',
    wat: 'de zakelijke horeca-uitgaven van een lid',
    gedaan: 'sluit `refunded` uit; een teruggestorte bon is geen uitgave meer' },
  'server/kern/kantoor/index.js': { collectie: 'orders', soort: 'telt', stand: 'geen-werk',
    wat: 'omzet in het kantoorbeeld',
    gedaan: 'sloot `terugbetaald` al uit via de status en bewoog vanzelf mee' },
  'server/routes/supplier/backoffice.js': { collectie: 'orders', soort: 'telt', stand: 'geen-werk',
    wat: 'betaalde bestellingen in de backoffice van een zaak',
    gedaan: 'idem: sluit `terugbetaald` al uit via de status' },
  'server/kern/kantoor/metrics.js': { collectie: 'orders', soort: 'telt', stand: 'geen-werk',
    wat: 'lopende bestellingen in de kantoormeters',
    gedaan: 'filtert op status nieuw/in bereiding; een terugstorting zet die op terugbetaald' },
  'server/routes/supplier/pda/vloer.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'trage tafels op de PDA',
    gedaan: 'filtert op status nieuw/in bereiding en beweegt daarom vanzelf mee' },
  'server/routes/office/toegang.js': { collectie: 'orders', soort: 'toont', stand: 'om',
    wat: 'de projectie onder de kantoortijdlijn',
    gedaan: 'stuurt sinds deze ronde `teruggestort`; zonder dat veld KON het scherm de waarheid niet tonen' },

  /* --- orders op een scherm. Ze lezen dezelfde stand en breken ZICHTBAAR, en
         twee ervan braken werkelijk: gevonden door deze kaart, niet door een
         toets. De bundels (app-main.js, leverancier.js) staan er niet bij --
         die zijn de som van deze delen. --- */
  'public/apps/leverancier/leverancier-58.js': { collectie: 'orders', soort: 'telt', stand: 'om',
    wat: '"Ontvangen" op het beginscherm van de ondernemer',
    gedaan: 'telde een teruggestorte bon mee in de ontvangen omzet -- stil, want er stond gewoon een bedrag; leest nu `paid && !refunded`' },
  'public/apps/app-main/app-main-43.js': { collectie: 'orders', soort: 'telt', stand: 'om',
    wat: 'de betaalgeschiedenis van een gratis gebruiker',
    gedaan: 'telde het teruggestorte bedrag bij wat je hebt betaald; er zijn nu drie bakken (betaald, open, teruggestort)' },
  'public/apps/backoffice/backoffice-04.js': { collectie: 'orders', soort: 'toont', stand: 'om',
    wat: 'betaald/onbetaald op de kantoortijdlijn',
    gedaan: 'zei "betaald" naast een status "terugbetaald"; toont nu de derde stand uit `teruggestort`' },
  'public/apps/leverancier/leverancier-59.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de betaalpil en de terugstortknop bij een bon van de zaak',
    gedaan: 'las `refunded` al -- dit is het scherm waar de terugstorting vandaan komt' },
  'public/apps/app-main/app-main-20.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de bestellingen van het lid ter plaatse',
    gedaan: 'filtert status `terugbetaald` weg voordat het `paid` leest' },
  'public/apps/leverancier/leverancier-08.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de bonnen op het keuken- en barscherm',
    gedaan: 'krijgt alleen open bonnen: leverancier-09 filtert `terugbetaald` weg' },
  'public/apps/leverancier/leverancier-03b.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de kolom "betaald" in de bonnenexport',
    gedaan: 'blijft `ja`, en dat is juist: er IS betaald. De kolom `status` ernaast draagt `terugbetaald`' },

  'server/kern/klantenboek.js': { collectie: 'orders', soort: 'telt', stand: 'om',
    wat: 'de omzet per klant in het klantenboek van een zaak, gesorteerd op omzet',
    gedaan: 'telde een teruggestorte bon mee -- stil, en het boek sorteert erop; leest nu `paid && !refunded`' },
  'server/kern/ervaring/leden/spaarpot.js': { collectie: 'orders', soort: 'grendel', stand: 'om',
    wat: 'de poort voor het splitsen van een rekening met vrienden',
    gedaan: 'leunde op `paid === false` na een terugstorting; weigert nu expliciet op `refunded`, anders gingen er betaalverzoeken uit voor geld dat al terug was' },
  'server/archief.js': { collectie: 'orders', soort: 'telt', stand: 'geen-werk',
    wat: 'wat er naar het archief gaat',
    gedaan: 'sluit `terugbetaald` al met zoveel woorden uit naast de betaalstand' },
  'server/kern/tafelticket.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de openstaande rekening aan een tafel',
    gedaan: 'zoekt juist `!o.paid`; een teruggestorte bon valt er vanzelf buiten' },
  'server/kern/lidacties/rekening.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de open rekening van een lid bij een zaak (achteraf betalen)',
    gedaan: 'zoekt `!o.paid`; een teruggestorte bon is niet open en hoort er niet in' },
  'server/routes/supplier/bezorg.js': { collectie: 'orders', soort: 'grendel', stand: 'geen-werk',
    wat: 'welke leveringen een bezorger mag oppakken',
    gedaan: 'de regel eronder sluit status `terugbetaald` uit' },
  'server/routes/supplier/kassa/innen.js': { collectie: 'orders', soort: 'grendel', stand: 'geen-werk',
    wat: 'innen aan de kassa: alleen wat nog niet betaald is',
    gedaan: 'de tak hangt aan `!o.paid`, en die staat bij een teruggestorte bon op true -- er wordt dus niet nogmaals geind' },
  'server/routes/supplier/kassa/tafelticket-afrekenen.js': { collectie: 'orders', soort: 'grendel', stand: 'geen-werk',
    wat: 'afrekenen aan de kassa',
    gedaan: 'schrijft `paid` en leest hem niet als betaalstand' },
  'server/db/tx/rij.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de rij die het transactiegrootboek van een bon bewaart',
    gedaan: 'de KOLOM `paid` is een index; de historie komt terug uit het versleutelde hele object, dus `refunded` reist mee. Let op: die kolom betekent sindsdien "er is betaald" en niet "het geld ligt hier" -- filter er niet op' },
  'server/db/tx/sqliteachter.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de sqlite-kant van datzelfde grootboek',
    gedaan: 'leest `data` terug, niet de kolom' },
  'server/db/tx/pgachter.js': { collectie: 'orders', soort: 'toont', stand: 'geen-werk',
    wat: 'de postgres-kant van datzelfde grootboek',
    gedaan: 'idem: de kolom is een index, de historie zit in `data`' },

  'server/kern/bezorgvolg.js': { collectie: 'orders', soort: 'toont', stand: 'om',
    wat: 'de bezorgstatus die de klant op zijn scherm volgt',
    gedaan: 'liet een teruggestorte bon doorvallen naar "in de keuken" -- `paid` blijft immers staan; een terugstorting is nu een eigen eindtoestand met een eigen zin' },

  /* --- rides en tickets: GELEZEN, maar hun collectie is nog niet om --- */
  'server/kern/lidacties/ritbetalen.js': { collectie: 'rides', soort: 'grendel', stand: 'wacht',
    wat: 'weigert een tweede betaling van dezelfde rit',
    tedoen: 'de `refunded`-grendel staat NA die op `paid` en leunt er uitdrukkelijk op dat annuleren `paid` ' +
      'weer op false zet; gaan ritten om, dan leest een teruggestorte rit als "Al betaald." en moet die ' +
      'volgorde om, precies zoals in kern/lidacties/betalen.js' },
  'server/kern/leverancier/zaak.js': { collectie: 'tickets', soort: 'telt', stand: 'wacht',
    wat: 'de bezette plaatsen per tijdslot, voor de capaciteit van een activiteit',
    tedoen: 'telt `b.paid` plus een reservering van een half uur; gaan tickets om, dan houdt een teruggestort kaartje een plaats bezet die vrij is' },
  'server/kern/ghost-uitloop.js': { collectie: 'tickets', soort: 'telt', stand: 'wacht',
    wat: 'verkochte kaartjes per tijdslot, voor de drukte-uitloop op een knooppunt',
    tedoen: '`b.paid` zonder `refunded` ernaast; gaan tickets om, dan blijft een teruggestort kaartje ' +
      'publiek op straat zetten dat er niet is' },
  'server/routes/supplier/tickets-verkoop.js': { collectie: 'tickets', soort: 'grendel', stand: 'wacht',
    wat: 'de deurverkoop: een herhaling met dezelfde sleutel neemt de vastgehouden plek (`!t.paid`)',
    tedoen: 'leest `paid` alleen om een eigen, nog onbetaalde vasthouding terug te vinden; gaan tickets om, ' +
      'dan mag een teruggestort kaartje (paid, refunded) daar nooit voor een open vasthouding doorgaan' },
  'server/routes/member/kopen/tickets.js': { collectie: ['tickets', 'rides'], soort: 'grendel', stand: 'wacht',
    wat: 'de eigen kaartjes van een lid, de betaalstand van de transferrit, en de grendel op een transfer zonder betaald ticket',
    tedoen: 'drie plekken: de lijst en de grendel sluiten `refunded` niet uit, en de transferrit toont ' +
      'zijn betaalstand door -- alle drie gaan mee met hun eigen collectie' },
  'server/kern/tickettoegang.js': { collectie: ['tickets', 'boekingen'], soort: 'grendel', stand: 'geen-werk',
    wat: 'of een ticket een entreecode krijgt en of de deur hem binnenlaat',
    gedaan: 'sluit `refunded` en geweigerd/geannuleerd VOOR `paid` uit, dus een teruggestort ticket opent niets' },
  'server/kern/lidacties/boekingen.js': { collectie: 'boekingen', soort: 'grendel', stand: 'wacht',
    wat: 'rondt een boekingsbetaling af via de bestaande claim en controleert daarna de actuele betaalstand',
    tedoen: 'de betaalclaim beslist nu eerst over paid; bij omzetting van boekingen moeten claim, herhaling en de controle op betaald.paid een teruggestorte boeking blijven weigeren' },
  'server/kern/vakwerk/boekingsclaim.js': { collectie: 'boekingen', soort: 'grendel', stand: 'wacht',
    wat: 'bepaalt of een boeking al betaald is en of haar betaalclaim herhaald kan worden',
    tedoen: 'de paid-tak staat voor refunded en de eindstatus; bij omzetting moet een teruggestorte boeking voor die herhaling worden uitgesloten' },
  'server/kern/ervaring/leden/boeking-annuleren.js': { collectie: 'boekingen', soort: 'grendel', stand: 'wacht',
    wat: 'bepaalt of de annulering geld terug moet geven en wacht op de bevestigde terugontvangst',
    tedoen: 'zet paid na bevestigde terugbetaling nog op false; omzetting vereist een eigen refunded-grendel voor de terugweg, met behoud van claim en ontvangstcontrole' },
  'server/kern/slotannulering.js': { collectie: 'boekingen', soort: 'grendel', stand: 'wacht',
    wat: 'de organisator zegt een tijdslot af: telt wat er betaald is, geeft elk kaartje terug via boeking-annuleren en de transferrit via dezelfde terugweg',
    tedoen: 'zet `paid` van de transferrit na de terugbetaling nog op false, zoals de weigering door de vervoerder; gaat mee als rides om gaan' },
  'server/kern/reisoverzicht.js': { collectie: 'boekingen', soort: 'toont', stand: 'wacht',
    wat: 'toont het betaalde bedrag van de eigen boekingen in het reisoverzicht',
    tedoen: 'leest paid zonder refunded; na omzetting mag een teruggestorte boeking niet als nog betaald worden getoond' },
  'server/kern/lidacties/betaalbron.js': { collectie: ['orders', 'rides', 'boekingen'], soort: 'grendel', stand: 'om',
    wat: 'de afdruk van de rij bij een betaling (deel van afrekenen.js): `paid` en `refunded` staan er allebei in',
    gedaan: 'vergelijkt de hele afdruk, dus een rij die intussen is betaald of teruggestort is nooit dezelfde verkoop' },
  'server/kern/lidacties/afrekenen.js': { collectie: ['orders', 'rides', 'boekingen'], soort: 'grendel', stand: 'om',
    wat: 'past uitsluitend het bij de betaalontvangst behorende afhandelplan toe',
    gedaan: 'sluit refunded en geweigerd/geannuleerd/terugbetaald uit voordat paid wordt gelezen; controleert daarnaast klant, zaak, bron en ontvangen bedragen' },
  'server/kern/lidacties/factuur.js': { collectie: 'boekingen', soort: 'grendel', stand: 'geen-werk',
    wat: 'herstelt de factuur bij een bevestigde boekingsbetaling zonder opnieuw te innen',
    gedaan: 'paid alleen volstaat niet: de bevestigde Pay-ontvangst, het afhandelplan, beide betaalbedragen en dezelfde claimpoging moeten overeenkomen; annuleren verwijdert de betaalmarkers' },
  'server/kern/lidacties/kosteloze-boeking.js': { collectie: 'boekingen', soort: 'grendel', stand: 'geen-werk',
    wat: 'controleert uitsluitend de nulbedragovergang van een kosteloze boeking',
    gedaan: 'eist nul voor alle geldcomponenten, de exacte claim en het exacte plan, zonder geldboeking of factuur; paid is alleen de afsluiting van die kosteloze overgang' },
  'server/kern/pay/zaakbetaling.js': { collectie: 'orders', soort: 'grendel', stand: 'geen-werk',
    wat: 'detecteert een onzekere historische rekeningontvangst zonder afhandelplan',
    gedaan: 'paid voorkomt reconstructie van al betaalde historische orders; refunded orders blijven historisch betaald en worden niet opnieuw geind. De nabijgelegen payBoekingen zijn het Pay-grootboek, niet de collectie boekingen' },
  'server/routes/supplier/charter/reis.js': { collectie: 'boekingen', soort: 'grendel', stand: 'wacht',
    wat: 'een charterreis starten kan pas na betaling',
    tedoen: 'sluit `refunded` niet uit; na de omzetting kan een teruggestorte reis alsnog starten' },
  'server/routes/supplier/verhuur/rit.js': { collectie: 'boekingen', soort: 'grendel', stand: 'wacht',
    wat: 'een huurrit starten kan pas na betaling',
    tedoen: 'idem als de charterreis hierboven' },
  'server/kern/zaakcommand/signalen.js': { collectie: ['orders', 'rides', 'boekingen'], soort: 'telt', stand: 'geen-werk',
    wat: 'de openstaande signalen van een zaak: onaangeroerde bon, rit zonder chauffeur, boeking zonder antwoord',
    gedaan: 'alle drie de regels toetsen ook de status, en een terugstorting zet die op een eindstand' },

  /* --- boekingen en tickets, ingedeeld op 18 oktober 2026. Gelezen tegen de
         enige terugstortweg die deze collectie vandaag kent: het lid annuleert
         (kern/ervaring/leden/annuleren.js), en die zet `paid = false` EN de
         status op `geweigerd`. Een lezer die die status al uitsluit, beweegt dus
         vanzelf mee; een lezer die alleen op `paid` leunt, wacht. --- */
  'server/kern/onderneming/klussen.js': { collectie: 'boekingen', soort: 'toont', stand: 'geen-werk',
    wat: 'het stadium van een klus ("klaar" zodra boeking of factuur betaald is)',
    gedaan: 'leest `paid` pas als de status `afgerond` is; annuleren weigert een afgeronde boeking en zet een teruggestorte op `geweigerd`, dus die komt hier nooit' },
  'server/kern/reiswereld-bronnen-partner.js': { collectie: ['tickets', 'boekingen'], soort: 'toont', stand: 'geen-werk',
    wat: 'de afspraken en activiteiten van een partner in de reiswereld',
    gedaan: 'sluit `geannuleerd`, `geweigerd` en `terugbetaald` uit naast `paid`; een terugstorting valt er via de status buiten' },
  'server/kern/vakwerk/index.js': { collectie: 'boekingen', soort: 'telt', stand: 'wacht',
    wat: 'omzet per dienst en de omzet-KPI\'s (vandaag, week, maand) van een vakzaak, plus de betaalstand op het werkbeeld',
    tedoen: '`echt` sluit alleen `wacht-op-betaling` uit, dus een geannuleerde boeking (`geweigerd`) zit erin en telt ' +
      'nu alleen niet omdat `paid` op false gaat. Gaan boekingen om, dan blijft een teruggestorte boeking in de omzet ' +
      'staan -- de stille soort -- en moet hier `!b.refunded` (of een tegenboeking) bij' },
  'server/routes/member/voertuigen/charter.js': { collectie: 'boekingen', soort: 'grendel', stand: 'geen-werk',
    wat: 'of een boot in een periode bezet is, en de eigen charters van een lid',
    gedaan: 'beide regels sluiten `geweigerd` uit (CHARTER_KLAAR en de filter van /api/charter/mijn); een teruggestorte charter houdt geen boot bezet' },
  'server/routes/member/voertuigen/huur.js': { collectie: 'boekingen', soort: 'grendel', stand: 'geen-werk',
    wat: 'of een auto in een periode verhuurd is, en de eigen huur van een lid',
    gedaan: 'idem als de charter: HUUR_KLAAR en /api/huur/mijn sluiten `geweigerd` uit' },
  'server/routes/supplier/charter/vloot.js': { collectie: 'boekingen', soort: 'toont', stand: 'wacht',
    wat: 'het charteroverzicht van de verhuurder (lopend, of vandaag afgerond)',
    tedoen: 'een geweigerde charter van VANDAAG (`finishedAt || at`) valt door de tweede tak heen en wordt nu alleen ' +
      'door `paid` tegengehouden; gaan boekingen om, dan staat een teruggestorte charter van vandaag in het overzicht' },
  'server/routes/supplier/verhuur/vloot.js': { collectie: 'boekingen', soort: 'toont', stand: 'wacht',
    wat: 'het huuroverzicht van de verhuurder (lopend, of vandaag afgerond)',
    tedoen: 'idem als het charteroverzicht hierboven' },
  'server/routes/supplier/tickets-dicht.js': { collectie: ['tickets', 'boekingen'], soort: 'telt', stand: 'geen-werk',
    wat: 'de verkochte kaartjes van een dag die een sluiting raakt',
    gedaan: 'sluit `geannuleerd`, `geweigerd` en `terugbetaald` uit naast `paid`' },
  'server/routes/supplier/tickets.js': { collectie: ['tickets', 'boekingen'], soort: 'telt', stand: 'geen-werk',
    wat: 'verkochte plaatsen per tijdslot op het ticketscherm van de zaak',
    gedaan: 'filtert op de uitkomst van ticketsVoorSlot() (kern/leverancier/zaak.js), en die sluit `geweigerd` al uit' },
  'public/apps/app-main/app-main-21.js': { collectie: 'boekingen', soort: 'toont', stand: 'geen-werk',
    wat: 'de betaalknop bij de eigen afspraken van een lid',
    gedaan: 'de lijst sluit `afgerond` en `geweigerd` uit voordat hij `paid` leest' },

  /* --- het reisoverzicht, ingedeeld op 22 december 2026. De meter wijst dit
         bestand lexicaal toe aan orders EN boekingen, en `orders` is daar zijn
         bovengrens: de `orders` in hetzelfde venster zijn VLUCHTORDERS
         (kern.lucht.mijnOrders, de collectie `luchthaven`) en niet
         db.data.orders. Een vluchtorder draagt geen betaalstand -- in de
         oefenversie wordt niets afgerekend, en de vluchtregels zeggen dan ook
         vast `betaald: 0` (kern/reisoverzicht-vlucht.js). De ene `.paid` in dit
         bestand komt uit boekingenVanKlant(): de eigen boekingen van het lid,
         en daar zitten de tickets bij (een boeking met kind `ticket`). Vandaar
         twee collecties en geen bestelling.

         Gelezen tegen dezelfde terugstortweg als het blok hierboven en langs
         dezelfde regel ingedeeld: deze lezer sluit `geweigerd` NIET uit -- een
         nee blijft er met opzet staan -- dus hij leunt alleen op `paid` en
         wacht. Hij toont het bedrag per regel EN telt het op boven de reis;
         hij staat op de soort die stil breekt. --- */
  'server/kern/reisoverzicht.js': { collectie: ['tickets', 'boekingen'], soort: 'telt', stand: 'wacht',
    wat: 'wat het lid per ticket of boeking van een reis al betaald heeft, en de som "betaald" boven de hele reis',
    tedoen: 'leest `b.paid` zonder `refunded` ernaast, en een `geweigerd`e boeking blijft in het overzicht staan tot er ' +
      'iets voor in de plaats is (WEG sluit `terugbetaald` uit, niet `geweigerd`). Een geannuleerde boeking toont nu ' +
      'alleen 0 omdat annuleren `paid` wist; gaan tickets of boekingen om, dan staat het teruggestorte bedrag als ' +
      'betaald op de regel EN in de som van de reis -- de stille soort -- en moet hier `!b.refunded` bij (of de ' +
      'annulering zet de status dan op `terugbetaald`, zoals bij orders: die valt via WEG al weg)' }
};

/* Plekken die `paid` noemen zonder er een betaalstand uit te lezen. Ze staan
   hier zodat de telling klopt en niemand ze aanziet voor werk. */
const GEEN_LEZER = {
  'public/apps/app-main/app-main-230.js': 'toont "Goedkoper gezien?" alleen op een betaalde bon zonder teruggave; het leest `refunded` al mee en rekent niets',
  'server/kern/mall/bestellingen.js': 'de mall heeft een eigen bestelwereld met een eigen betaalstand; niet db.data.orders',
  'server/kern/mall/bestelbronnen.js': 'toont `ride.paid` van een rit in het Mall-overzicht, alleen lezen; een rit wist zijn betaalstand bij teruggave, dus "betaald" klopt hier vanzelf',
  'public/apps/app-main/app-main-48.js': 'leest `delen[].paid` van een GESPLITSTE rekening (/splitsen/mijn) -- een eigen betaalstand, geen bestelling',
  'public/apps/app-main/app-main-34b.js': 'leest `ride.paid`; ritten wissen hun betaalstand nog en gaan met hun eigen kaart om (het Onderweg-paneel verhuisde op 29 september uit app-main-34.js)',
  /* De zorgwereld heeft een EIGEN collectie (`careBoekingen` en
     `carePakketBoekingen`) met een eigen betaalstand, net als de mall hierboven.
     Ze vallen in de telling omdat `Boeking` in de naam staat, niet omdat ze
     db.data.boekingen lezen. Er bestaat voor die collectie ook geen
     terugstortweg (annuleren.js kent order, ride en boeking). */
  'server/kern/care/leden.js': 'leest `careBoekingen[].paid` en `carePakketBoekingen[].paid` -- de eigen collecties van de zorgwereld, niet db.data.boekingen',
  'server/kern/care/betaaltijd.js': 'leest `careBoekingen[].paid` van een open afspraak om een verlopen tijdslot vrij te geven -- de eigen collectie van de zorgwereld, niet db.data.boekingen',
  'server/kern/care/pakketbetaal.js': 'leest en zet `carePakketBoekingen[].paid` en `careBoekingen[].paid` -- de eigen collecties van de zorgwereld, niet db.data.boekingen',
  'server/kern/care/zaak.js': 'idem: de zorgagenda van de zaak leest `careBoekingen`, een eigen collectie zonder terugstortweg',
  'public/apps/app-main/app-main-13.js': 'toont de betaalstand van de eigen zorgafspraken (`/care/mijn`, careBoekingen), geen db.data.boekingen',
  'public/apps/foundation/zorg-hulp-weergave.js': 'toont de betaalstand van een zorgafspraak uit careBoekingen, geen db.data.boekingen',
  'public/apps/app-main/app-main-45.js': '`app.paid` is een vertaalsleutel (T(\'app.paid\', \'Betaald\')), geen veld'
};

/* STAM EN GEEN NAAM. De collectie van een bestand werd eerst gezocht op de naam
   zelf (`\borders\b`), en dat miste precies de twee vormen die het vaakst
   voorkomen: het enkelvoud (`order.paid`) en een hulpfunctie (`ordersVanZaak`,
   waar geen woordgrens achter `orders` staat). Twee verklaarde lezers vielen
   daardoor buiten de telling en werden gemeld als VERDWENEN -- een kaart die
   zijn eigen werk kwijtraakt. Nu wordt de STAM gezocht aan het begin van een
   woord, dus `order`, `orders`, `orderMetRef` en `Order` tellen alle vier. */
const STAM = { orders: 'order', rides: 'ride', tickets: 'ticket', boekingen: 'boeking' };

/* `'payout.paid'` is de naam van een GEBEURTENIS bij de betaalprovider en geen
   veld van ons. Deze filter haalt vandaag NUL rijen weg -- de twee
   webhookbestanden die hem noemen, vallen toch al af omdat ze geen enkele
   collectie noemen. Hij staat er omdat dat een toevalligheid is: zodra een
   webhookbestand ook maar een bestelling aanraakt, telt `'payout.paid'` mee als
   lezer en staat er werk in de kaart dat niet bestaat. Gemeten met de filter
   uit: dezelfde 60 rijen. */
const GEEN_VELD = /payout\.paid/;

/* De schermen lezen dezelfde betaalstand en breken ZICHTBAAR: een lid dat
   "betaald" ziet staan bij een teruggestorte bon. Ze staan er daarom bij, met
   hun laag erbij -- het werk is een ander soort werk (een scherm leest wat de
   server stuurt), maar een kaart die ze weglaat, telt het werk te laag. En te
   laag tellen is bij een migratiekaart de gevaarlijke kant. */
const BOMEN = [{ map: 'server', laag: 'server' }, { map: 'public', laag: 'scherm' }];

/* DE BUNDELS TELLEN NIET MEE. `public/apps/app-main.js` is de aaneengeplakte som
   van `public/apps/app-main/*.js` (scripts/bundel.js), dus elke lezer stond er
   twee keer in: een keer als deel en een keer als bundel. Dat maakt de kaart
   niet alleen te groot -- het maakt hem ONEERLIJK, want het werk lijkt dubbel
   zo groot als het is. De lijst komt uit de bundelaar zelf en niet uit een
   tweede lijst hier: wie er een bundel bij maakt, hoeft hier niets te doen. */
const BUNDELPADEN = Object.keys(require('./bundel').bundels);
const BUNDELS = new Set(BUNDELPADEN.flatMap(b => [
  'public/' + b,
  'public/dist/min/' + b
]));

/* HOE SCHERP IS DE TOEWIJZING? Twee leesbreedtes, en de smalste die iets vindt
   wint. Een VENSTER van vijftien regels rond de treffer vindt meestal de plek
   waar de variabele vandaan komt (`ordersVanZaak(...)` staat zelden dertig
   regels verderop); gemeten zakt dat van 2,08 naar 1,60 collecties per bestand.
   Maar bij zes bestanden vindt het venster NIETS, en een bestand zonder
   collectie valt uit de kaart -- precies de faalvorm die deze meter net heeft
   gehad. Daarom valt hij terug op het hele bestand, en draagt elke rij WELKE
   leesbreedte hem heeft toegewezen: `venster` is scherp, `bestand` is ruim.

   EN HET VELD HEET MET OPZET NIET `bereik`. Die naam draagt in de
   bewijsregisters al drie relaties (scripts/lib/bewijsvelden.js: WACHT wat een
   wachter raakt, CLAIM waarover een oordeel geldt, BEVOEGDHEID wat een rol mag)
   en die twee eerste zijn elkaars tegendeel. Dit veld draagt geen van die drie:
   het zegt hoe VER de meter keek om een collectie toe te wijzen, en dat is de
   breedte van de waarneming en niet de reikwijdte van een oordeel. Een vierde
   betekenis eronder schuiven maakt de botsing groter in plaats van kleiner --
   CLAUDE.md: een nieuw kernbegrip op een bezette naam hernoemt eerst of wijkt
   uit. `leesbreedte` is gemeten vrij in alle registers. */
const VENSTER = 15;

function collectiesVan(regels, hit) {
  const uit = new Set();
  for (const i of hit) {
    const v = regels.slice(Math.max(0, i - VENSTER), i + VENSTER + 1).join('\n');
    for (const c of COLLECTIES) if (new RegExp('\\b' + STAM[c], 'i').test(v)) uit.add(c);
  }
  if (uit.size) return { collecties: [...uit], leesbreedte: 'venster' };
  const heel = regels.join('\n');
  return { collecties: COLLECTIES.filter(c => new RegExp('\\b' + STAM[c], 'i').test(heel)), leesbreedte: 'bestand' };
}

function bestandenMetPaid() {
  const uit = new Map();
  function loop(map, laag) {
    for (const naam of fs.readdirSync(map)) {
      /* `dist` is BOUWUITVOER en geen bron: de geminificeerde kopie van elk
         serveerbaar script, buiten git gehouden en door scripts/build.js zelf
         overgeslagen. Wie hem meetelt, krijgt elke lezer een tweede keer in de
         kaart -- en dan hangt de uitslag ervan af of iemand toevallig de build
         heeft gedraaid. Dat is precies wat een meting niet mag doen. */
      if (naam === 'node_modules' || naam === 'data' || naam === 'dist') continue;
      const p = path.join(map, naam);
      const st = fs.statSync(p);
      if (st.isDirectory()) { loop(p, laag); continue; }
      if (!naam.endsWith('.js')) continue;
      const regels = fs.readFileSync(p, 'utf8').split('\n');
      const hit = regels.map((r, i) => i)
        .filter(i => /\.paid\b/.test(regels[i]) && !/paidAt/.test(regels[i]) && !GEEN_VELD.test(regels[i]));
      if (!hit.length) continue;
      const rel = path.relative(WORTEL, p).replace(/\\/g, '/');
      if (rel.startsWith('public/dist/min/')) continue;
      if (BUNDELS.has(rel)) continue;
      const c = collectiesVan(regels, hit);
      if (!c.collecties.length) continue;
      uit.set(rel, { treffers: hit.length, collecties: c.collecties, leesbreedte: c.leesbreedte, laag });
    }
  }
  for (const b of BOMEN) loop(path.join(WORTEL, b.map), b.laag);
  return uit;
}

function meet() {
  const gevonden = bestandenMetPaid();
  const rijen = [], onbekend = [], verdwenen = [];
  for (const [rel, info] of gevonden) {
    if (GEEN_LEZER[rel]) continue;
    const l = LEZERS[rel];
    const kop = { bestand: rel, treffers: info.treffers, laag: info.laag, leesbreedte: info.leesbreedte };
    if (!l) { onbekend.push(Object.assign(kop, { collecties: info.collecties })); continue; }
    rijen.push(Object.assign(kop, l));
  }
  for (const rel of Object.keys(LEZERS)) if (!gevonden.has(rel)) verdwenen.push(rel);

  const leeg = () => ({ verklaard: 0, onbekend: 0, om: 0, geenWerk: 0, wacht: 0, scherm: 0 });
  const perCollectie = {};
  for (const c of COLLECTIES) perCollectie[c] = leeg();
  /* EEN LEZER KAN ER MEER DAN EEN RAKEN. kern/zaakcommand/signalen.js leest
     bestellingen, ritten EN boekingen in drie regels onder elkaar. Hem bij een
     van de drie zetten zou hem bij de andere twee laten verdwijnen, en dat is
     precies hoe een migratie een lezer overslaat. */
  for (const r of rijen) for (const c of [].concat(r.collectie)) {
    const p = perCollectie[c]; if (!p) continue;
    p.verklaard++;
    if (r.stand === 'om') p.om++;
    if (r.stand === 'geen-werk') p.geenWerk++;
    if (r.stand === 'wacht') p.wacht++;
    if (r.laag === 'scherm') p.scherm++;
  }
  for (const o of onbekend) for (const c of o.collecties) {
    if (!perCollectie[c]) continue;
    perCollectie[c].onbekend++;
    if (o.laag === 'scherm') perCollectie[c].scherm++;
  }

  const alle = rijen.concat(onbekend);
  return {
    stempel: stempel(),
    soort: 'meting',
    uitleg: 'Welke lezer van een betaalstand (`paid`) kan mee naar de tegenboeking. Orders zijn om; ' +
      'rides, tickets en boekingen niet. Dit telt de lezers en wijst ze aan; het VERKLAART ze niet -- ' +
      'een lezer staat op onbekend tot iemand hem met de hand heeft ingedeeld.',
    grens: 'De toewijzing van een bestand aan een collectie is lexicaal en dus een BOVENgrens: een bestand ' +
      'dat twee collecties noemt, staat bij allebei. Elke rij draagt daarom zijn `leesbreedte` -- `venster` is ' +
      'toegewezen uit vijftien regels rond de treffer en is scherp, `bestand` uit het hele bestand en is ruim. ' +
      'Het zegt ook niets over of een verklaring KLOPT -- alleen dat de plek nog bestaat. En het ziet geen ' +
      'lezer die de betaalstand via een hulpfunctie leest zonder `.paid` te noemen; dat is een ONDERgrens ' +
      'die naast de bovengrens staat en er niet tegen wegvalt.',
    perCollectie, verklaard: rijen, onbekend, verdwenen,
    telling: {
      bestanden: gevonden.size, verklaard: rijen.length, onbekend: onbekend.length, verdwenen: verdwenen.length,
      server: alle.filter(r => r.laag === 'server').length, scherm: alle.filter(r => r.laag === 'scherm').length,
      scherp: alle.filter(r => r.leesbreedte === 'venster').length, ruim: alle.filter(r => r.leesbreedte === 'bestand').length
    }
  };
}

function druk(u) {
  console.log('\nDE REFUNDMIGRATIE -- ' + u.telling.bestanden + ' bestanden met een betaalstand, ' +
    u.telling.verklaard + ' verklaard, ' + u.telling.onbekend + ' onbekend');
  console.log('  ' + u.telling.server + ' op de server, ' + u.telling.scherm + ' op een scherm  |  ' +
    u.telling.scherp + ' scherp toegewezen (venster), ' + u.telling.ruim + ' ruim (heel bestand)\n');
  console.log('  collectie    verklaard  om  geen-werk  wacht  onbekend   scherm');
  for (const [c, p] of Object.entries(u.perCollectie))
    console.log('  ' + c.padEnd(12) + String(p.verklaard).padStart(6) + String(p.om).padStart(5) +
      String(p.geenWerk).padStart(10) + String(p.wacht).padStart(7) +
      String(p.onbekend).padStart(10) + String(p.scherm).padStart(9));
  if (u.verdwenen.length) console.log('\n  LET OP -- verklaard maar niet meer gevonden: ' + u.verdwenen.join(', '));
  console.log('\n  nog te verklaren:');
  for (const o of u.onbekend.slice(0, 40))
    console.log('    ' + o.bestand + '  (' + o.treffers + 'x, ' + o.collecties.join('/') +
      (o.leesbreedte === 'bestand' ? ', ruim' : '') + ')');
  if (u.onbekend.length > 40) console.log('    ... en nog ' + (u.onbekend.length - 40));
  console.log('\n  ' + u.grens + '\n');
}

module.exports = { meet, DOEL, LEZERS, GEEN_LEZER, COLLECTIES };

if (require.main !== module) return;
const u = meet();
druk(u);
if (VAST) { fs.writeFileSync(DOEL, JSON.stringify(u, null, 1) + '\n'); console.log('geschreven: REFUNDMIGRATIE.json'); }
