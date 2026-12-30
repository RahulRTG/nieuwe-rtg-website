/* De eigenaarsregels: DE BREDE DOMEINEN (deel twee van de tabel).

   Deel een (./tabel.js) draagt de specialistische kamers; die gaan voor, want
   eerste match wint. Hier staan de brede bedrijfs- en ledendomeinen: geld,
   mensen en recht, platform en creatie, en de diensten voor leden.

   TWEE BESTANDEN, EEN VOLGORDE. De lijsten worden achter elkaar geplakt en niet
   apart doorzocht -- een regel hier verhuizen naar deel een verandert dus wel
   degelijk waar dingen terechtkomen. Gesplitst om keuringsregel 13 (10 KB), en
   dat is ook eerlijk: dit zijn twee soorten regels. */
'use strict';

const BREED = [
  /* Geld, handel en groei. */
  /* De commerciele kern hoort bij Financien, net als de pasprijzen: het gaat
     over wat RTG vraagt en waarvoor. `claims` en `sociaalbeleid` staan er
     expliciet bij -- zonder die twee vielen ze terug op "Onderzoek & data", en
     een terugval telt in het Controleregister als dekkingsgat. `sociaalbeleid`
     moet bovendien HIER matchen en niet verderop op `/sociaal`: de sociale
     afdracht is geld, geen klantenservice. */
  [/bank|pay|betaal|factuur|finance|krediet|rekening|wallet|munt|wbw|\/geld|kantoor-geld|\/pin\b|giftcard|pasprijzen|\/balans|\/facturen|\/claims|sociaalbeleid|commerce|commercie|prijsgarantie|(?:api|apps|office|supplier|foundation)\/kosten\b|zaakkosten/, 'financien', 'Financiën'],
  [/marketing|campagne|analytics|\/merk/, 'marketing', 'Marketing'],
  [/\/pr\/|communicatie|persbericht/, 'pr', 'PR & communicatie'],
  [/\/sales|acquisitie|lead/, 'sales', 'Sales'],
  [/supplier\/(?:inkoop|groothandel|keten|vracht)|\/inkoop|\/groothandel|\/vracht/, 'inkoop', 'Inkoop'],
  [/supplier\/(?:verkoop|retail|order|menu|reserver)|\/verkoop|\/mall|\/retail|\/bestellen|\/kassa|\/handel/, 'verkoop', 'Verkoop'],
  [/\/foodcourt|\/spar\b|\/pakket|\/order|\/reserveer|\/reservering|\/verhuur/, 'verkoop', 'Verkoop'],

  /* Mensen, recht en de eigen organisatie. */
  [/staff|personeel|vacature|sollicit|\/werving|\/cv\b|\/werkvloer|\/training|\/werk\.html/, 'hr', 'HR'],
  [/contract|juridisch|paspoort|machtig|privacy|avg|toestemming|inzagekaart|rechtsvorm|\/drm\b/, 'juridisch', 'Juridisch'],
  [/ingenieur|engineering/, 'ingenieurs', 'Ingenieurs'],
  [/\/bedrijf|\/werk-(?:gast|leverancier)\b|\/onderneming|\/concern|\/genootschap|\/verbond\b|\/beraad\b|\/zakelijk|\/metier/, 'support', 'Support team'],
  // de gastenkant van het festival is een ledenoppervlak, dus Klantenservice --
  // en VOOR de regel hieronder, die elk pad met "gast" naar Support stuurt.
  [/\/festival\/gast|festival-gast/, 'klantenservice', 'Klantenservice'],
  [/supplier|partner|\/gast/, 'support', 'Support team'],

  /* Platform, onderzoek en creatie. */
  /* De Experience Plane is gedeelde platformorkestratie: werelden lezen er
     projecties en bieden intents aan, maar geen domein bezit deze voordeur.
     PersonalOS is de persoonlijke compositielaag boven diezelfde Experience
     Plane en krijgt daarom dezelfde expliciete eigenaar bij Intern & IT. */
  [/asset|site|auth|webauthn|rtgid|verify|sleutel|passkeys|\/experience|\/personalo|\/sso|\/account|\/bestanden|\/agenda|\/kantoorpakket|\/werkplek|\/browser|\/code\b|\/scanner|\/veilig\.html|\/rtgcode|\/table\.html|\/state\b|\/klok/, 'intern', 'Intern & IT'],
  /* `/plaats` staat bij zijn naaste buur `/nav`: de plaatslaag (PLAATS.md) is
     net als navigatie, comm en push een gedeelde platformvoorziening waar
     andere domeinen op leunen -- de prikklok, de arrival-pass en de voorspeller
     vragen hem alle drie iets. Hij hoort dus in de Integratiekamer en niet bij
     een van zijn afnemers. */
  [/\/rtgone|\/comm\b|\/gegevens|\/notifications|\/meldingen|\/push|\/stream|\/vertaal|\/translate|\/talen|\/nav\b|\/plaats\b|\/mail\b/, 'integraties', 'Integratiekamer'],
  /* FOUNDATION CONNECT (CONNECT.md), expliciet en niet via de brede regel
     hieronder. Die pakt `rtf` en dekt daarmee wel de gezinsdeur
     (/api/rtf/connect/*) en niet de ledendeur (/api/connect/*) of het scherm --
     de helft van een laag, en precies de vorm waar de kop van tabel-platform.js
     voor waarschuwt: een regel die de routes half pakt, dekt de helft en meldt
     zich niet. Gemeten op 15 september 2026: 26 controlepunten stonden op
     `terugval`, wat test/magnaatwereld.test.js zag als 26 dekkingsgaten.

     De kamer is Onderzoek & data en dat is dezelfde kamer als de terugval --
     maar `toewijzing: 'regel'` in plaats van `'terugval'`, en dat verschil is
     het hele punt van deze tabel: onbekend werk hoort niet stilletjes bij
     Onderzoek te belanden, bekend werk hoort er met een reden. Connect is de
     ontdek- en leerlaag van FoundationOS -- hij leest leerstof en de publieke
     bron van de RTFoundation -- dus hij hoort bij dezelfde kamer als
     `/leerstof` en `/leren` een regel verderop. */
  [/\/api\/connect(?:\/|$)|\/apps\/connect\.html/, 'onderzoek', 'Onderzoek & data'],
  /* Foundation LibraryOS (LIBRARYOS.md) en de Loop Fabric (RTG-LOOP-FABRIC-*.md)
     kwamen met #502 binnen zonder regel en stonden met 60 punten op de terugval.
     LibraryOS is een Foundation-domein (werk, editie, rechten, publicatie), dus
     dezelfde kamer als de regel hieronder; de Loop Fabric leest de eigen werking
     terug als waarneming en bewijs, en zijn telling hangt al achter de meetpoort
     van /metrics. Een andere eigenaar is een besluit, geen terugval. */
  [/\/(?:api\/library|apps\/library\.html)(?:\/|\s|$)|\/api\/loop(?:\/|\s|$)/, 'onderzoek', 'Onderzoek & data'],
  [/foundation|rtf|labfonds|\/lab\b|\/onderzoek|\/onderwijs|\/leerstof|\/leren|\/meet\b|\/metrics|\/voorspel|\/projectie|\/sonde|\/sat\b/, 'onderzoek', 'Onderzoek & data'],
  [/podium|theater|clips|flits|creatief|\/mediaos|\/muziek|\/sport|\/avond|\/uitgaan|\/boeken|\/galerij/, 'creatief', 'Creatief'],

  /* Diensten voor leden en bezoekers. */
  /* \/chauffeur erbij op 22 augustus 2026: de chauffeurs-PDA kwam met #99 mee
     en viel op de TERUGVAL, waardoor de capability-graaf een gat meldde -- een
     scherm zonder kantoor is een functie zonder eigenaar. Hij hoort bij dezelfde
     dienstverlening als ritten en charters. */
  [/salon|member|bericht|dm|ontmoet|vonk|connection|care|zorg|reis|ticket|lucht|hotel|ov|rit|charter|\/chauffeur|\/living-world/, 'klantenservice', 'Klantenservice'],
  [/\/thuis|\/home|\/leven|\/life\b|\/ik\b|\/gemoed|\/gedachten|\/gewoonten|\/doelen|\/notities|\/memo|\/vitaal|\/voeding|\/medicatie|\/medicijnen|\/metingen|\/arrival|\/verblijf|\/booking|\/book\b|\/residentie|\/sociaal|\/samen|\/fluister|\/live\b|\/klets|\/chat\b|\/like\b|\/comment|\/tijdlijn|\/aandacht|\/attenties|\/favoriet|\/dag\b|\/locatie|\/adres|\/annuleer|\/gids\b|\/event\b|\/punten|\/vandaag|\/ice\b|\/rahul|\/ai\b|\/navigatie|\/reizen|\/vertaler|\/(?:onderhoud|wonen|woningdossier)\.html/, 'klantenservice', 'Klantenservice'],
  [/\/cellier|\/cercle|\/concierge|\/zaal|\/entourage|\/garderobe|\/ghost|\/hangar|\/lifestyle|\/horloge|\/uitzicht|\/maison|\/mecenaat|\/pulse|\/rendezvous/, 'klantenservice', 'Klantenservice'],
  [/\/klankwerk|\/camera|\/oog\b|\/media\.html/, 'creatief', 'Creatief'],
  // de organisatiekant van het festival (poort, kassa, dienst): een zaak, net
  // als horeca hieronder. De gastenkant staat hierboven bij Klantenservice.
  [/\/festival/, 'verkoop', 'Verkoop'],
  [/\/horeca|\/mijnmall|\/review|\/splits/, 'verkoop', 'Verkoop'],
  /* DE APP STORE, en hij staat bij Verkoop om dezelfde reden als de Mall
     hierboven: het is een MARKTPLAATS die RTG zelf voert -- uitgeven, keuren,
     kopen, installeren en de bon erbij. Hij kwam met main mee (+50 commits) en
     raakte geen enkele regel, waardoor zestien werkprocessen op de terugval
     vielen en de capability-matrix op 99,9% bleef steken met 52 gaten die
     allemaal DEZELFDE dimensie misten: kantoor. Precies het patroon van de
     chauffeurs-PDA hierboven, maar dan zestien keer -- en dat is de reden dat
     die matrix bestaat: een heel domein dat binnenkomt zonder eigenaar valt
     nergens anders op. */
  [/\/appstore|\/appcel/, 'verkoop', 'Verkoop'],
  [/\/zaakweb|\/leverancier\.html/, 'support', 'Support team'],
  [/\/marechaussee|\/meldkamer/, 'paniekkamer', 'De Paniekkamer'],
  [/\/toestel/, 'hardware', 'RTG Hardwarelab'],
  [/\/nalatenschap/, 'juridisch', 'Juridisch'],
  [/\/aanmeld\b/, 'balie', 'De Ledenbalie'],
  [/\/magnaat\.html|\/rtg\.html|\/logboek/, 'controleregister', 'RTG Controleregister']
];

module.exports = BREED;
