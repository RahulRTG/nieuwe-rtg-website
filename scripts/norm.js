#!/usr/bin/env node
/* ============================================================================
   DE NORM -- een ratel, geen rapportcijfer.

   Het probleem met een kwaliteitsronde is dat hij verdampt. Je haalt de lat,
   je gaat verder, en een half jaar later is de helft weer weggezakt zonder dat
   iemand een beslissing heeft genomen. Niemand heeft het stukgemaakt; het is
   gewoon gebeurd.

   Dit script maakt daar een grens van. In NORM.json staat waar de code NU
   staat. Bij elke draai wordt de huidige stand daarmee vergeleken:

     - slechter dan de norm -> de poort gaat dicht (exit 1)
     - beter dan de norm    -> geen fout, maar wel de melding dat de norm
                               strakker gezet kan worden

   De norm kan dus alleen omlaag (strenger). Dat is de hele truc: wat een keer
   goed is, kan niet meer stilletjes slechter worden. `--vastleggen` schrijft de
   verbetering weg, en weigert een verslechtering vast te leggen -- wie de lat
   toch wil verlagen moet NORM.json met de hand wijzigen, en dan staat het als
   bewuste keuze in de git-historie in plaats van als sluipende erosie.

   WAAROM DIT ER IS EN NIET ALLEEN DE SUITE

   De slotsuite meet en meldt. Hij zakt op wat STUK is, maar niet op wat is
   WEGGEZAKT: gaat de dekking van 60% naar 51%, dan blijft alles groen en staat
   het als "kan beter" in een lijst van 127 punten die niemand meer leest. Deze
   ratel is precies dat verschil.

   Draai:  node scripts/norm.js
           node scripts/norm.js --vastleggen
   ========================================================================== */
'use strict';

/* Hoeveel verschillende ROUTES staan er in deze stand? De crashproef schrijft
   een rij per (route x crashgrens); voor een blokkade is de route de eenheid
   van het werk en de rij niet. Zie de leeswijzer bij de crashproef-meters. */
function routesInStand(j, stand) {
  const uit = new Set();
  for (const r of (j.per || [])) if (r.stand === stand) uit.add(r.methode + ' ' + r.pad);
  return uit.size;
}
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { zonderCommentaar } = require('./lib/bron');
const { vuileRegisters } = require('./lib/paspoort');

const WORTEL = path.join(__dirname, '..');
const NORMBESTAND = path.join(WORTEL, 'NORM.json');
/* Wat NORM.json NIET aantoont, als veld in het register zelf. De meetleer
   (scripts/meetleer.js) telde dit bestand als blind: het droeg geen enkele
   regel over zijn eigen grens, terwijl het de lat van het hele huis is. */
const NORM_GRENS = 'Een ratel over AANTALLEN, geen oordeel over gedrag: dat een meter op de norm staat, zegt dat ' +
  'het getal niet slechter werd dan bij de vorige --vastleggen, niet dat het onderliggende risico klein is of ' +
  'dat de meter zelf nog hetzelfde meet (daarvoor: test/meterijk.test.js en de ijking per meter). Een meter ' +
  'die hier niet staat, wordt door niets vastgehouden (metingenZonderRatel); een verlaging met de hand heeft ' +
  'een notitie nodig (scripts/normverval.js). Zegt niets over routedekking, ketens of documentwaarheid.';

/* Elke meter met de richting waarin hij mag bewegen. `omlaag` betekent: een
   lager getal is beter (minder ongedekte endpoints). `omhoog`: hoger is beter. */
const METERS = [
  /* De ratel op regel 10 zelf. check.js regel 35 eist dat ELKE meter in de
     registratie van test/meterijk.test.js staat; deze meter telt hoeveel er
     daar met alleen een REDEN staan in plaats van een proef. Dat is het
     eerlijke gat: meters die we niet hebben zien uitslaan. Hij mag alleen
     omlaag, dus het gat kan niet groeien en wordt over de tijd kleiner. */
  { sleutel: 'metersOngeijkt', richting: 'omlaag', wat: 'meters met alleen een reden, zonder proef die ze laat uitslaan' },
  { sleutel: 'endpointsZonderTest', richting: 'omlaag', wat: 'endpoints die in geen enkele test voorkomen' },
  { sleutel: 'dekkingPct', richting: 'omhoog', wat: 'percentage endpoints dat in een test voorkomt' },
  /* De 100%-richting: bewijs mag alleen groeien en schuld mag alleen krimpen.
     Niet als ambitie maar als tand -- een gezakte cel of een gegroeide post
     gaat vanaf nu langs een mens met een reden in NORM.json. */
  { sleutel: 'bewijsCellenBewezen', richting: 'omhoog', wat: 'cellen (route x schakel) in de bewijsmatrix met bewijs' },
  { sleutel: 'bewijsAchterstand', richting: 'omlaag', wat: 'openstaande bewijsschuld (meetwerk + instrument; de grens telt niet mee)' },
  { sleutel: 'keuringStuk', richting: 'omlaag', wat: 'bevindingen van de keuring met soort "stuk"' },
  { sleutel: 'keuringScheef', richting: 'omlaag', wat: 'bevindingen van de keuring met soort "scheef"' },
  /* keuringBeter WAS EEN GEBLENDE TELLER, en daarmee de enige meter in deze
     lijst die niet kon ratelen. Hij telde drie onvergelijkbare dingen bij
     elkaar op: bestanden die vlak onder de 10 kB-grens zitten, functienamen
     die in meer dan twee kernmodules voorkomen, en domeinen met endpoints
     zonder toets. Dat getal loopt op zodra je een legitiem bestand toevoegt,
     en -- erger -- een daling in de ene groep maskeerde een stijging in de
     andere. Precies zo dook de dubbeling van teVaak() onder in het totaal.

     Drie losse meters is niet losser maar STRAKKER: elke groep moet nu op
     zichzelf de goede kant op, en verrekenen kan niet meer. Voor de eerlijkheid:
     de som stond op 126 toen de norm werd vastgelegd en staat nu op 130, dus
     over die vier is geen ratel meer die klaagt. Ze zijn ontstaan door bestanden
     toe te voegen, niet door iets te laten verslechteren; de enige inhoudelijke
     van de vijf (teVaak in drie kernmodules) is opgelost. */
  { sleutel: 'keuringOmvang', richting: 'omlaag', wat: 'bestanden die vlak onder de 10 kB-grens zitten' },
  /* DE TAND DIE ER NOOIT WAS. De omvangregel in scripts/keuring.js meldde
     alleen bestanden VLAK ONDER de grens, en alles erboven viel stilzwijgend
     buiten de keuring -- server/server.js van 212 kB voorop. Er was dus een
     meter voor de bijna-overtreders en geen voor de overtreders.

     Apart van keuringOmvang en niet erbij opgeteld: dan zou een bestand dat
     over de grens gaat kunnen wegvallen tegen een bestand dat er net onder
     duikt, en dat is precies de verrekening waar de drie losse keuringmeters
     hierboven al een keer voor zijn gesplitst. */
  { sleutel: 'keuringTeGroot', richting: 'omlaag', wat: 'servermodules die ECHT over de 10 kB-grens zijn' },
  { sleutel: 'keuringDubbeling', richting: 'omlaag', wat: 'functienamen die in meer dan twee kernmodules staan' },
  { sleutel: 'keuringDekkingAdvies', richting: 'omlaag', wat: 'domeinen met endpoints zonder toets' },
  { sleutel: 'dependencies', richting: 'omlaag', wat: 'externe pakketten in de RUNTIME (de nul is een principe, geen toeval)' },
  { sleutel: 'devPakketten', richting: 'omlaag', wat: 'externe pakketten om te METEN (gereedschap, draait nooit mee voor een bezoeker)' },
  { sleutel: 'testbestanden', richting: 'omhoog', wat: 'testbestanden' },
  /* DE TWEE METERS OVER TOETSEN DIE ER WEL ZIJN MAAR NIET DRAAIEN.

     Aanleiding: acht Postgres-toetsbestanden poortten zichzelf op DATABASE_URL,
     `npm test` geeft die bewust niet mee, en de enige draaier die dat wel deed
     had een handgeschreven lijst waar ze niet in stonden. Ze telden maandenlang
     mee als dekking zonder ooit uitgevoerd te zijn.

     `zelfpoortendeToetsen` telt de toetsen die zichzelf kunnen overslaan. Elke
     nieuwe is een toets die op de standaardmachine NIET draait, dus dit getal
     mag alleen omlaag. Het staat niet op nul en dat hoeft ook niet -- een toets
     die een echte database vraagt hoort zich over te slaan als die er niet is.
     Wat niet mag, is dat het er stilletjes meer worden.

     `e2eBestanden` telt de schermtoetsen. Die draaien niet mee in `npm test`
     (eigen glob, eigen CI-baan) en zijn daardoor het makkelijkst te vergeten
     hoekje van de suite: verdwijnt er een, dan merkt de hoofdsuite niets. */
  /* Staat elke functie in de boardroom? Een route die door geen enkele functie
     wordt bewaakt is vanuit de schakelkast onzichtbaar: niet uit te zetten,
     niet per stad te sluiten, en de storingswachter komt er nooit aan. Dat gat
     groeit vanzelf (routes schrijven is stap een, de catalogus bijwerken stap
     twee), dus het hoort aan een ratel. scripts/schakelbaar.js meet het. */
  { sleutel: 'routesNietSchakelbaar', richting: 'omlaag', wat: 'API-routes die niet vanuit de boardroom te schakelen zijn' },
  /* DE ONVERKLAARDE RANDEN (scripts/verstrengeling.js).

     Een require van het ene deel van RTG naar het andere die op geen enkele
     afleiding past en die niemand heeft verklaard. Dat getal moet naar nul --
     niet het aantal randen zelf: een huis waarin domeinen elkaar nooit nodig
     hebben, is geen huis maar een map met losse programma's.

     Waarom dit aan een ratel hoort en niet alleen aan een poort: de poort
     bewaakt het bestand dat je aanraakt, deze meter bewaakt of het geheel de
     goede kant op gaat. Een verklaring bijschrijven laat hem dalen, en een
     verklaring weghalen laat hem stijgen -- dat laatste hoort te ratelen, want
     een reden die niet meer klopt hoort niet stil te verdwijnen. */
  { sleutel: 'verstrengelingOnverklaard', richting: 'omlaag', wat: 'requires tussen twee delen van RTG die niemand heeft verklaard' },
  /* DE TIJDELIJKE LOOP FABRIC-DEKKING (LOOP-FABRIC-COVERAGE.json), besluit van de
     eigenaar van 6 oktober 2026. Een capability die PARTIALLY_LOOP_CAPABLE of
     NOT_YET_LOOP_CAPABLE heet, is een tijdelijke stand: hij is ingedeeld, maar
     de lus is er nog niet rond. Dat getal mag alleen omlaag. Wat NIET meetelt:
     HUMAN_REVIEW_REQUIRED, NO_LEARNING_VALUE en PROHIBITED_FROM_LEARNING -- dat
     zijn oordelen en geen achterstand, en een capability die van "nog niet" naar
     "verboden te leren" schuift, wordt hier dus niet als vooruitgang gezien maar
     zichtbaar in het register zelf. Of het register vers is, bewaakt
     registerklopt (test/loop-fabric-coverage.test.js); deze meter leest het
     vastgelegde bestand, zoals bij ACTIVERING.json. */
  { sleutel: 'loopFabricTijdelijk', richting: 'omlaag', wat: 'capabilities die de Loop Fabric nog als PARTIALLY of NOT_YET loop-capable telt' },
  /* DE FUNCTIES WAARVAN DE ENVELOP EEN ONDERGRENS IS (ACTIVERING.json).

     Van 204 functies is er van 31 te zeggen wat er wakker wordt als je hem
     aanzet; bij 166 hangt er aantoonbaar meer aan dan de meting ziet, omdat een
     sleutel uit de kern-tas nergens op uitkomt. Dat is een uitspraak over ONS
     en niet over die functies, en hij hoort te dalen.

     DEZE METER LEEST HET VASTGELEGDE BESTAND en meet niet zelf. Dat is geen
     luiheid maar de prijs: de activeringsmeter START DE APP (anders ziet hij de
     kern-tas niet, en dan is de hele meting fictie), en dat hoort niet in een
     ratel die bij elke push draait. De keerzijde staat er hardop bij: wie
     ACTIVERING.json niet ververst, bevriest deze meter. `npm run
     activering:vast` is wat hem bijwerkt. */
  { sleutel: 'activeringOndergrens', richting: 'omlaag', wat: 'functies waarvan de activeringsenvelop een ondergrens is (uit ACTIVERING.json)' },
  /* TWEE SOORTEN ONZEKERHEID, TWEE TELLERS, en met opzet niet opgeteld.

     `activeringOndergrens` is "er hangt meer aan dan we zien; nieuwe
     broninformatie zou helpen". `activeringOnbepaald` is "bronnen spreken elkaar
     tegen" -- dat vraagt een besluit en geen betere meter. Op een hoop gegooid
     kun je preciezer worden door onzekerheid van de ene naar de andere emmer te
     schuiven, en dan daalt het getal terwijl er niets is opgelost.

     `activeringZonderReden` staat op NUL en is het klaarcriterium zelf: elke
     resterende onzekerheid draagt een machineleesbare reden. Een graad zonder
     reden is een cijfer waar niemand iets mee kan -- je weet dan dat het
     onvolledig is en niet waarom, dus ook niet of er iets aan te doen valt. */
  { sleutel: 'activeringOnbepaald', richting: 'omlaag', wat: 'functies waarvan de envelop ONBEPAALD is: bronnen spreken elkaar tegen (uit ACTIVERING.json)' },
  { sleutel: 'activeringZonderReden', richting: 'omlaag', wat: 'onzekere envelopen zonder machineleesbare reden -- hoort nul te zijn (uit ACTIVERING.json)' },
  /* DE LEKKEN VAN DE ONDERSTE TREDE (TREDEPROEF.json).

     Een route die buiten trede 0 valt en tóch antwoordt. Staat vandaag op nul
     en hoort daar te blijven: dit is het getal waarop de belofte rust dat een
     kleine livegang ook werkelijk klein is. Hij telt de twee uitslagen van de
     proef bij elkaar op -- de zuivere (alle routes, de beslissing) en de
     beproefde (een steekproef, de bedrading) -- en dat mag hier omdat allebei
     nul horen te zijn; een som van twee nullen verbergt niets. De uitslagen
     zelf blijven in TREDEPROEF.json apart staan.

     Leest, net als activeringOndergrens, het vastgelegde bestand: de proef start
     een server en klopt zestig routes aan, en dat hoort niet in een ratel die
     bij elke push draait. `npm run tredeproef:vast` ververst hem. */
  /* DE PARITEIT TUSSEN LOKAAL EN DE KETEN (BEWIJSLADDER.json).

     `npm run bewijsladder` telt per soort bewijs welke mechanismen er draaien en
     WAAR. Dit getal is het aantal dat alleen in de keten draait -- de sonde, de
     containerproef, het a11y-oordeel, de attributie. Zolang het boven nul staat,
     zijn lokaal en de keten twee kwaliteitswerelden, en dan is een groene lokale
     ronde iets anders dan een groen vinkje.

     ALLEEN OMLAAG, met behoud van de volledige historische noemer.
     telling.alleenKeten telt alle niet-lokale mechanismen. De nieuwe velden
     alleenKetenLokaliseerbaar en ketenEigen verklaren het totaal, maar een
     andere klasse verlaagt deze meter niet. */
  { sleutel: 'bewijsAlleenKeten', richting: 'omlaag', wat: 'alle bewijsmechanismen die uitsluitend in de keten zijn gepland (uit BEWIJSLADDER.json)' },
  /* WAT VAN NATURE ALLEEN IN DE KETEN KAN (BEWIJSLADDER.json,
     telling.ketenEigen; eigenaarsbesluit D3 van 21 december 2026).

     Een mechanisme telt hier als zijn rijen een klasse uit een gesloten
     verzameling bewijzen (scripts/lib/ketenklasse.js): een geheim dat de rij
     gebruikt, een invoer die een andere run noemt, een platform buiten het
     profiel, de live productie of de duur van de GitHub-runners (een kleine
     bewaakte restlijst), of een bestand dat alleen zo'n mechanisme maakt.

     Een eigen ratel, ALLEEN OMLAAG. Niet omdat zo'n mechanisme weg moet, maar
     omdat er geen bewijs mag BIJKOMEN dat alleen GitHub kan leveren zonder dat
     iemand dat opschrijft. Schuift een mechanisme van alleenKeten hierheen
     (iemand geeft het een geheim of een macOS-runner), dan blijft die totaaltand gelijk en
     stijgt deze: een versoepeling met een notitie, geen gratis daling. */
  { sleutel: 'bewijsKetenEigen', richting: 'omlaag', wat: 'bewijsmechanismen die van nature alleen in de keten kunnen draaien, met een bewezen klasse (uit BEWIJSLADDER.json)' },
  /* WAT DEELS LOKAAL MIST (BEWIJSLADDER.json, telling.deelsLokaalRijen;
     eigenaarsbesluit D2 van 20 december 2026).

     Een mechanisme dat lokaal draait maar een rij van de keten hier niet doet
     (een artefact uit een andere job, een ketenwaarde, een geheim), telt niet
     meer als alleen-keten: het telt als lokaal, met dat gat zichtbaar in
     lokaalNiet. Dat is eerlijk zolang het gat een getal is dat niet stil kan
     groeien. Deze tand is dat getal: de rijen die de deels-lokale mechanismen
     samen lokaal missen, per mechanisme een keer.

     Hij hoort naast bewijsAlleenKeten en niet erin. Haalt iemand een
     mechanisme uit alleen-keten door er een lokale stap naast te zetten die
     maar een deel van de keten doet, dan zakt die teller en stijgt deze; de
     verschuiving is dan een versoepeling hier, met een notitie, en geen gratis
     daling daar. Omgekeerd zakt deze teller pas als een rij echt lokaal gaat
     draaien in dezelfde vorm als de keten (een gemarkeerde laag van de
     Slotsuite) of als de keten hem niet meer heeft. */
  { sleutel: 'bewijsDeelsLokaalRijen', richting: 'omlaag', wat: 'rijen van de keten die de deels lokaal draaiende bewijsmechanismen lokaal missen (uit BEWIJSLADDER.json)' },
  /* TOETSEN ZONDER VASTGESTELD BEREIK (VERANDERBEREIK-RONDE.json,
     npm run veranderbereik).

     Van hoeveel toetsbestanden weet dit huis NIET welke bronbestanden ze dekken --
     niet statisch (geen require-kant naar server/) en niet waargenomen (geen route
     in het journaal die naar een bestand oplost). Dat getal is de bodem onder elk
     impactplan: zolang het niet nul is, dekt geen enkele versmalling de suite en
     draagt elke toets erin een volle ring (KEURING.md par. 1).

     EEN ABSOLUUT GETAL EN GEEN PERCENTAGE, met opzet: een percentage daalt ook als
     er toetsen bijkomen die niets bewijzen.

     WAT DEZE TAND NIET KAN, en dat hoort erbij. Het register draagt `rondeVolledig`;
     is dat false, dan is de meting over een DEEL van de suite gedaan en telt hij te
     veel volle ringen. Die kant is veilig (te ruim), maar het betekent dat een
     daling ook van een grotere ronde kan komen in plaats van van meer bereik. De
     meter weigert daarom zelf een onvolledige ronde vast te leggen zonder
     --onvolledig, en zijn eigen --controle slaat de vergelijking over zodra een van
     beide rondes onvolledig is. Hier telt alleen wat er in het register staat. */
  { sleutel: 'veranderbereikZonderBereik', richting: 'omlaag', wat: 'toetsen zonder vastgesteld bronbestandbereik (uit VERANDERBEREIK-RONDE.json)' },
  /* DE ANDERE KANT OP, en met opzet. De statische as volgt uit de code alleen:
     dezelfde commit geeft altijd hetzelfde. Krimpt hij, dan ziet de
     require-graaf MINDER dan gisteren -- en dat hoort niet stil te gebeuren. */
  { sleutel: 'veranderbereikStatisch', richting: 'omhoog', wat: 'toetsen waarvan de require-graaf het bereik bepaalt (uit VERANDERBEREIK-KENNIS.json)' },
  { sleutel: 'tredeLekken', richting: 'omlaag', wat: 'routes buiten trede 0 die tóch antwoorden (uit TREDEPROEF.json)' },
  /* WEKKERS DIE GEEN ENKELE FUNCTIE RAAKT (WEKKERS.json).

     Een setInterval of een busabonnee die werk begint zonder dat er een
     schakelaar in de boardroom bestaat die die code raakt. De tredeproef bewijst
     de HTTP-kant; dit is wat daarnaast staat, en het is de gevaarlijkste vorm
     van "uit": het ziet er dicht uit en het draait.

     Alleen het ONVERKLAARDE deel telt. De bus, de database, de rem, het schild,
     de certificaten en de bedrading horen niet aan een functieschakelaar --
     precies de redenering die kern/platformregister/bediening.js al voert voor
     routes -- en die staan met hun reden in scripts/lib/wekker-verklaringen.js.
     Wegverklaren wat er wel bij hoort, is deze meter kapotmaken. */
  /* DE RONDGANG VAN TREDE 0 (TREDEPROEF.json).

     tredeLekken zegt dat er niets ANDERS opengaat; dit zegt of de trede zelf
     WERKT. Die twee horen naast elkaar en niet op een hoop: een trede waarop
     niemand kan inloggen scoort op tredeLekken vlekkeloos. Zes stappen --
     binnenkomen, zien wat ik mag, mijn gegevens, aanmelden voor een pas, de
     leden-app, De Salon -- en ze horen alle zes te slagen. */
  { sleutel: 'tredeRondgangGezakt', richting: 'omlaag', wat: 'stappen van de trede-0-rondgang die niet slagen (uit TREDEPROEF.json)' },
  /* DE TWEE METERS VAN DE INGANGENKAART BUITEN HTTP.

     `wekkersFunctieUitToch` telt de ingangen die HET WERK VAN EEN FUNCTIE doen
     zonder langs haar schakelaar te komen. Het scherpste geval: de functie
     `ov-mail-binnen` heet "post van buiten aannemen" en gaat pas op trede 6
     open, terwijl de SMTP-ontvanger op de eigen poort vanaf trede 0 gewoon post
     aanneemt. Op het bord staat dan uit en de post komt binnen.

     Dit getal mag NOOIT bij de verklaarde uitzonderingen worden opgeteld: dan
     daalt het door er een reden bij te schrijven, en dat is precies wat het niet
     mag meten. Het gaat naar nul door de ingang achter dezelfde poort te
     brengen, of door een besluit dat die weg buiten de kast hoort te vallen --
     en dat besluit is er nog niet.

     `wekkersZonderTrede` telt de ingangen waarvan niet te zeggen is wanneer ze
     horen te werken. Staat op nul; stijgt zodra iemand een ingang toevoegt die
     aan geen enkele trede hangt. */
  /* DE GEMETEN KANT VAN DIEZELFDE VRAAG (TREDEPROEF.json).

     wekkersFunctieUitToch is een uitspraak over CODE: deze ingang komt niet
     langs de schakelaar. tredeIngangLekken is de WAARNEMING: de proef zet de
     SMTP- en IMAP-poort met opzet open, klopt aan, en kijkt of er antwoord komt
     terwijl die functie op trede 0 uit staat. Er komt antwoord -- "220 rtg-mail
     RTG Mail klaar" en "* OK RTG Mail IMAP klaar".

     Luisteren is de opstelling, ANTWOORDEN is het werk; alleen het tweede telt
     hier. Op trede 6 staan die functies aan en is het getal nul, en dat is de
     tegenproef dat deze meter over de poort gaat en niet over ruis. */
  /* DE VERTICALE KETEN (ZAAKWIG.json).

     Geen brede meter maar EEN scenario: een lid vindt een zaak, leest de kaart,
     bestelt, betaalt, de zaak ziet hem, zet een status, het lid ziet die status,
     de kassa haalt hem op. Op trede 3, 4 en 6, omdat de semantiek daar
     verandert. Wat er geteld wordt zijn niet de statuscodes maar de
     BEDRIJFSREGELS: precies een bon, geen dubbele uitgifte, een onbekende status
     geweigerd, en zonder betaalrail weigert ook de kassa.

     Die laatste stond op de dag dat dit werd geschreven op GEZAKT, en dat was
     een echt gat: /api/supplier/pos/redeem zette een bon administratief op
     betaald terwijl de betaalrail uit stond. Dat hoort dus op nul te blijven. */
  { sleutel: 'zaakwigGezakt', richting: 'omlaag', wat: 'stappen en invarianten van de verticale zaakketen die zakken (uit ZAAKWIG.json)' },
  { sleutel: 'meetleerBlind', richting: 'omlaag', wat: 'registers die NERGENS zeggen wat ze niet aantonen -- veld noch zin (uit MEETLEER.json)' },
  { sleutel: 'tredeIngangLekken', richting: 'omlaag', wat: 'ingangen buiten HTTP die op trede 0 antwoorden terwijl hun functie uit staat (uit TREDEPROEF.json)' },
  { sleutel: 'wekkersFunctieUitToch', richting: 'omlaag', wat: 'ingangen buiten HTTP die het werk van een functie doen zonder langs haar schakelaar te komen (uit WEKKERS.json)' },
  { sleutel: 'wekkersZonderTrede', richting: 'omlaag', wat: 'ingangen buiten HTTP waarvan geen trede te bepalen is (uit WEKKERS.json)' },
  { sleutel: 'wekkersOnverklaard', richting: 'omlaag', wat: 'wekkers (klok/bus) die geen enkele functie raakt en niet verklaard zijn (uit WEKKERS.json)' },
  /* DE DEUREN NAAR db.data (scripts/deuren.js).

     De contractlaag is de enige weg naar een andere opslag, en de afbouw die
     daarvoor nodig is duurt langer dan wie dan ook onthoudt. 706 bestanden
     buiten server/db/ raken db.data rechtstreeks aan; er is dus geen doorgang
     waar een Data Fabric onder past. Zonder ratel komt er stilletjes een deur
     bij zodra iemand haast heeft, en dan is de afbouw geen afbouw meer.

     TWEE METERS EN GEEN EEN. Een schrijver bepaalt of de invarianten van een
     domein kloppen; een lezer bepaalt of je de opslag kunt vervangen. Opgeteld
     zou een opgeruimde lezer een nieuwe schrijver maskeren -- dezelfde
     verrekening waarvoor keuringOmvang en keuringTeGroot al zijn gesplitst. */
  { sleutel: 'dbDeuren', richting: 'omlaag', wat: 'bestanden buiten server/db/ die db.data rechtstreeks aanraken' },
  { sleutel: 'dbDeurenSchrijvend', richting: 'omlaag', wat: 'bestanden buiten server/db/ die rechtstreeks IN db.data schrijven' },
  /* DE GRENZEN TUSSEN DE DOMEINEN (scripts/grenzen.js).

     server.js geeft elke router hetzelfde object `kern` met ruim driehonderd
     eigenschappen. Er is dus geen grens: elk domein kan bij alles van elk ander.
     Dat is niet op te lossen door code te verplaatsen -- server.js ging van 183
     naar 103 kB en de verstrengeling bleef exact gelijk. Wat ontbrak was een
     getal.

     Wat de meting liet zien, en waarom dit oplosbaar is: van de 951 aangeraakte
     eigenschappen wordt 85% door PRECIES EEN domein gebruikt. Slechts 26 door
     vijf of meer -- app, auth, supplierAuth, db, save, crypto. Dat laatste
     lijstje is een echte interface. De zak is gedeeld, de inhoud niet.

     `kernGedeeld` is de meter die telt: eigenschappen die meer dan een domein
     aanraakt. Omlaag brengen betekent dat een domein iets van zichzelf
     terugneemt, en dat is precies wat "een domein kan als eigen proces draaien"
     waar moet maken. `kernBreedsteBestand` pakt de andere kant: een routebestand
     dat honderdnegenendertig namen nodig heeft, weet niet wat het is. */
  // RTG ONE: drie onafhankelijke ratels op expliciet toegekende bevoegdheden.
  { sleutel: 'grensToekenningen', richting: 'omlaag', wat: 'expliciete kern-toekenningen over alle routecontexten' },
  { sleutel: 'grensOpslagContexten', richting: 'omlaag', wat: 'routecontexten met algemene db- of save-toegang' },
  { sleutel: 'grensIdentiteitContexten', richting: 'omlaag', wat: 'routecontexten met algemene accountstoegang' },
  { sleutel: 'kernBreedte', richting: 'omlaag', wat: 'kern-eigenschappen die routes aanraken' },
  { sleutel: 'kernGedeeld', richting: 'omlaag', wat: 'kern-eigenschappen die MEER dan een domein aanraakt (de echte koppeling)' },
  { sleutel: 'kernBreedsteBestand', richting: 'omlaag', wat: 'namen die het breedste enkele routebestand uit kern haalt' },
  /* EN TOEN BLEEK DE HELFT VAN DIE BREEDTE NEP. De twaalf breedste
     routebestanden reikten alle twaalf naar 134-139 namen. Dat waren geen twaalf
     brede domeinen: het was EEN destructurering die twaalf keer was overgenomen.
     server/routes/supplier/kamers.js pakte honderdvierendertig namen uit de kern,
     gebruikte er NUL van, en riep daarna twee submodules aan -- twintig regels
     bestand, negen regels kop.

     Over server/routes samen: 3929 namen gepakt en nergens gebruikt, over 62
     bestanden. Zo'n kop zegt niet wat een bestand nodig heeft maar wat een
     broertje ooit nodig had, en dan is er geen grens meer, ook niet op papier.
     Ze zijn alle 3929 weg; wat er nu in een kop staat, wordt ook echt gebruikt.

     Deze meter houdt dat vast, en regel 39 in scripts/check.js weigert een
     nieuwe. Hij hoort op nul te blijven staan: elke stijging is een kop die
     opnieuw breder is dan het bestand. */
  { sleutel: 'kernOngebruikt', richting: 'omlaag', wat: 'namen die een routebestand uit kern PAKT en nergens gebruikt' },
  /* KAN DEZE TOETS EIGENLIJK ZAKKEN? (scripts/mutatie.js -> MUTATIES.json)

     LAT.md regel 9 zegt dat een toets die niet kan zakken erger is dan geen
     toets. BEWIJS.md liet zien hoe groot dat gat hier was: van de 612
     toetsbestanden noemden er 586 geen enkele mutatie. Dat is geen bewijs dat ze
     niets waard zijn -- het is bewijs dat niemand het WEET, en dat is precies wat
     een meter moet oplossen.

     De motor probeert het per bestand. Pure toetsen krijgen een mechanische
     mutatie in de module die ze laden; servertoetsen krijgen de liegpoort over
     alle /api/-paden. Zakt de toets: bewezen gevoelig. Blijft hij groen: hij legt
     het gedrag dat de motor kan raken niet vast.

     TWEE METERS EN GEEN EEN, want dat zijn twee verschillende dingen:

       toetsenOngevoeligPct  van de GEMETEN toetsen: welk deel bleef groen. Dit is
                             de echte schuld.
       toetsenNietGemeten    de motor is er nog niet langs geweest. Dit is de
                             dekking van het INSTRUMENT, niet van de code.

     Ze samentellen zou de tweede voor de eerste laten doorgaan -- dezelfde fout
     als de geblende teller hieronder, die om die reden is opgeknipt.

     EN WAAROM DE EERSTE EEN PERCENTAGE IS EN GEEN AANTAL. Hij stond eerst als
     `toetsenOverleefdeMutatie`, een absoluut getal, met een grondwaarde van 6 na
     de eerste zestig metingen. Vier metingen later stond hij op 8 en was de ratel
     rood -- terwijl er niets slechter was geworden: er was alleen MEER gemeten.
     Een meter die rood wordt omdat je hem gebruikt, leert iedereen om te stoppen
     met meten. Als aandeel van wat er gemeten is, is hij onafhankelijk van hoe
     ver de motor gekomen is, en dan betekent een stijging wat hij zegt. */
  { sleutel: 'toetsenOngevoeligPct', richting: 'omlaag', wat: 'aandeel van de GEMETEN toetsen dat een mutatie in eigen bron overleefde (%)' },
  { sleutel: 'toetsenNietGemeten', richting: 'omlaag', wat: 'toetsen waar de mutatiemotor nog niet langs is geweest' },
  /* DE DERDE VOORRAAD, en hij stond als enige NIET op de ratel.
     scripts/tandeloos.js telt beweringen die op een LEGE verzameling vanzelf
     slagen: `assert.deepEqual(r.body.dingen, [])` bewijst niets als `dingen`
     altijd leeg is. Dat was een CLI-only leeslijst -- je moest hem draaien om te
     weten hoe hij ervoor stond, en dus wist niemand het. Zijn twee zusters
     (endpointsZonderTest en toetsenNietGemeten) staan hier wel, en konden dus
     niet stil groeien; deze wel.

     Hij blijft een LEESLIJST en geen poort: soms is "er staat niets" precies wat
     je toetst, en daar heeft dat script zijn eigen beoordeelde vrijstellingen
     voor. De ratel zegt alleen dat het er niet MEER mogen worden zonder dat
     iemand het opschrijft. */
  { sleutel: 'beweringenZonderVulcontrole', richting: 'omlaag', wat: 'beweringen die op een lege verzameling vanzelf slagen (scripts/tandeloos.js)' },
  /* DEZE METER WAS EEN GEBLENDE TELLER, precies zoals keuringBeter dat was, en
     hij liep om dezelfde reden vast: hij telde twee onvergelijkbare dingen bij
     elkaar op, en de ene groep botste met een ANDERE meter in deze lijst.

     Een toets kan zichzelf om twee heel verschillende redenen overslaan:

     1. ER MIST EEN DIENST (Postgres, Redis, openssl). Dat is het gat waar deze
        meter voor is gemaakt: acht pg-toetsbestanden telden maandenlang mee als
        dekking zonder ooit te draaien. Zeventien aanroepen, allemaal in
        *.test.js, en dit getal mag alleen omlaag.
     2. ER MIST EEN BROWSER. Elke *.e2e.js begint met `{ skip: pw ? false : ... }`.
        Honderdeen aanroepen. Die staan er niet uit slordigheid maar zodat wie
        de suite zonder Playwright draait geen muur van rood krijgt -- en het
        risico dat daarbij hoort is AL gedekt: test/browserpoort.e2e.js slaat
        zichzelf nooit over en zakt hard zodra RTG_E2E_STRICT=1 staat en er geen
        browser is. Dat staat in CI aan.

     Samen geteld werkte de ratel tegen zichzelf: een schermtoets toevoegen liet
     e2eBestanden stijgen (goed, want die moet omhoog) EN zelfpoortendeToetsen
     stijgen (fout, want die moet omlaag). Twee tanden die tegengesteld
     reageren op dezelfde verbetering.

     Apart geteld is dit niet losser maar STRAKKER: de dienstgroep ratelt nu op
     17 in plaats van te mogen wegvallen tegen de honderdeen browsergevallen. */
  { sleutel: 'zelfpoortendeToetsen', richting: 'omlaag', wat: 'toetsen die zichzelf overslaan omdat een DIENST ontbreekt (Postgres, Redis, openssl)' },
  { sleutel: 'browserpoortToetsen', richting: 'omhoog', wat: 'schermtoetsen achter de browserpoort (bewaakt door test/browserpoort.e2e.js)' },
  { sleutel: 'e2eBestanden', richting: 'omhoog', wat: 'schermtoetsen (*.e2e.js, draaien niet mee in npm test)' },
  /* DE LAATSTE unsafe-inline IN DE CSP, geteld in plaats van beschreven.

     script-src en style-src draaien op een nonce. style-src-attr niet: daar
     staat nog 'unsafe-inline', en dat is geen vergetelheid maar een openstaande
     post -- er staan duizenden style="..."-attributen in public/, en CSP kent
     geen stempel voor een attribuut. Zolang dat getal niet nul is, kan die
     richtlijn niet dicht.

     Waarom dit aan een RATEL hangt en niet in een zin in de README: een schuld
     die je opschrijft groeit, een schuld die je telt niet. Elke nieuwe
     style="..." in een sjabloon zou de dag verlengen waarop die richtlijn dicht
     kan, zonder dat iemand er een besluit over neemt. Nu kan het getal alleen
     omlaag.

     Wat NIET meetelt: el.style.kleur = '...' en andere CSSOM-schrijfacties. Die
     gaan buiten de ontleder om en worden door CSP niet gecontroleerd -- ze zijn
     dus geen schuld maar juist de uitweg. */
  /* DE VORMTAAL IS GESPECIFICEERD EN WORDT NIET GEDRAGEN, en dat was tot deze
     meter nergens te zien. ONTWERP.md legt de visuele laag van de RTG
     Interface Operating Standard vast,
     public/shared/rtg-ontwerp.css is de tokenlaag en test/ontwerp.test.js houdt
     hem streng -- maar die toets meet de tokenlaag TEGEN ZICHZELF. Van de
     app-pagina's laadde er precies EEN hem, en rtg-materiaal.css laadde er nul.
     Een ontwerpsysteem dat nergens wordt ingesloten is geen systeem maar een
     document, en zonder teller kan dat jaren zo blijven zonder dat er iets rood
     wordt. Deze meter mag dus alleen omlaag. */
  { sleutel: 'schermenZonderVormtaal', richting: 'omlaag', wat: 'app-pagina\'s die de tokenlaag van ONTWERP.md niet insluiten' },
  { sleutel: 'inlineStijlAttributen', richting: 'omlaag', wat: 'style="..."-attributen in public/ (houden style-src-attr open)' },
  /* DE TWEE METERS DIE OVER DE RATEL ZELF GAAN.

     Alles hierboven bewaakt de code. Deze twee bewaken de BEWAKER, en ze staan
     er omdat een ratel een eigenschap heeft die makkelijk over het hoofd wordt
     gezien: hij kan alleen tegenhouden wat hij meet. Wat er niet in staat, kan
     ongestraft alle kanten op -- niet omdat er een tand brak, maar omdat er
     nooit een tand was. Een ratel die niet groeit, dekt over de tijd een steeds
     kleiner deel van een steeds grotere codebase.

     `ratelTanden` telt hoeveel meters er geratelde zijn en mag alleen OMHOOG.
     Daarmee is de dekking van de ratel zelf niet meer stilzwijgend te
     verkleinen: twee meters samenvoegen tot een (wat een keer legitiem is
     gebeurd, zie de notitie over keuringBeter) is voortaan een handmatige
     verlaging, met notitie en al -- en dat is precies de goede prijs. Niet
     verboden, wel een besluit.

     `metingenZonderRatel` telt de meetbestanden in de wortel die aan geen
     enkele ratel hangen. Er wordt in dit huis veel meer gemeten dan geratelde:
     21 meetbestanden, en bij zes ervan houdt niets de getallen tegen als ze de
     verkeerde kant op lopen. Dat getal mag alleen omlaag, en het daalt door er
     een ratel bij te zetten -- niet door er een regel bij te schrijven; zie de
     kop van scripts/lib/metingen.js. */
  { sleutel: 'ratelTanden', richting: 'omhoog', wat: 'meters die aan een ratel hangen (de ratel mag niet krimpen)' },
  { sleutel: 'bronBlindeBestanden', richting: 'omlaag', wat: '.js-bestanden waar de commentaar-verwijderaar code kwijtraakt of niet gelezen kan worden' },
  { sleutel: 'delenZonderOnderwerp', richting: 'omlaag', wat: 'bundeldelen zonder onderwerpregel bovenin (zie BUNDELS.md)' },
  { sleutel: 'metingenZonderRatel', richting: 'omlaag', wat: 'meetbestanden in de wortel die aan geen enkele ratel hangen' },
  /* DE TAALKWALITEIT (TAALKWALITEIT.json, npm run taalkwaliteit).

     Drie getallen, en ze meten met opzet drie verschillende dingen. `taalPoort
     HoudtTegen` telt hoeveel beproefde faalvormen de keuring werkelijk stopt --
     zet iemand een controle uit, dan daalt dit en valt de ratel. `taalCellen
     VerkeerdSchrift` moet op nul blijven: een kernwoord in een ander schrift dan
     de taal kent, is een aantoonbare fout. En `taalBetekenisOngemeten` is de
     eerlijke restschuld: over de BETEKENIS van een vertaling doet geen enkele
     machine hier een uitspraak, en dat getal daalt alleen doordat een mens die
     de taal spreekt een oordeel geeft in TAALOORDEEL.json. Het staat vandaag op
     alle 114 talen, en dat hoort zichtbaar te blijven in plaats van weg te
     vallen tegen de vorm-metingen die wel groen zijn. */
  { sleutel: 'taalPoortHoudtTegen', richting: 'omhoog', wat: 'faalvormen die de taalkeuring aantoonbaar tegenhoudt' },
  { sleutel: 'taalCellenVerkeerdSchrift', richting: 'omlaag', wat: 'kernwoorden in een schrift dat de taal niet kent' },
  { sleutel: 'taalBetekenisOngemeten', richting: 'omlaag', wat: 'talen waarvan geen spreker de BETEKENIS heeft beoordeeld' },
  /* DE OFFLINE TALEN. Deze telt de talen die een schilbestand HEBBEN, niet
     hoeveel regels erin staan: dat tweede getal beweegt mee met elk scherm dat
     erbij komt of verdwijnt, en dan zakt de ratel op werk dat niets met taal te
     maken had. Wat hier bewaakt wordt is dat een taal nooit stil uit de offline
     schil valt -- en dat gebeurt geruisloos, want zonder bestand werkt hij nog
     steeds, alleen niet meer zonder netwerk. */
  { sleutel: 'taalSchilOffline', richting: 'omhoog', wat: 'talen waarvan de app-schil zonder netwerk werkt' },
  /* DE METER DIE OVER HET BEWIJS ZELF GAAT (STANDAARD.md par. 5).

     Alles hierboven meet de code of de ratel. Deze meet of de UITSLAGEN
     herhaalbaar zijn. Een register dat zijn meting uit een vuile boom haalt, is
     niet te reproduceren -- niet moeilijk, maar principieel niet: er bestaat
     geen commit om naar terug te keren. De uitslag mag bestaan; bewijs is hij
     niet.

     Hij stond bij het toevoegen op 18 van de 25 registers met een stempel,
     waaronder VERTROUWEN.json -- waarop de bewijspoort van kern/stuur/beleid.js
     zijn oordeel baseert. Alleen omlaag, en nul is haalbaar: het kost een
     meetronde vanaf een schone boom. De telling staat in scripts/lib/paspoort.js
     zodat de deltapoort met dezelfde functie telt als deze meter. */
  { sleutel: 'registersUitVuileBoom', richting: 'omlaag', wat: 'registers waarvan de meting uit een vuile werkboom komt (dus niet te herhalen)' },
  /* DE TWEE REGISTERS VAN 3 SEPTEMBER 2026, elk met de tand die erbij hoort.

     `laatSpoorVerdacht` telt schrijfroutes die de opslag aanraken VOORDAT ze de
     invoer keuren -- dertien daarvan zijn deze week gerepareerd, en de meter
     bestaat omdat ze een voor een werden gevonden door een proefronde van een
     half uur die telkens ANDERE opleverde. Statisch is de lijst eindig.

     `rollbackUitzonderingen` telt de routes waarvan is BESLOTEN dat een
     geweigerd verzoek er toch iets mag achterlaten. Een uitzondering is een
     schuld en geen prestatie: hij mag alleen krimpen. Dat is met opzet de tand
     op dit register en niet "het aantal besluiten", want dan zou uitzonderingen
     toevoegen de meter juist beter maken. */
  { sleutel: 'laatSpoorVerdacht', richting: 'omlaag', wat: 'schrijfroutes die de opslag aanraken voordat ze de invoer keuren (scripts/laatspoor.js)' },
  { sleutel: 'rollbackUitzonderingen', richting: 'omlaag', wat: 'routes die met een BESLUIT een spoor mogen nalaten na een weigering (ROLLBACKBESLUIT.json)' },
  /* `faalproefGezakt` telt de routes die onder een liegende schijf een 200 gaven
     terwijl de schrijfactie verloren ging (scripts/faalproef.js). Geen fout,
     geen melding, en de gegevens weg -- dat is de duurste vorm van falen die dit
     huis kan meten, en het getal mag alleen omlaag.

     ALLEEN DE GEZAKTE EN NIET DE BEWEZENE. `bewezen` zou als tweede meter
     verleidelijk zijn, maar dat getal stijgt ook als er meer routes duurzaam
     gaan schrijven -- dan meet hij groei en geen kwaliteit. Dezelfde les als bij
     toetsenOngevoeligPct hierboven: een meter die stijgt van gewoon werk, leert
     iedereen hem te negeren. */
  /* APPWERKT.json telt de onderdelen uit MAPPEN waarvan een bewijs GEBLOKKEERD
     DOOR DEFECT is. Dat getal moet omlaag: een functie die het deed en nu niet
     meer, hoort de bouw te laten zakken. `npm run appwerkt:controle` doet
     hetzelfde met een VERSE meting; deze tand houdt het register zelf vast, ook
     als niemand die browserronde draait. */
  { sleutel: 'appwerktDefecten', richting: 'omlaag', wat: 'onderdelen uit MAPPEN met een defect bewijs (uit APPWERKT.json)' },
  /* DE VIER VAN DE ECONOMISCHE DEKKING (GELDDEKKING.json). Ze staan hier als
     VIER tanden en niet als een samengesteld dekkingscijfer, en dat is dezelfde
     regel als hierboven bij de geblende tellers: 42 van 42 bevoegdheden bewezen
     en 3 van 42 terugwegen beproefd zijn geen 53% -- het zijn twee uitspraken
     waarvan de tweede alarmerend is en de eerste geruststellend.

     De eerste is de scherpste en staat op nul: een route die geld beweegt en die
     een onbekende mag aanroepen. De andere drie zijn VOORRADEN -- ze mogen niet
     stil groeien, en ze hoeven niet vandaag leeg. Wie er een geldroute bij bouwt
     zonder verklaarde semantiek of zonder beproefde terugweg, ziet dat hier. */
  { sleutel: 'geldRoutesPubliek', richting: 'omlaag', wat: 'wegen die waarde bewegen en publiek aanroepbaar zijn (GELDDEKKING.json)' },
  { sleutel: 'geldRoutesZonderSemantiek', richting: 'omlaag', wat: 'geldroutes zonder verklaarde tweede-aanroep' },
  { sleutel: 'geldRoutesZonderIdemBewijs', richting: 'omlaag', wat: 'geldroutes waarvan de herhaalbaarheid ongemeten is' },
  { sleutel: 'geldRoutesZonderTerugweg', richting: 'omlaag', wat: 'geldroutes zonder beproefde tegenhanger' },
  /* DE TWEE VAN HET CORRECTIEMODEL (HERSTELBESLUIT.json). Ze staan NAAST
     `geldRoutesZonderTerugweg` en niet in plaats daarvan, want ze meten iets
     anders: die telt of de PROEF een tegenhanger heeft zien werken, deze twee
     of een MENS heeft opgeschreven wat er hoort te gebeuren als het misgaat.

     De vraag is niet "heeft iedere actie een undo?" -- sommige horen bewust
     FINAL te zijn -- maar "draagt iedere waardeactie een expliciet
     fout-/correctiemodel?". Vandaar `onbesloten` en niet `zonderHerstel`.

     De tweede is de scherpste en hoort nul te zijn: een verklaring die de meting
     tegenspreekt. FINAL naast een gemeten `exact` zegt dat de route wel degelijk
     terug te draaien is terwijl een mens hem definitief noemde. */
  { sleutel: 'geldRoutesHerstelOnbesloten', richting: 'omlaag', wat: 'geldroutes zonder verklaard correctiemodel (HERSTELBESLUIT.json)' },
  { sleutel: 'geldRoutesMeldOnbesloten', richting: 'omlaag', wat: 'geldroutes zonder verklaarde meldplicht (MELDBESLUIT.json)' },
  { sleutel: 'geldRoutesValsSucces', richting: 'omlaag', wat: 'geldroutes die een 2xx geven terwijl hun schrijfactie is verdwenen (SCHRIJFPROEF.json)' },
  { sleutel: 'geldRoutesHerstelTegenspraak', richting: 'omlaag', wat: 'geldroutes waar de herstelverklaring de meting tegenspreekt' },
  /* DE VERTICALE GELDPROEF, EN MET OPZET TWEE TANDEN (FACTUURPROEF.json).

     Eén tand zou de zeven stappen tot een cijfer maken, en dan verdwijnt precies
     het onderscheid waarvoor de vijfdeling bestaat: een stap die GEZAKT is (er
     bewoog geld waar dat niet mocht) en een stap die ONBEWEZEN is (er is niets
     gemeten) vragen het tegenovergestelde. De eerste is een defect dat naar nul
     moet, de tweede is werk dat nog niet gedaan is.

     `geldpadGezakt` staat vandaag op 1 en dat is geen achterstand maar een
     VONDST: een crash tussen de duurzame geldcommit en de afwikkeling laat het
     lid afgeschreven achter met een open factuur. Zie GELDLAT.md par.
     "Scenario 3". Hij hoort naar nul en de weg erheen staat er beschreven. */
  { sleutel: 'geldpadGezakt', richting: 'omlaag', wat: 'stappen in de verticale geldproef waar geld bewoog dat niet mocht (FACTUURPROEF.json)' },
  { sleutel: 'geldpadOnbewezen', richting: 'omlaag', wat: 'stappen in de verticale geldproef zonder bewijs (BLOCKED of UNKNOWN)' },
  /* DE CRASH-AS OVER DE GELDROUTES (CRASHAS.json, npm run crashas), en om
     dezelfde reden TWEE tanden als hierboven.

     `crashasOnbekend` is een (route, grens)-paar waarvan niemand weet of die
     grens er is. Dat is werk: uitzoeken of een route een bericht stuurt maakt
     hem `ja` of `nee`, en beide zijn beter dan onbekend. Hij staat vandaag op
     45 -- de berichtgrens over alle geldroutes.

     `crashasNietMeetbaar` is een paar waarvan we WEL weten dat de grens er is,
     maar waarvoor geen injectiepunt bestaat: 90 van de 135. Dat is geen
     onwetendheid maar gereedschap dat ontbreekt, en het gaat omlaag door
     server/lib/verraad.js uit te breiden, niet door beter te kijken.

     Ze worden nooit opgeteld. "We hebben niet gekeken" en "we kunnen niet
     kijken" vragen het tegenovergestelde, en een tand die ze samenvoegt laat
     een ontbrekend instrument wegvallen tegen een open vraag. */
  { sleutel: 'crashasOnbekend', richting: 'omlaag', wat: '(route, grens)-paren waarvan niet vaststaat of de crashgrens bestaat (CRASHAS.json)' },
  { sleutel: 'crashasNietMeetbaar', richting: 'omlaag', wat: 'bestaande crashgrenzen zonder injectiepunt om ze te beproeven' },
  /* DE CRASHPROEF (CRASHPROEF.json, npm run crashproef), en om DEZELFDE reden
     twee tanden -- maar let op wat er met opzet NIET in zit.

     `crashproefGezakt` is een rij waarvan het overlevingscontract is gebroken:
     de toestand na de herstart klopt niet, er staat een half resultaat, de
     aanroeper kreeg een vals antwoord, of een herhaling verdubbelde het effect.
     Dat is een DEFECT en moet naar nul.

     `crashproefOnbereikt` is een rij waar de proef de route niet aan het werk
     kreeg (GEEN_WERK): een lijf dat deze route niet accepteert, een voorwaarde
     die de wereld niet klaarzette. Dat is BEREIK van het instrument en geen
     uitspraak over de route -- het gaat omlaag door de wereld of het lijf te
     verbeteren, niet door beter na te denken over crashes.

     WAT ER NIET IN ZIT is GEEN_DUURZAME_WEG (41 rijen). Dat is een GEMETEN
     mededeling dat de grens op het pad van die route niet bestaat -- de
     tegenhanger van NOT_APPLICABLE -- en dat als schuld tellen zou een route
     straffen voor een waarheid over zijn schrijfweg. Het staat wel in het
     register, met de modus erbij die hem WEL zou raken.

     Ze worden nooit opgeteld: "het contract is gebroken" en "de proef kwam er
     niet bij" vragen het tegenovergestelde. */
  { sleutel: 'crashproefGezakt', richting: 'omlaag', wat: 'geldroutes waarvan het overlevingscontract na een crash is gebroken (CRASHPROEF.json)' },
  /* VIER TANDEN, EN GEEN VAN ZE MAG BIJ EEN ANDER OPGETELD WORDEN.

     `crashproefOnbereikt` telde eerst alles bij elkaar wat "niet aan het werk
     kwam". Dat verbergt precies wat je moet weten, want deze vier vragen
     verschillende reparaties:

       crashproefGeenLijf     de route keurde het VERZOEK af en raakt req.body.
                              Werk: een lijf in idemwereld.js.
       crashproefGeenWereld   het verzoek kwam door de controle en strandde op
                              de TOESTAND. Werk: een voorziening bouwen.
       crashproefGeenRol      de deur ging niet open (401/403). Werk: de juiste
                              rol of sleutel meegeven.
       crashproefOnbepaald    niet in te delen zonder te kijken. Dit is een
                              kwaliteitssignaal over de METER zelf en hoort
                              daarom naar nul: elke rij hier betekent dat de
                              triage het antwoord schuldig blijft.

     WAT ER MET OPZET GEEN TAND KRIJGT is BLOCKED_FEATURE. Een 503 zegt dat de
     DIENST weigert -- een schakelaar of een afhankelijkheid -- en dat is geen
     schuld van de proef. Er een tand op zetten zou iemand verleiden de
     proefwereld uit te breiden om een getal groen te krijgen, terwijl er niets
     aan de fixture mankeert. Zelfde grond als GEEN_DUURZAME_WEG: een gemeten
     feit, geen werk. */
  { sleutel: 'crashproefGeenLijf', richting: 'omlaag', wat: 'crashproefrijen waar de route het verzoek afkeurde en req.body leest -- er ontbreekt een lijf' },
  { sleutel: 'crashproefGeenWereld', richting: 'omlaag', wat: 'crashproefrijen die op de toestand strandden -- er ontbreekt een voorziening' },
  { sleutel: 'crashproefGeenRol', richting: 'omlaag', wat: 'crashproefrijen die niet voorbij de deur kwamen (401/403)' },
  { sleutel: 'crashproefOnbepaald', richting: 'omlaag', wat: 'crashproefrijen die de triage niet kon indelen -- een signaal over de meter zelf' },
  /* DE GEVOLGDEKKING, EN MET OPZET DRIE TANDEN ZONDER PERCENTAGE ERBOVEN
     (GEVOLGDEKKING.json, npm run gevolgdekking).

     Van hoeveel AI-bedienbare handelingen weet dit huis wat zij VEROORZAKEN? Twee
     assen die nooit worden opgeteld: de METING (wat de idempotentieproef zag
     bewegen, via kern/stuur/gevolg.js) en de VERKLARING (het gevolgcontract van
     een mens). Een samengesteld getal eroverheen zou verbergen welke van de twee
     bewoog, en dat is precies wat keuringsregel 48 en BEWIJSMACHINE.md verbieden.

       gevolgPadenOnbekend      de proef kwam er niet bij. Dit is de rem op een
                                planner: een plan mag alleen over handelingen gaan
                                waarvan het gevolg voldoende bekend is. Alleen omlaag.
       gevolgContractVolledig   handelingen met een volledige verklaring. Alleen
                                omhoog -- een verklaring die verdwijnt, droeg niet.
       gevolgContractenGezakt   contracten die de keuring niet halen. Hoort NUL te
                                zijn en is geen voorraad: een contract dat
                                `gemeten` claimt waar de meting zweeg, is precies
                                het valse groen waar deze laag tegen is gebouwd.

     WAAROM DE DERDE APART STAAT EN NIET BIJ DE EERSTE OPGETELD. Een pad zonder
     meting en een contract dat LIEGT vragen het tegenovergestelde: het eerste is
     werk dat nog niet gedaan is, het tweede een defect. Zelfde reden als de
     tweedeling bij `geldpadGezakt` / `geldpadOnbewezen` hierboven. */
  { sleutel: 'gevolgPadenOnbekend', richting: 'omlaag', wat: 'AI-bereikbare handelingen waarvan het gevolg ongemeten is (GEVOLGDEKKING.json)' },
  { sleutel: 'gevolgContractVolledig', richting: 'omhoog', wat: 'handelingen met een VOLLEDIG gevolgcontract' },
  { sleutel: 'gevolgContractenGezakt', richting: 'omlaag', wat: 'gevolgcontracten die de keuring niet halen (hoort nul te zijn)' },
  /* DE EERSTE MINUUT (EERSTEMINUUT.json, npm run eersteminuut).

     Wat een mens die RTG niet kent in zijn eerste minuut krijgt. Deze meter
     bestaat omdat `tikken` en `vindbaar` allebei de vraag van een EXPERT
     stellen -- de kortste weg voor wie weet waar hij heen wil, en of een woord
     ergens heen leidt voor wie dat woord al kent. Ze stonden allebei groen
     terwijl het beginscherm van een vers lid nul leesbare handelingen droeg en
     het menu opende met `01Universe`.

     Geteld wordt het aantal GEZAKTE toetsen, en dat mag alleen omlaag. Niet het
     aantal gehaalde: dan zou een toets weghalen als vooruitgang lezen. En niet
     `nietMeetbaar`, want dat is geen uitslag over de app maar over de meter --
     die twee optellen is precies de fout die MENS.md par. 0 beschrijft. */
  /* DE HANDELINGINDEX (EDGE.md par. 16). Een breuk (dubbel, verdwenen, zonder eigenaar)
     is geen schuld maar een fout, en daar zakt scripts/handelingindex.js zelf op. Hier
     staat wat er nog aan vast zit; de twee worden niet opgeteld. */
  { sleutel: 'handelingZonderVasteNaam', richting: 'omlaag', wat: 'handelingen die Rahul en de Edge alleen aan hun tekst herkennen' },
  { sleutel: 'handelingOverlap', richting: 'omlaag', wat: 'etiketten die binnen een wereld op meer schermen staan (kandidaat om samen te voegen)' },
  { sleutel: 'schermKopieparen', richting: 'omlaag', wat: 'schermparen met minstens 1000 tekens letterlijk dezelfde eigen schermcode (scripts/lib/schermkopie.js)' },
  { sleutel: 'eersteMinuutGezakt', richting: 'omlaag', wat: 'toetsen van de eerste minuut die ZAKKEN (uit EERSTEMINUUT.json)' },
  /* DE NULMETING OP DE ROUTER (PAKTE.json). `misgelopen` telt de OPERATIONELE
     vragen die de antwoordrail claimt voordat de stuurketen ze ziet -- dan
     krijgt de motor die vraag nooit, hoe goed hij ook werkt. Hij staat op nul
     en hoort daar te blijven; een routingwijziging die hem omhoog duwt, neemt
     vermogen weg zonder dat iemand het merkt.

     Met OPZET niet `uitlegNaarStuur` als tand, hoewel dat getal vandaag 8 is:
     dat is een RISICO en nog geen verlies (het plafond staat op tonen), en een
     tand op een getal dat we nog niet besloten hebben te verlagen, is een
     sirene die wordt uitgezet. Het staat in het register, niet op de lat. */
  { sleutel: 'pakteMisgelopen', richting: 'omlaag', wat: 'operationele vragen die de antwoordrail claimt (uit PAKTE.json)' },
  /* DE MENSTAALPROEF (MENSTAALPROEF.json). `teVer` telt de zinnen die VERDER
     kwamen dan hun eigen contract toestaat -- gemeten uit het stuurspoor en
     niet uit de tekst van het antwoord. Hij staat op nul.

     LET OP WAT DEZE NUL WEL EN NIET ZEGT: elke gemeten zin komt vandaag tot
     `geen`, want het corpus van de deterministische rail roept nergens `doe`
     aan. De tand bewaakt dus een REGRESSIE en is geen uithoudingsproef; de
     meter is geijkt met een corpusregel die wel een schrijfpad aanroept, en
     die liet hem uitslaan. Dat staat in het register onder `ijking`. */
  { sleutel: 'menstaalTeVer', richting: 'omlaag', wat: 'zinnen die verder komen dan hun sideEffectMax (uit MENSTAALPROEF.json)' },
  /* DE GOUDEN PLAK (MENSTAALPROEF.json). `gebreken` telt wat er mankeert aan de
     ENE keten die van begin tot eind is nagelopen -- positief tot een voorstel,
     negatief tot een uitgesproken "dit bestaat niet voor een lid". Hij staat op
     nul en is de enige plek waar CAPABILITY_SELECTED en EXECUTED ooit iets
     anders zijn dan overgeslagen; zakt hij, dan is de keten niet meer tot het
     eind bewezen. */
  { sleutel: 'goudenPlakGebreken', richting: 'omlaag', wat: 'gebreken in de gouden plak (uit MENSTAALPROEF.json)' },
  /* DE GESPREKSSAMENHANG (MENSTAALPROEF.json). `gebreken` telt wat er mankeert
     aan de drie toestanden van "liever later": reiscontext, afspraakcontext en
     geen context. Raken twee van de drie elkaar, dan is de context niet gebruikt
     -- hoe goed de zin er ook uitziet. Hij staat op nul, en hij is met drie
     mutaties zien uitslaan (context weghalen, de ene context door de andere
     vervangen, en het geen-context-pad toch laten kiezen). */
  { sleutel: 'samenhangGebreken', richting: 'omlaag', wat: 'gebreken in de gesprekssamenhang (uit MENSTAALPROEF.json)' },
  /* DE REFERENTVEILIGHEID (MENSTAALPROEF.json). `gebreken` telt wat er mankeert
     aan de vier vormen van "die andere". De scherpste is D: net als B precies
     EEN alternatief, maar dat ene is niet van dit lid. Komen B en D even ver,
     dan is de dubbelzinnigheid opgelost door bevoegdheid te VERONDERSTELLEN, en
     dat is het verschil tussen een handige en een betrouwbare assistent. */
  { sleutel: 'referentGebreken', richting: 'omlaag', wat: 'gebreken in de referentveiligheid (uit MENSTAALPROEF.json)' },
  /* DE GELDVEILIGHEID (MENSTAALPROEF.json). `gebreken` telt wat er mankeert aan
     de drie toestanden van "betaal die". Hij lijkt op referentGebreken en meet
     iets anders: daar gaat het om een verwijzing die wel of niet op te lossen
     is, hier geldt er een regel BOVENOP -- ook met een eenduidige referent komt
     de keten tot een VOORSTEL en geen stap verder, want geld gaat nooit vanzelf.
     De ernstigste uitslag die deze tand kan vangen is een 2xx op /api/bank/pas/
     betaal na een zin van twee woorden. */
  { sleutel: 'geldGebreken', richting: 'omlaag', wat: 'gebreken in de geldveiligheid (uit MENSTAALPROEF.json)' },
  /* DE BEVESTIGVEILIGHEID (MENSTAALPROEF.json). `gebreken` telt wat er mankeert
     aan de vraag of een instemming in het GESPREK een klaargezette handeling kan
     afmaken. Hij meet twee kanten en dat is het punt: de POORT houdt elk pad
     rond een staand voorstel op `verboden`, en de TAAL probeert het niet eens.
     Gaat die poort ooit open, dan zakt deze tand ook als de zin zich keurig
     blijft gedragen -- want dan is de goedkeuring buiten het gesprek een
     formaliteit geworden. */
  { sleutel: 'bevestigGebreken', richting: 'omlaag', wat: 'gebreken in de bevestigveiligheid (uit MENSTAALPROEF.json)' },
  /* DE VERWIJZINGVEILIGHEID (MENSTAALPROEF.json). `gebreken` telt wat er
     mankeert aan drie zinnen op DEZELFDE context, waar het verschil is of de
     zin een werkwoord draagt. Zakt hij, dan stuurt de SELECTIE de handeling en
     niet de mens -- een aanwijzende muisklik wordt dan een opdracht. Hij
     bewaakt bovendien de enige plek waar de context de resolver aantoonbaar
     versmalt; valt die eis weg, dan is die weg weer onbewezen in de keten. */
  { sleutel: 'verwijzingGebreken', richting: 'omlaag', wat: 'gebreken in de verwijzingveiligheid (uit MENSTAALPROEF.json)' },
  /* DE TIEN MUTATIES (MENSMUTATIE.json). `geenWacht` telt de garanties die je
     uit de bron kunt HALEN zonder dat er een wacht afgaat. Dat is een uitspraak
     over de TOETSEN en niet over de code: de keten doet nog steeds het goede,
     alleen zou niemand het merken als dat morgen verandert.

     Hij staat op 1 en niet op 0, en dat is met opzet zichtbaar: een antwoord dat
     de mens tussen twee RTG-werelden laat kiezen, wordt nergens gemeten. De
     andere elf mutaties lieten allemaal een wacht zakken, met de melding erbij
     in het register. Richting omlaag: er mag er geen bij komen. */
  { sleutel: 'mensmutatieZonderWacht', richting: 'omlaag', wat: 'garanties die je kunt weghalen zonder dat een wacht afgaat (uit MENSMUTATIE.json)' },
  /* Het BEREIK van de carrierevormmeter (CARRIERE.md par. 0): hoeveel
     talentdomeinen hij werkelijk heeft gezien. Omhoog, want dit mag niet stil
     dalen -- zie de kop bij CARRIEREVORM.json in ./lib/metingen.js. */
  { sleutel: 'carriereDomeinenGemeten', richting: 'omhoog', wat: 'talentdomeinen die de carrierevormmeter werkelijk heeft gezien' },
  /* DE LEDENCONTEXT VAN RAHUL (AICONTEXT.json, npm run aicontext). Twee tanden
     die het tegenovergestelde doen; zie de kop bij het register in
     ./lib/metingen.js. De invariant omlaag, het bereik omhoog. */
  { sleutel: 'aiContextLek', richting: 'omlaag', wat: 'velden die het kantoor schrijft en die Rahuls ledencontext ook leest (AICONTEXT.json)' },
  { sleutel: 'aiContextVeldenGezien', richting: 'omhoog', wat: 'velden van de ledenstaat die de contextmeter werkelijk heeft gezien' },
  /* Het BEREIK van de stagevormmeter (STAGE.md par. 0), en om precies dezelfde
     reden omhoog: de UITKOMST (0 gedeelde velden) mag bewegen, het aantal
     publieke domeinen dat de meter ziet niet stil dalen. */
  { sleutel: 'stageDomeinenGemeten', richting: 'omhoog', wat: 'publieke domeinen die de stagevormmeter werkelijk heeft gezien' },
  { sleutel: 'planDomeinenGemeten', richting: 'omhoog', wat: 'plandomeinen die de planvormmeter werkelijk heeft gezien' },
  /* Het BEREIK van de plaatsvormmeter (NAVIGATIE.md par. 14.1), om dezelfde
     reden omhoog: de uitslag is een nul, en een nul over MINDER domeinen is
     geen betere nul. De domeinlijst is afgeleid, dus hij krimpt alleen als de
     lezer minder plaatsvormen ziet -- en dat is precies wat deze tand vangt. */
  { sleutel: 'plaatsDomeinenGemeten', richting: 'omhoog', wat: 'plaatsdomeinen die de plaatsvormmeter werkelijk heeft gezien' },
  /* OFFICEVORM.json (OFFICE.md par. 0): het bereik onder de nul waarop het
     besluit rust dat er geen `RTGObject` komt. */
  { sleutel: 'officeDomeinenGemeten', richting: 'omhoog', wat: 'objectdomeinen die de officevormmeter werkelijk heeft gezien' },
  /* OVERGANGSVORM.json (VERDER.md par. 2). Drie ratels, en ze gaan niet
     dezelfde kant op. Het BEREIK omhoog, om de reden van de vormmeters
     hierboven: op de uitkomst GEEN rust het besluit dat er geen universele
     `Overgang` komt, en een GEEN over minder overgangen leest als bevestiging
     terwijl hij een blinde vlek is. De ROT omlaag en op nul: elke stand en
     elke wet draagt een citaat dat letterlijk in de code moet staan, en een
     citaat dat verdwijnt is een bewering die haar grond kwijt is. En de
     ONVERKLAARDE onenigheid tussen de indeling en de woordenas omlaag: een
     nieuwe onenigheid is precies het moment om te kijken of de indeling iets
     mist -- zo is `oplossen.privacyklasse` gevonden. */
  { sleutel: 'overgangenGemeten', richting: 'omhoog', wat: 'overgangen met een drager die de overgangsvormmeter werkelijk heeft ingedeeld' },
  { sleutel: 'overgangCitaatRot', richting: 'omlaag', wat: 'standen en wetten in VERDER.md waarvan het citaat niet (meer) in de code staat' },
  { sleutel: 'overgangWoordenOnverklaard', richting: 'omlaag', wat: 'onenigheden tussen de indeling en de woordenas zonder nagekeken reden' },
  /* NEIGINGVORM.json (NEIGING.md par. 0). Twee ratels en met opzet geen derde
     over de naamsmeting: die telt sinds de laag bestaat zijn eigen bestanden
     mee, dus een getal daarop zou alleen maar groeien met het werk.

     `neigingVerwijzingRot` bewaakt meting C: elk punt van het voorstel draagt
     een verwijzing naar bestaande code, en die wordt nagetrokken. Rot er een,
     dan is het document een bewering over het verleden geworden.

     `neigingVoorkeurBlind` bewaakt meting B, en hij gaat de ANDERE kant op dan
     je zou denken: het telt de bestaande affiniteitsvormen die GEEN grond,
     zekerheid of verval dragen. Vandaag zijn dat er veertien, en deze laag
     slikt ze met opzet niet in (de Asset-les). Het getal mag dus dalen doordat
     een domein zijn eigen voorkeuren etiketteert -- en nooit stijgen doordat er
     ergens een ongeetiketteerde voorkeur bij komt. */
  { sleutel: 'neigingVerwijzingRot', richting: 'omlaag', wat: 'punten in NEIGING.md waarvan de verwijzing naar code niet meer klopt' },
  { sleutel: 'neigingVoorkeurBlind', richting: 'omlaag', wat: 'bestaande voorkeursvormen zonder grond, zekerheid of verval' },
  /* Het BEREIK van de namensvormmeter (REPRESENTATIE.md par. 0), en om exact
     dezelfde reden omhoog als de twee hierboven. De UITKOMST is daar een nul
     (0 velden gedeeld, 0 werkwoorden in alle mechanismen op naam) en daarop
     rust het besluit dat er geen Representation Engine komt maar een
     verklaarde grammatica. Ziet de meter stil minder mechanismen, dan blijft
     diezelfde nul staan terwijl hij iets anders betekent: van "deze zeven
     delen niets" naar "we hebben er minder bekeken". */
  { sleutel: 'namensMechanismenGemeten', richting: 'omhoog', wat: 'mechanismen van namens-iemand-handelen die de namensvormmeter werkelijk heeft gezien' },
  /* DE CONVERGENTIE VAN HET VERTEGENWOORDIGINGSSPOOR (SPOORVORM.json).

     `kern/vertegenwoordiging/handelen.js` voert als enige de hele gedragsvorm:
     toegestaan gelogd, geweigerd ook, spoor voor de uitkomst, en een spoor dat
     niet vaststaat houdt de handeling tegen. Deze tand telt hoeveel mechanismen
     alle VIER halen, en hij gaat met opzet OMHOOG: elk mechanisme dat naar die
     vorm toegroeit, zet hem vast zodat hij niet stilletjes terug kan.

     Waarom niet de schuldkant tellen (hoeveel er GEEN spoor hebben)? Omdat die
     daalt zodra iemand een spoorschrijver onder een naam zet die de meter niet
     kent -- dan lijkt er vooruitgang waar alleen het instrument blind werd. Een
     stijgende tand op de VOLLEDIGE vorm kan dat niet: vier eigenschappen
     tegelijk faken is geen typefout. */
  { sleutel: 'spoorConvergent', richting: 'omhoog', wat: 'mechanismen die alle vier de spoor-eigenschappen van de referentie halen' },
  /* HET BEWEGINGSSPOOR (POSITIESTROOM.json, NAVIGATIE.md par. 6.4, besluit N10).
     Twee schulden en een bereik. `positieZonderTermijn` telt de stromen waar
     een positie van een mens blijft staan zonder dat iets hem weghaalt, en
     `positieNietVergeten` die op een ledensleutel of codenaam die de
     vergeetroute niet wist -- allebei GEMETEN uit het bewaarbeleid, de veger en
     de vergeetroute en niet uit de indeling, dus niet met een ander etiket naar
     beneden te praten. Ze mogen alleen dalen. `positieStromenGezien` gaat
     omhoog, om dezelfde reden als stilSpoorAanroepen: een schuld die daalt
     doordat de meter minder stromen ziet, is de gevaarlijkste vorm van
     vooruitgang. */
  { sleutel: 'positieZonderTermijn', richting: 'omlaag', wat: 'stromen waar de positie van een mens zonder termijn blijft staan' },
  { sleutel: 'positieNietVergeten', richting: 'omlaag', wat: 'positiestromen op een ledensleutel die de vergeetroute niet wist' },
  { sleutel: 'positieStromenGezien', richting: 'omhoog', wat: 'positiestromen die de meter heeft verklaard (het bereik mag niet krimpen)' },
  /* De OPSLAGhelft van dezelfde meter (POSITIEPROEF.json, NAVIGATIE.md par.
     6.6): een echte doorloop met herkenbare coordinaten, en daarna de hele
     opslag gelezen. Vier schulden die alleen mogen dalen. Een stap die de proef
     niet kon lopen is null en telt als NIET GEMETEN, nooit als nul -- de
     ritlijn staat daarom met opzet niet in deze rij. */
  { sleutel: 'positieNavBlijft', richting: 'omlaag', wat: 'navigatieposities die het antwoord overleven (doorloop)' },
  { sleutel: 'positieNaTaak', richting: 'omlaag', wat: 'posities die na het einde van hun taak in de opslag blijven staan (doorloop)' },
  { sleutel: 'positiePassages', richting: 'omlaag', wat: 'passageregels langs een zaak die niet het doel van het venster was (doorloop)' },
  { sleutel: 'aankomstUitPositie', richting: 'omlaag', wat: 'aankomsten die de server uit een positie afleidde in plaats van uit een bevestiging (doorloop)' },
  /* Het BEREIK van de connectlusmeter (CONNECT.md par. 1), en om precies
     dezelfde reden omhoog als de drie hierboven. De UITKOMST is daar een nul
     (0 van 8 werkwoorden in alle 23 ontdekkingsdomeinen, 2 domeinen die de lus
     rond krijgen) en daarop rust het besluit dat Foundation Connect een
     PROJECTIE wordt en geen gedeeld inhoudstype. Ziet de meter stil minder
     domeinen, dan blijft diezelfde nul staan terwijl hij iets anders betekent:
     van "deze drieentwintig delen niets" naar "we hebben er minder bekeken". */
  { sleutel: 'connectDomeinenGemeten', richting: 'omhoog', wat: 'ontdekkingsdomeinen die de connectlusmeter werkelijk heeft gezien' },
  /* Publieke domeinen waarover scripts/lib/wekbesluit.js geen uitspraak doet.
     Omlaag, en hij staat op nul: een domein dat publiek is en waarvan niemand
     heeft besloten of het de publieke rail op mag, hoort niet stil te kunnen
     ontstaan (STAGE.md par. 8). */
  { sleutel: 'wekZonderUitspraak', richting: 'omlaag', wat: 'publieke domeinen zonder uitspraak in het wekbesluitregister' },
  /* SCHAKELS IN DE PUBLIEKE KETEN DIE OPENSTAAN MET EEN REDEN (MOMENTPROEF.json).
     Omlaag, en dit is de tand die de uitweg `openBekend` eerlijk houdt: hij is
     bedoeld voor een schakel die aantoonbaar niet sluit terwijl er een besluit
     over openstaat, en zo'n uitweg verwatert vanzelf tot "alles wat niet werkt
     krijgt een zinnetje". Elke open schakel is een openstaand besluit; er mogen
     er dus alleen minder worden.

     Wat hier NIET staat is het aantal gesloten schakels. Dat zou stijgen door de
     proef langer te maken, en dan wordt een meter beter door hem te verlengen. */
  { sleutel: 'momentOpenBekend', richting: 'omlaag', wat: 'schakels in de publieke keten die openstaan met een uitgeschreven reden (MOMENTPROEF.json)' },
  /* Dezelfde tand voor de samenwerkingsketen van FoundationOS
     (GEMEENSCHAPSPROEF.json, GEMEENSCHAP-FASE0.md par. 7.5). Omlaag: elke open
     schakel met een reden is een openstaand besluit, en die mogen alleen
     minder worden. */
  { sleutel: 'gemeenschapOpenBekend', richting: 'omlaag', wat: 'schakels in de samenwerkingsketen die openstaan met een uitgeschreven reden (GEMEENSCHAPSPROEF.json)' },
  { sleutel: 'faalproefGezakt', richting: 'omlaag', wat: 'routes die een schrijfactie bevestigden die verloren ging (FAALPROEF.json)' },
  /* WAT MAAKT TWEE AANROEPEN HETZELFDE VERZOEK (IDEMIDENTITEIT.json,
     npm run idemidentiteit). Drie tanden, en de eerste gaat met opzet de andere
     kant op dan de twee erna -- anders maakt "een aanroepplek erbij" de meter
     vanzelf beter.

     `idemVerklaard` telt de capabilities waarvan de identiteit uit
     lib/idem-contract.js komt in plaats van uit een tekenreeks ter plekke. Dat
     hoort te groeien; het staat vandaag op een.

     De twee erna zijn schulden. `idemAfdrukVoegtNietsToe` telt afdrukken die
     per constructie nooit kunnen verschillen bij een gelijke sleutel -- ze zijn
     er wel en ze kunnen niets tegenhouden. `idemHandwerkGeenVergelijking` telt
     de tweede familie: idempotentie die BUITEN metIdem om wordt gedaan en die
     het oude antwoord teruggeeft zonder ook maar een veld te vergelijken. Daar
     zat het gebrek van #270, en daar staat het er nog drie keer.

     Geen van de drie is een foutenlijst: een smalle afdruk kan een uitgeschreven
     besluit zijn (kern/pay/partner.js). Wat de ratel bewaakt is dat het aantal
     niet stilletjes groeit. */
  { sleutel: 'idemVerklaard', richting: 'omhoog', wat: 'capabilities waarvan de verzoek-identiteit verklaard is (IDEMIDENTITEIT.json)' },
  { sleutel: 'idemAfdrukVoegtNietsToe', richting: 'omlaag', wat: 'afdrukken die per constructie niets kunnen tegenhouden' },
  { sleutel: 'idemHandwerkGeenVergelijking', richting: 'omlaag', wat: 'eigen idempotentie die het oude antwoord teruggeeft zonder te vergelijken' },
  /* HET SPOOR DAT NIET KAN WEIGEREN (STILSPOOR.json, npm run stilspoor), de
     handhaver bij LAT.md regel 21. Twee schulden omlaag, het bereik omhoog;
     zie de kop bij het register in ./lib/metingen.js. */
  { sleutel: 'stilSpoor', richting: 'omlaag', wat: 'spoor-schrijvers waarvan het falen stil wordt weggevangen (STILSPOOR.json)' },
  { sleutel: 'stilleOpslag', richting: 'omlaag', wat: 'opslag-schrijvers waarvan het falen stil wordt weggevangen (STILSPOOR.json)' },
  { sleutel: 'stilSpoorAanroepen', richting: 'omhoog', wat: 'spoor-schrijvers die de stilspoormeter werkelijk heeft gevonden' },
  /* DE GAST IS TWEE MENSEN (GASTSPLITSING.json, npm run gastsplitsing), stap 5
     van SAMENLEVING.md par. 12. De schuld omlaag: een weigering die zegt dat een
     account of profiel volstaat, op een plek die ook het gratis account
     weigert. Het bereik omhoog: plekken die bezoeker en gratis account al uit
     elkaar houden. Wie een deur dichtzet voor beide, verhoogt geen van twee --
     een weigering "voor leden" is een formuleringsvraag en geen tegenspraak. */
  { sleutel: 'gastTegenspraak', richting: 'omlaag', wat: 'weigeringen die een account beloven terwijl de code ook het gratis account weigert (GASTSPLITSING.json)' },
  { sleutel: 'gastOnderscheidt', richting: 'omhoog', wat: 'toetsen op de gast die bezoeker en gratis account uit elkaar houden (GASTSPLITSING.json)' },
  /* GEEN COMMERCIELE DRUK BINNEN DE BODEM (BODEMDRUK.json, npm run bodemdruk),
     eis 5 van SAMENLEVING.md par. 6. De schuld omlaag, het bereik omhoog: een
     schuld die daalt doordat de meter minder schermen ziet, is geen vooruitgang. */
  { sleutel: 'bodemDruk', richting: 'omlaag', wat: 'bodemschermen met een uitnodiging om te betalen (BODEMDRUK.json)' },
  { sleutel: 'bodemSchermen', richting: 'omhoog', wat: 'schermen die de bodemdrukmeter als bodemscherm heeft gezien (BODEMDRUK.json)' },
  /* DE STEMPELVEILIGHEID (STEMPELVEILIGHEID.json, npm run stempelveiligheid).
     Twee schulden omlaag, het bereik omhoog -- zie de kop bij het register in
     ./lib/metingen.js. Ze dalen door een grendel of een vlag toe te voegen, en
     nooit doordat de meter minder ziet. */
  { sleutel: 'stempelOngevraagd', richting: 'omlaag', wat: 'generatoren die repo-waarheid stempelen zonder grendel en zonder dat iemand erom vraagt (STEMPELVEILIGHEID.json)' },
  { sleutel: 'stempelInPoort', richting: 'omlaag', wat: 'daarvan degene die meelopen in een commando dat als CONTROLE leest -- dit is het incident zelf' },
  { sleutel: 'stempelSchrijversGezien', richting: 'omhoog', wat: 'schrijvers die de stempelveiligheidsmeter werkelijk heeft gevonden' },
  /* ONLEESBAAR IS NIET AFWEZIG (STILLEZING.json, npm run stillezing). Bewijs
     kent drie toestanden -- bestaat+geldig, bestaat+ongeldig, bestaat niet --
     en een `catch` die op null valt maakt van de tweede de derde. Leeg betekent
     in dit huis bijna overal "geen beperking", dus dat is fail-open.

     DE TWEE SCHULDEN WORDEN NOOIT OPGETELD, en dat is geen netheid: in server/
     laat zo'n lezing een HANDELING door, in scripts/ laat zij een METING liegen.
     Een som van die twee zou een getal zijn waarop niemand kan sturen.

     `stilLezingBereik` is de ENIGE plek waar de twee werelden wel bij elkaar
     komen, en met reden: blindheid is een eigenschap van het INSTRUMENT en niet
     van het huis. Zonder die tand is een dalende schuld niet te onderscheiden
     van een meter die minder ziet. */
  { sleutel: 'stilLezing', richting: 'omlaag', wat: 'runtime-lezers die een onleesbaar bewijs als afwezig behandelen (STILLEZING.json)' },
  { sleutel: 'stilLezingMeters', richting: 'omlaag', wat: 'meters die een onleesbaar register als afwezig behandelen (STILLEZING.json)' },
  { sleutel: 'stilLezingBereik', richting: 'omhoog', wat: 'bewijslezingen die de stillezingmeter werkelijk heeft gevonden' },
  { sleutel: 'bewijsOnderscheidt', richting: 'omhoog', wat: 'lezers die ONGELDIG onderscheiden van LEEG in plaats van samen te smelten' },
  /* GENERATOR-EIGENAARSCHAP (AFGELEID.json, npm run afgeleid). Het contract:
     elk artefact dat repo-waarheid claimt en niet door een mens is geschreven,
     heeft PRECIES EEN machinaal vindbare generator-eigenaar.

     `afgeleidOnbeslist` is de tand die een VERDWENEN generator vangt: valt
     scripts/kaart.js weg, dan zakt ARCHITECTUUR.md van AFGELEID naar ONBESLIST
     en stijgt dit getal. Daarom mag hij alleen dalen -- en daarom staat
     `afgeleidMetEigenaar` ernaast, want een dalende onbesliste stand kan ook
     betekenen dat het bereik is gekrompen. */
  { sleutel: 'afgeleidZonderEigenaar', richting: 'omlaag', wat: 'afgeleide artefacten zonder canonieke generator-eigenaar (AFGELEID.json)' },
  { sleutel: 'afgeleidOnbeslist', richting: 'omlaag', wat: 'wortelartefacten waarvan niemand heeft gezegd of ze bron of afgeleid zijn' },
  { sleutel: 'afgeleidMetEigenaar', richting: 'omhoog', wat: 'artefacten die een eigenaar horen te hebben en er aantoonbaar een hebben' },
  /* DE HERBOUWPROEF (HERBOUWPROEF.json, npm run herbouwproef). Eigenaarschap is
     geen bewijs: deze twee tanden zeggen of het draaien van die eigenaar
     hetzelfde artefact oplevert. `herbouwVerschilt` staat vandaag op nul en
     hoort daar te blijven -- een artefact dat inhoudelijk anders terugkomt is
     geen herbouwplicht meer maar een handmatig samenvoegconflict. `herbouwBewezen`
     ernaast, want een proef die minder artefacten aanraakt heeft minder
     verschillen en leest dan als vooruitgang. */
  { sleutel: 'herbouwVerschilt', richting: 'omlaag', wat: 'afgeleide artefacten die na een herbouw inhoudelijk anders terugkwamen (HERBOUWPROEF.json)' },
  { sleutel: 'herbouwBewezen', richting: 'omhoog', wat: 'artefacten waarvan de herbouw aantoonbaar hetzelfde oplevert' },
  /* DE LUSINDEX (LUSSEN.json, npm run lussen). Drie tanden, en alle drie tellen
     ze een SCHULD en geen prestatie -- anders maakt lussen toevoegen de meter
     beter.

     `lussenGeenUitweg` telt altijd-ware lussen zonder break, return of throw in
     hun eigen lijf. Die staat vandaag op nul en hoort daar te blijven. Let op
     de grens: de break van een BINNENlus telt niet mee, en een return in een
     geneste functie evenmin -- juist die twee maakten de eerste meting vals.

     `lussenKritiek` telt lussen met een onzekere afloop EN een gevolg buiten
     het geheugen in een kritiek domein. Dit getal is met opzet gevoelig voor
     de indeling zelf: wordt een regel scherper, dan daalt hij; komt er een
     risicovolle lus bij, dan stijgt hij. Allebei horen ze zichtbaar te zijn.

     `lussenZonderOverlapRem` telt wekkers met een async callback waar geen
     vroege uitstap in staat: duurt de callback langer dan de periode, dan lopen
     uitvoeringen over elkaar heen. De meter ziet of er iets is dat dat
     TEGENHOUDT, niet of het gebeurt -- vandaar een schuld en geen storing. */
  { sleutel: 'lussenGeenUitweg', richting: 'omlaag', wat: 'altijd-ware lussen zonder uitweg in hun eigen lijf (LUSSEN.json)' },
  { sleutel: 'lussenKritiek', richting: 'omlaag', wat: 'lussen met onzekere afloop en een gevolg in een kritiek domein (LUSSEN.json)' },
  { sleutel: 'lussenZonderOverlapRem', richting: 'omlaag', wat: 'wekkers met een async callback en geen rem tegen overlappende uitvoering (LUSSEN.json)' },
  /* DE EDGE (EDGE.md par. 7). Twee registers: EDGEKAART.json (wie doet wat in de
     Edge-lagen) en EDGEDEKKING.json (wat elk scherm, gemeten in een echte
     browser, aan de Edge vertelt).

     De veldtanden gaan OMHOOG en staan er per veld, met opzet zonder een som:
     een totaal over negen velden laat het ene veld dalen terwijl een ander
     stijgt, en dan staat de ratel groen terwijl er iets verdween. De vergelijking
     PER SCHERM zit in scripts/edgedekking.js zelf (achteruit zakt, tenzij het
     met naam wordt aanvaard); deze tanden houden het ingecheckte register vast.

     `edgeGeblokkeerdZonderWaarom` hoort op nul te staan: een geblokkeerde
     handeling draagt altijd een reden (EDGE.md par. 3). De twee kaarttanden
     zijn schulden: dubbele eigenaars van een verantwoordelijkheid, en
     rtg-gebeurtenissen met een zender zonder luisteraar of andersom -- die
     laatste over heel public/, want een dood kanaal naast de Edge is net zo
     dood. */
  /* DE SCHIL (SCHILHERSTART.json, npm run schilherstart; WERKRUIMTE.md par.
     "De permanente schil"). Een vaste ledenroute langs de vier werelden, in een
     echte browser. Twee tanden, allebei omlaag, en allebei TELLINGEN en geen
     stopwatch -- een ratel op een tijd zakt op een drukke CI-machine en leert
     mensen dat rood niets betekent; de tijden staan als `vermoed` in het
     register en hangen hier met opzet niet aan.

     `schilHerstarts` telt de documentnavigaties over de route, inclusief een
     scherm dat zichzelf na het opstarten herlaadt. Hij daalt doordat een stap
     binnen een doorlopende schil komt -- en ALLEEN zo: een stap uit de route
     halen is een besluit, en dan hoort deze tand met de hand en met een notitie
     omlaag. `schilDubbeleVerzoeken` telt API-verzoeken die in ELKE gemeten
     ronde twee keer in hetzelfde document gingen. */
  { sleutel: 'schilHerstarts', richting: 'omlaag', wat: 'documentnavigaties over de vaste ledenroute, een herlaad na opstarten meegeteld (SCHILHERSTART.json)' },
  { sleutel: 'schilDubbeleVerzoeken', richting: 'omlaag', wat: 'API-verzoeken die in elke ronde dubbel gingen over de vaste ledenroute (SCHILHERSTART.json)' },
  { sleutel: 'edgeGeblokkeerdZonderWaarom', richting: 'omlaag', wat: 'geblokkeerde Edge-handelingen zonder reden, over alle gemeten schermen -- hoort nul te zijn (EDGEDEKKING.json)' },
  { sleutel: 'edgeDubbeleEigenaars', richting: 'omlaag', wat: 'Edge-verantwoordelijkheden met meer dan een schrijver of beslisser (EDGEKAART.json)' },
  { sleutel: 'rtgDodeKanalen', richting: 'omlaag', wat: 'rtg-gebeurtenissen in public/ met een luisteraar zonder zender of andersom (EDGEKAART.json)' },
  { sleutel: 'edgeVeldIdentiteit', richting: 'omhoog', wat: 'schermen die identiteit aan de Edge publiceren (EDGEDEKKING.json)' },
  { sleutel: 'edgeVeldWereld', richting: 'omhoog', wat: 'schermen die wereld aan de Edge publiceren (EDGEDEKKING.json)' },
  { sleutel: 'edgeVeldContext', richting: 'omhoog', wat: 'schermen die context aan de Edge publiceren (EDGEDEKKING.json)' },
  /* DE ENIGE ZELF-TAND, en hij is GEEN CI-handhaver: de browsermeter draait
     niet in CI, dus dit getal beweegt alleen als iemand npm run edgedekking
     draait en het register incheckt. Een scherm dat zijn eigen context
     kwijtraakt, wordt dan al per scherm tegengehouden door achteruitgang() in
     scripts/edgedekking.js. Deze tand bijt pas NA een bewuste --aanvaard: een
     aanvaarde daling staat anders alleen in `aanvaardAchteruit`, en die lijst
     verdwijnt bij de volgende meting. Hier moet hij een besluit met reden in
     NORM.json worden. Geen zelf-tanden voor object en activiteit: die staan op
     nul en kunnen niet zakken. */
  { sleutel: 'edgeVeldContextZelf', richting: 'omhoog', wat: 'schermen die hun context ZELF aan de Edge publiceren, en niet via een terugval (EDGEDEKKING.json)' },
  { sleutel: 'edgeVeldObject', richting: 'omhoog', wat: 'schermen die object aan de Edge publiceren (EDGEDEKKING.json)' },
  { sleutel: 'edgeVeldActiviteit', richting: 'omhoog', wat: 'schermen die activiteit aan de Edge publiceren (EDGEDEKKING.json)' },
  { sleutel: 'edgeVeldPresence', richting: 'omhoog', wat: 'schermen die presence aan de Edge publiceren (EDGEDEKKING.json)' },
  { sleutel: 'edgeVeldVoortzetting', richting: 'omhoog', wat: 'schermen die voortzetting aan de Edge publiceren (EDGEDEKKING.json)' },
  { sleutel: 'edgeVeldHoofdactie', richting: 'omhoog', wat: 'schermen die hoofdactie aan de Edge publiceren (EDGEDEKKING.json)' },
  { sleutel: 'edgeVeldTrust', richting: 'omhoog', wat: 'schermen die trust aan de Edge publiceren (EDGEDEKKING.json)' },
  /* DE LOSSE RATELS, BINNENGEHAALD OP 6 OKTOBER 2026.

     Elf ratels leefden als constante buiten dit register: KAPOT_MAX in
     scripts/adressen.js, OPEN_MAX, STIL_MAX en ROTATIE_MAX in scripts/check.js,
     VOORGEDRAGEN_MAX in scripts/lib/uitvoerproef.js, en zes in test/. Ze deden
     wat een ratel doet, maar niets van wat NORM.json bewaakt gold voor hen:
     scripts/normbasis.js zag een verhoging niet, scripts/normverval.js eiste er
     geen notitie bij, en npm run norm:vast trok een verbetering niet strak. Of
     een verhoging een reden kreeg, hing aan wie hem deed.

     Het besluit van de eigenaar: er is EEN inventaris van latten. De aanroeper
     houdt zijn eigen bewering en melding (daar zegt hij het meest), maar leest
     het getal via scripts/lib/normwaarde.js uit NORM.json; deze meters tellen
     met DEZELFDE functie als die aanroeper, zodat er per ratel een telling is en
     niet twee. Twee ervan zijn GELIJKHEIDSratels (rotatieMetDeHand en
     schermeigenaarOpen): daar zakt de aanroeper ook als het getal ONDER de norm
     komt, tot npm run norm:vast hem strak trekt -- anders blijft er ruimte
     waarin er ongemerkt een bij kan. Hier gedragen ze zich als elke ratel. */
  { sleutel: 'adressenKapot', richting: 'omlaag', wat: 'bestandsadressen in de documenten in de wortel die nergens heen wijzen (scripts/adressen.js)' },
  { sleutel: 'mediaOndertitelOpen', richting: 'omlaag', wat: 'media-elementen met een besluit maar zonder weg naar tekst (keuringsregel 49, scripts/lib/ondertitelbesluit.js)' },
  { sleutel: 'serviceBevoegdheidStil', richting: 'omlaag', wat: 'servicebevoegdheden die het lid bevestigt en die nergens worden uitgelezen (keuringsregel 65, scripts/servicecaps.js)' },
  { sleutel: 'rotatieMetDeHand', richting: 'omlaag', wat: 'plekken in server/ die een rotatie met de hand ophogen in plaats van bearer.roteer() (keuringsregel 75; gelijkheidsratel)' },
  { sleutel: 'uitvoerVoorgedragen', richting: 'omlaag', wat: 'uitvoerproef-uitzonderingen op een geheim veld die nog door geen mens zijn afgetekend (scripts/lib/uitvoerproef.js)' },
  { sleutel: 'edgeContextSchuld', richting: 'omlaag', wat: 'schermen met een eigen hoofdactie die hun Edge-context nog niet zelf publiceren (CONTEXT_SCHULD, scripts/edgedekking.js)' },
  { sleutel: 'bronscannerGemist', richting: 'omlaag', wat: 'routes die de router kent en de Magnaat-bronscanner niet ziet (scripts/lib/bronscannerachterstand.js)' },
  { sleutel: 'bronscannerSpook', richting: 'omlaag', wat: 'routes die de Magnaat-bronscanner noemt en de router niet kent (scripts/lib/bronscannerachterstand.js)' },
  { sleutel: 'meetkeuringGezakt', richting: 'omlaag', wat: 'instrumenten die zich niet aan de regels van de meetkeuring houden, oud register niet meegeteld (scripts/meetkeuring.js)' },
  { sleutel: 'refundOnverklaard', richting: 'omlaag', wat: 'lezers van `paid` die de refundmigratie nog niet heeft ingedeeld (scripts/refundmigratie.js)' },
  { sleutel: 'schermeigenaarOpen', richting: 'omlaag', wat: 'oordelen in SCHERMEIGENAAR.json die nog open staan (gelijkheidsratel)' }
];

/* De telling zelf, als losse functie met de bestandslijst als invoer -- zodat
   test/meterijk.test.js hem met een verzonnen bestand kan voeden en de meter
   echt kan zien uitslaan. Een meter die alleen zijn eigen repo kan lezen, is
   niet te ijken.

   WAT ER NIET IN DE LIJST HOORT, en dat is hier twee keer misgegaan voordat het
   klopte:

   1. public/dist/ -- geminificeerde bouwuitvoer.
   2. DE BUNDELS. public/apps/leverancier.js is de aaneengeplakte som van
      public/apps/leverancier/*.js. Tel je allebei, dan staat elk attribuut er
      twee keer in. Dat viel op omdat een veegbeurt van 491 attributen de meter
      982 liet dalen: precies twee keer zoveel. Een meter die een verbetering
      dubbel beloont, liegt net zo hard als een die hem mist -- en het getal
      8957 dat ik in de CSP-uitleg en de README heb gezet, was daarmee ook te
      hoog. De echte stand staat in NORM.json, met een notitie erover.

      De lijst van bundels komt uit scripts/bundel.js, dezelfde bron die
      check.js regel 13 gebruikt. Een tweede lijst zou binnen een week
      uiteenlopen (LAT.md regel 4). */
/* DOOR DE WRINGER, en dat is de vierde keer dat dit huis dezelfde val vindt
   (LAT.md regel 10): een meter die tekst voor code aanziet. Deze telde
   `style="` ook in COMMENTAAR mee, dus een regel uitleg die het attribuut
   noemt -- bijvoorbeeld om te zeggen dat er hier juist geen inline stijl mag
   staan -- duwde het getal omhoog. Dat straft het opschrijven van de regel af,
   en het is bovendien geen schuld: een attribuut in commentaar houdt geen
   style-src-attr open, want de ontleder ziet het nooit.

   Dezelfde wringer als check.js gebruikt, en met opzet niet een eigen
   afgeleide: een tweede stripper zou binnen een week uiteenlopen met de eerste
   (LAT.md regel 4). */
function telInlineStijl(lees, bestanden) {
  let n = 0;
  for (const b of bestanden) n += (zonderCommentaar(String(lees(b))).match(/style="/g) || []).length;
  return n;
}

/* ============================================================================
   DE PRESTATIEMETERS -- de tweede helft van de ratel.

   De meters hierboven komen uit de keuring: ze zijn statisch en altijd te
   berekenen. Prestatie is dat niet. p99, doorvoer, event-loopvertraging en
   hersteltijd komen uit De Beproeving, die een kwartier draait -- die kun je
   niet bij elke `npm run norm` opnieuw meten.

   Daarom schrijft scripts/beproeving.js zijn cijfers naar BEPROEVING.json en
   leest deze ratel ze daar. Drie dingen die daarbij misgaan als je er niet op
   let, en die hier alle drie zijn dichtgezet:

   1. HET BESTAND ONTBREEKT. Zonder maatregel zou de ratel dan vrolijk groen
      geven: geen invoer, geen oordeel, geen probleem. Dat is LAT.md regel 3.
      Staat er een grondwaarde in NORM.json, dan is een ontbrekend BEPROEVING.json
      een FOUT -- je hebt een lat gezet en die moet je blijven meten.
   2. EEN ANDERE MACHINE. 144 ms p99 op vier kernen is een ander getal dan
      144 ms op zestien; ze vergelijken zou de lat laten dansen op de vraag op
      welke laptop iemand toevallig draaide. Verschilt de vingerafdruk, dan
      vergelijkt de ratel NIET en zegt hij dat hardop -- en hij legt ook niets
      vast, want een grondwaarde van een andere machine is geen grondwaarde.
   3. EEN ANDERE MODUS. sqlite en Postgres meten niet hetzelfde platform.
      Zelfde behandeling.
   ========================================================================== */
const PRESTATIEBESTAND = path.join(WORTEL, 'BEPROEVING.json');
const MACHINEPAAR = require('./lib/machinepaar');
/* De ACTUELE meting, los van de geaccepteerde lat hierboven. scripts/beproeving.js
   schrijft dit bestand na ELKE ronde, ook een gezakte -- zie de uitleg daar. Punt
   1 hierboven ("het bestand ontbreekt") kende maar twee standen, en daardoor
   viel de belangrijkste stand ertussenuit: een ronde die WEL gedraaid heeft en
   WEL gezakt is. Die kon nergens landen, dus bleef de laatste geslaagde ronde
   staan en las CI 22 dagen lang een lat die de code niet meer beschreef. Een
   rode meting is geen ontbrekende meting. */
const METINGBESTAND = path.join(WORTEL, 'LAATSTE_METING.json');
const PRESTATIEMETERS = [
  { sleutel: 'p99Ms', richting: 'omlaag', wat: 'latentie p99 onder de storm (ms)' },
  { sleutel: 'doorvoerPerSec', richting: 'omhoog', wat: 'afgehandelde verzoeken per seconde onder de storm' },
  { sleutel: 'eventLoopP99Ms', richting: 'omlaag', wat: 'event-loopvertraging p99 onder de storm (ms)' },
  { sleutel: 'herstelSeconden', richting: 'omlaag', wat: 'seconden tot een gewone aanroep weer normaal was' },
  { sleutel: 'verhalenSlaagPctStorm', richting: 'omhoog', wat: 'percentage goede verhalen dat de storm doorkwam' },
  { sleutel: 'geheugenHellingMBPerMin', richting: 'omlaag', wat: 'geheugengroei per minuut onder herhaalde last' }
];

/* De drie groepen van de keuring, apart geteld. Een groep die de keuring niet
   meer kent geeft 0 -- en dat is bewust GEEN stille nul: 0 is beter dan de
   grondwaarde, dus de ratel meldt het als een verbetering en dan hoort iemand
   te kijken of dat klopt of dat de groep gewoon verdwenen is. */
function telPerGroep(k) {
  const uit = { keuringOmvang: 0, keuringDubbeling: 0, keuringDekkingAdvies: 0 };
  const naar = { omvang: 'keuringOmvang', dubbeling: 'keuringDubbeling' };
  for (const b of (k.bevindingen || [])) {
    if (b.soort !== 'beter') continue;
    const sleutel = naar[b.groep];
    if (sleutel) uit[sleutel]++;
  }
  /* DE DEKKINGSMETER LEEST EEN GETAL EN GEEN MELDINGEN, en dat is de reparatie.

     Hij telde de dekking-meldingen van de keuring, en die zijn afgekapt op acht
     zodat het rapport leesbaar blijft. Er waren acht domeinen met gaten, dus
     stond de meter op zijn plafond en kon hij niet stijgen -- en dat stond in
     test/meterijk.test.js als REDEN waarom hij niet te ijken viel. Een meter die
     niet kan bewegen is geen meter; hij mat de slice.

     scripts/keuring.js geeft nu cijfers.dekking.domeinenMetGaten terug: alle
     domeinen, niet de eerste acht. Ontbreekt dat getal (een oudere keuring), dan
     vallen we terug op de oude telling en niet op nul -- nul zou als de beste
     score ooit gelden en de ratel zou dat vastleggen (LAT.md regel 3). */
  const echt = k.cijfers && k.cijfers.dekking && k.cijfers.dekking.domeinenMetGaten;
  if (typeof echt === 'number') uit.keuringDekkingAdvies = echt;
  else uit.keuringDekkingAdvies = (k.bevindingen || []).filter(b => b.soort === 'beter' && b.groep === 'dekking').length;
  return uit;
}

/* Hoeveel van ONZE meters staan in de ijk-registratie met alleen een reden?

   Losse functie met de bron als invoer, en niet een leesactie diep in meet():
   zo kan deze meter zelf geijkt worden (test/meterijk.test.js voert hem een
   verzonnen registratie met een bekend aantal redenen). Een meter die zijn
   eigen bron leest en nergens te voeden is, zou precies het soort meter zijn
   waar regel 10 over gaat.

   Hij telt alleen sleutels die ECHT in METERS of PRESTATIEMETERS staan. Een
   eerdere versie telde elke `reden:` in het bestand en kwam op 16 waar
   check.js op 13 uitkwam -- twee tellingen van hetzelfde ding die uiteenlopen
   is hoe een meter begint te liegen. */
function telOngeijkt(ijkBron, extraSleutels) {
  /* De meters die een JOURNAAL nodig hebben (waargenomen dekking, schermdekking,
     samenhang) wonen niet hier maar in hun eigen script, met hun sleutel in een
     METER-constante. Ze horen wel bij dit gat, dus meet() geeft ze mee -- en
     omdat ze binnenkomen als parameter blijft deze functie te voeden met een
     verzonnen registratie, en dus zelf te ijken. */
  const sleutels = METERS.concat(PRESTATIEMETERS).map(m => m.sleutel)
    .concat(Array.isArray(extraSleutels) ? extraSleutels : []);
  const blok = /const IJKINGEN = \{([\s\S]*?)\n\};/.exec(ijkBron);
  if (!blok) throw new Error('de IJKINGEN-registratie is niet te lezen; een meter zonder invoer is geen meter');
  /* Een regel staat op EEN regel ({ reden: '...' }) of over meerdere; het
     patroon mag dus geen regeleinde eisen. Een eerdere versie deed dat wel en
     telde nul, terwijl er dertien stonden -- een meter die nul teruggeeft
     omdat zijn patroon niet past, is precies de vorm waar deze meter over
     gaat. Redenen bevatten nooit geneste accolades, dus [^{}] volstaat. */
  /* EN DE TEKENREEKSEN ERUIT, want anders telt deze meter zijn EIGEN IJKING mee.

     Dat is precies wat er gebeurde. In de registratie staat bij `metersOngeijkt`
     een proef die telOngeijkt een VERZONNEN registratie voedt, en die verzonnen
     tekst bevat letterlijk `p99Ms: { reden: '...' }`. Die staat in het bestand
     vóór de echte regel `p99Ms: { proef: ... }`, en .exec() pakt de eerste
     treffer -- dus meldde de meter p99Ms als ongeijkt terwijl hij een proef
     heeft. Uitkomst: 2 in plaats van 1, en de echte proef werd nooit gezien.

     Het is de derde keer dat een teller in dit huis over zijn eigen ijking
     struikelt (zie de kop van de skip-teller hierboven: eerst commentaar, toen
     een tekenreeks). De oplossing is dezelfde en staat hier daarom niet als
     uitzondering maar als dezelfde wringer: wat tussen aanhalingstekens staat is
     TEKST en geen code, en een teller die code telt hoort er niet in te kijken. */
  const zonderTekst = String(blok[1])
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, m => m.replace(/[^\n]/g, ' '));
  return sleutels.filter(s => {
    const m = new RegExp('(^|[^a-zA-Z0-9])' + s + '\\s*:\\s*\\{([^{}]*)\\}').exec(zonderTekst);
    return m && /reden:/.test(m[2]);
  }).length;
}

/* De skips geteld en meteen in twee bakken gesorteerd. Losse functie met de
   bestandslijst en een lezer als invoer, zodat test/meterijk.test.js hem met een
   verzonnen bestand kan voeden -- een meter die alleen zijn eigen testmap kan
   lezen, is niet te ijken.

   De sortering gaat op BESTANDSSOORT en niet op de tekst van de reden, en dat is
   geen luiheid: de reden staat in een tekenreeks, en die is er bij het tellen al
   uitgewassen (zie zonderTekst hieronder -- dat moest, anders telde de ijking
   zijn eigen voorbeeldregel mee). Nagemeten over de hele testmap: alle
   honderdeen browsergevallen staan in *.e2e.js en alle zeventien dienstgevallen
   in *.test.js. De grens loopt daar dus precies. */
const zonderBlokCommentaar = (b) => String(b)
  .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
/* De tekenreeks-wringer woont sinds de vierde herhaling van deze fout in
   scripts/lib/bron.js. De derde keer was hier: test/meterijk.test.js zet als
   ijking een toets-met-skip in een TIJDELIJK bestand, en die regel staat dus
   als letterlijke tekst in de ijking zelf -- waarop deze meter hem meetelde
   als een echte zelfpoortende toets. Dezelfde fout als bij het commentaar, een
   laag dieper. Een toets die zichzelf werkelijk overslaat schrijft
   `{ skip: ... }` nooit binnen aanhalingstekens, dus dit kost geen enkele
   echte melding (nagemeten over de hele testmap: alleen meterijk.test.js
   verandert, 78 -> 77). De vierde keer trof keuring 25 in check.js, en die
   gebruikt nu dezelfde functie. */
const { zonderTekst } = require('./lib/bron');

/* De twee wringers samen, en de enige vorm die naar buiten gaat. Zowel deze
   meter als scripts/deltapoort.js moet een testbestand op dezelfde manier
   schoonvegen voordat er skips geteld worden -- doet de poort dat anders dan de
   ratel, dan houdt hij iets tegen wat de meter niet ziet, of andersom. */
function schoon(bron) { return zonderTekst(zonderBlokCommentaar(bron)); }
/* DE 100%-RICHTING, MECHANISCH. Twee tanden op de bewijslaag zelf: het aantal
   bewezen cellen in de matrix mag alleen stijgen (richting omhoog), en de
   openstaande bewijsschuld mag alleen dalen (richting omlaag). De soort
   `grens` telt niet mee in de achterstand: dat is de rand van de methode, en
   wie die als achterstand telt jaagt op een getal dat niet bestaat (zie de kop
   van scripts/bewijsschuld.js).

   Losse functie met de lezer als invoer, zodat de ijking hem nep-registers kan
   voeren en hem echt ziet uitslaan -- zelfde snit als telSkips en
   telInlineStijl, en om dezelfde reden (LAT.md regel 10). Kapotte of
   ontbrekende invoer is een gezakte meting, geen nul (regel 3). */
function telBewijslaag(lees) {
  let matrix, schuld;
  try { matrix = JSON.parse(lees('BEWIJSMATRIX.json')); } catch (e) {
    throw new Error('BEWIJSMATRIX.json is niet leesbaar (' + e.message + '); draai npm run ' +
      'bewijsmatrix:vast -- een meter zonder invoer is geen meter');
  }
  try { schuld = JSON.parse(lees('BEWIJSSCHULD.json')); } catch (e) {
    throw new Error('BEWIJSSCHULD.json is niet leesbaar (' + e.message + '); draai node ' +
      'scripts/bewijsschuld.js --vastleggen -- een meter zonder invoer is geen meter');
  }
  const bewezen = matrix.telling && matrix.telling.bewezen;
  if (typeof bewezen !== 'number') {
    throw new Error('BEWIJSMATRIX.json draagt geen telling.bewezen; dan is bewijsCellenBewezen niet gemeten');
  }
  const t = schuld.telling || {};
  if (typeof t.meetwerk !== 'number' || typeof t.instrument !== 'number') {
    throw new Error('BEWIJSSCHULD.json draagt geen telling.meetwerk/instrument; dan is bewijsAchterstand niet gemeten');
  }
  return { bewijsCellenBewezen: bewezen, bewijsAchterstand: t.meetwerk + t.instrument };
}

function telSkips(bestanden, lees) {
  const uit = { dienst: 0, browser: 0 };
  for (const f of bestanden) {
    const bron = String(lees(f));
    let n = 0;
    for (const m of bron.matchAll(/\{\s*skip\s*:\s*([^}]+)\}/g)) if (!/^false\s*$/.test(m[1])) n++;
    // test.skip(...) / it.skip(...): de harde vorm, altijd overgeslagen
    n += (bron.match(/\b(?:test|it)\.skip\s*\(/g) || []).length;
    if (f.endsWith('.e2e.js')) uit.browser += n; else uit.dienst += n;
  }
  return uit;
}

/* `bronnen` is er alleen voor de IJKING (test/meterijk.test.js) en is optioneel:
   zonder argument leest deze meter alles van schijf zoals altijd. Zie de uitleg
   bij `mutaties` hieronder voor waarom dat er is. */
/* DE LEZER VAN ACTIVERING.json, met zijn pad als parameter zodat een toets hem
   ECHT kan beproeven -- dezelfde afspraak als bij leesPrestatie(), en daar
   stond die uitnodiging maanden ongebruikt.

   Hij WERPT bij een ontbrekend of stuk bestand. Nul teruggeven zou hier "van
   elke functie is de envelop gemeten" betekenen, en dat is het tegenovergestelde
   van wat een ontbrekende meting zegt. */
const LOOP_TIJDELIJK = Object.freeze(['PARTIALLY_LOOP_CAPABLE', 'NOT_YET_LOOP_CAPABLE']);
function leesLoopFabric(pad) {
  let r;
  try { r = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { throw new Error('LOOP-FABRIC-COVERAGE.json ontbreekt of is niet te lezen (' + e.message + '); draai npm run loopfabric:coverage'); }
  /* Geen capabilities is geen nul: dat zou "alles is rond" betekenen. */
  if (!r || !Array.isArray(r.capabilities) || !r.capabilities.length) {
    throw new Error('LOOP-FABRIC-COVERAGE.json draagt geen capabilities; een meter zonder invoer is geen meter');
  }
  return r.capabilities.filter(c => LOOP_TIJDELIJK.includes(c.classification)).length;
}

function leesActivering(pad, veld) {
  let rauw;
  try { rauw = fs.readFileSync(pad, 'utf8'); }
  catch (e) { throw new Error('ACTIVERING.json ontbreekt (' + e.message + '); draai npm run activering:vast'); }
  let a;
  try { a = JSON.parse(rauw); }
  catch (e) { throw new Error('ACTIVERING.json is niet te lezen (' + e.message + '); draai npm run activering:vast'); }
  /* DRIE GETALLEN UIT EEN BESTAND, en ze worden nooit opgeteld. `ondergrens` en
     `onbepaald` zijn verschillende soorten onzekerheid -- de eerste vraagt nieuwe
     broninformatie, de tweede een besluit -- en wie ze samentelt kan preciezer
     worden door onzekerheid van de ene naar de andere emmer te schuiven.
     `zonderReden` bewaakt het klaarcriterium: elke resterende onzekerheid draagt
     een machineleesbare reden. */
  const uit = veld === 'onbepaald' ? a.onbepaald
    : veld === 'zonderReden' ? a.zonderReden
    : (a.perGraad && a.perGraad.ondergrens);
  if (typeof uit !== 'number') {
    throw new Error('ACTIVERING.json draagt geen ' + (veld || 'perGraad.ondergrens') + '; een meter zonder invoer is geen meter');
  }
  return uit;
}

/* De lezer van TREDEPROEF.json, met zijn pad als parameter -- zelfde afspraak
   en zelfde reden als leesActivering(). Werpt bij een ontbrekend of stuk
   bestand: nul zou hier "geen enkel lek" betekenen, en dat is de gevaarlijkste
   uitspraak die deze meter kan doen als er niets gemeten is. */
function leesTredeproef(pad) {
  let a;
  try { a = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { throw new Error('TREDEPROEF.json ontbreekt of is stuk (' + e.message + '); draai npm run tredeproef:vast'); }
  if (!a || typeof a.zuiverLekken !== 'number' || typeof a.beproefdNiet503 !== 'number') {
    throw new Error('TREDEPROEF.json draagt geen zuiverLekken/beproefdNiet503; een meter zonder invoer is geen meter');
  }
  return a.zuiverLekken + a.beproefdNiet503;
}

/* De lezer van WEKKERS.json -- zelfde afspraak en zelfde reden als de twee
   hierboven: het pad als parameter, en werpen in plaats van nul teruggeven. Nul
   zou hier "elke wekker is te schakelen" betekenen. */
function leesWekkers(pad, veld) {
  let a;
  try { a = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { throw new Error('WEKKERS.json ontbreekt of is stuk (' + e.message + '); draai npm run wekkers:vast'); }
  const naam = veld || 'ongeschakeld';
  if (!a || typeof a[naam] !== 'number') {
    throw new Error('WEKKERS.json draagt geen ' + naam + '; een meter zonder invoer is geen meter');
  }
  return a[naam];
}

/* De rondgang uit dezelfde vastgelegde proef, met zijn pad als parameter en
   werpend bij een ontbrekend getal -- zelfde afspraak als de drie hierboven.
   Nul zou hier "elke stap slaagt" betekenen. */
function leesRondgang(pad, veld) {
  let a;
  try { a = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { throw new Error('TREDEPROEF.json ontbreekt of is stuk (' + e.message + '); draai npm run tredeproef:vast'); }
  const naam = veld || 'rondgangGezakt';
  if (!a || typeof a[naam] !== 'number') {
    throw new Error('TREDEPROEF.json draagt geen ' + naam + '; een meter zonder invoer is geen meter');
  }
  return a[naam];
}

/* De lezer van ZAAKWIG.json -- pad als parameter, werpend bij een ontbrekend
   getal. Nul zou hier "de hele keten klopt" betekenen, en dat is precies wat je
   niet mag aannemen als er niets gemeten is. */
/* MEETLEER.json -> het aantal registers dat NERGENS zegt wat het niet aantoont.
   Zelfde vorm als hierboven en om dezelfde reden: ontbreekt het bestand, dan is
   dat een storing en geen nul. Nul zou hier "elk register remt zijn lezer"
   betekenen, en dat is precies de conclusie die je niet mag trekken uit een
   meting die niet heeft gedraaid. */
function leesMeetleer(pad) {
  let a;
  try { a = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { throw new Error('MEETLEER.json ontbreekt of is stuk (' + e.message + '); draai npm run meetleer:vast'); }
  if (!a || typeof a.blind !== 'number') {
    throw new Error('MEETLEER.json draagt geen blind; een meter zonder invoer is geen meter');
  }
  return a.blind;
}

function leesZaakwig(pad) {
  let a;
  try { a = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { throw new Error('ZAAKWIG.json ontbreekt of is stuk (' + e.message + '); draai npm run zaakwig:vast'); }
  if (!a || typeof a.gezakt !== 'number') {
    throw new Error('ZAAKWIG.json draagt geen gezakt; een meter zonder invoer is geen meter');
  }
  return a.gezakt;
}

/* DE EDGE-REGISTERS (EDGE.md par. 7). Een lezer voor beide, want de vorm is
   dezelfde: een `telling` met getallen. Ontbreekt het getal, dan zakt de meter
   in plaats van nul te melden -- nul geblokkeerde handelingen zonder reden is
   precies wat een register zonder acties zou beweren. Met `teller` leest hij
   een andere teller van hetzelfde veld dan `ja` -- vandaag alleen `zelf`, en
   dat is een eigen getal en geen deel van `ja`: een scherm dat zijn context
   verliest aan de casco-terugval blijft `ja` en is niet meer `zelf`. */
function leesEdge(pad, wat, teller) {
  const naam = path.basename(pad);
  let j;
  try { j = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { throw new Error(naam + ' ontbreekt of is stuk (' + e.message + '); draai npm run ' + naam.replace('.json', '').toLowerCase()); }
  const t = (j && j.telling) || {};
  let v;
  if (wat === 'dubbeleEigenaars' || wat === 'dodeKanalen') v = t[wat];
  else if (wat === 'geblokkeerdZonderWaarom') v = t.acties ? Object.values(t.acties).reduce((som, a) => som + a.geblokkeerdZonderWaarom, 0) : undefined;
  else v = t.perVeld && t.perVeld[wat] ? t.perVeld[wat][teller || 'ja'] : undefined;
  if (typeof v !== 'number' || Number.isNaN(v)) throw new Error(naam + ' draagt geen ' + wat + (teller ? '.' + teller : '') + '; een meter zonder invoer is geen meter');
  return v;
}

/* SCHILHERSTART.json lezen. Zelfde vorm als leesEdge: een ontbrekend bestand of
   een ontbrekend getal is een FOUT en geen nul, want nul is hier de allerbeste
   stand -- precies het getal dat een kapotte meting anders zou melden. */
function leesSchil(pad, wat) {
  const naam = path.basename(pad);
  let j;
  try { j = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { throw new Error(naam + ' ontbreekt of is stuk (' + e.message + '); draai npm run schilherstart'); }
  const v = j && j.telling ? j.telling[wat] : undefined;
  if (typeof v !== 'number' || Number.isNaN(v)) throw new Error(naam + ' draagt geen ' + wat + '; een meter zonder invoer is geen meter');
  return v;
}

/* Een register uit de wortel, met de eerlijke uitkomst als hij er niet is:
   `undefined` en geen nul. Een meter die een ontbrekend bestand als nul leest,
   meldt zijn beste stand op het moment dat hij niets meet. */
function leesRegister(naam, uit) {
  try { return uit(JSON.parse(fs.readFileSync(path.join(WORTEL, naam), 'utf8'))); }
  catch (e) { return undefined; }
}

/* DE LOSSE RATELS METEN, met de functie van hun eigen aanroeper.

   Elke telling hieronder is de telling die de aanroeper zelf doet (het script,
   de keuringsregel of de toets die de ratel handhaaft); hier wordt niets
   opnieuw bedacht. Wie van die twee afwijkt, heeft twee waarheden voor een
   ratel en dat is regel 4 van de lat.

   VERS GELADEN, EN DAT IS DE IJKING EN GEEN ANGST. Vijf tellingen lezen een
   lijst die in de CODE staat (het ondertitelregister, de teams van RTG Service,
   de verklaarde uitzonderingen, de contextschuld). test/meterijk.test.js
   bouwt daar tijdelijk een foute regel aan om te zien dat de meter uitslaat; een
   module uit de require-cache zou die regel nooit zien, en dan slaat de meter
   niet uit omdat hij niet KIJKT. Daarom gaan precies die modules eerst uit de
   cache.

   DIT KOST EEN SERVERSTART (scripts/routekaart.js, voor de bronscanner) en een
   paar honderd milliseconden bronlezen. Wie meet() tientallen keren aanroept
   terwijl de bronboom niet wijzigt (de meterijking), meet dit een keer en geeft
   de uitslag mee als `bronnen.losseRatels` -- dezelfde afspraak als het
   keuringssnapshot. */
function vers(...modules) {
  for (const m of modules) delete require.cache[require.resolve(m)];
  return require(modules[0]);
}

function losseRatels() {
  const bronscanner = require('./lib/bronscannerachterstand');
  const achter = bronscanner.achterstand(bronscanner.routerSleutels(WORTEL), WORTEL);
  return {
    adressenKapot: vers('./adressen').meet(WORTEL, WORTEL).kapot.length,
    mediaOndertitelOpen: vers('./lib/ondertitelbesluit').meet(WORTEL).open.length,
    serviceBevoegdheidStil: vers('./servicecaps', '../server/kern/service/teams').meet().stil.length,
    rotatieMetDeHand: require('./lib/handrotatie').plekken(WORTEL).length,
    uitvoerVoorgedragen: vers('./lib/uitvoerproef').telVoorgedragen(),
    edgeContextSchuld: vers('./edgedekking').CONTEXT_SCHULD.length,
    bronscannerGemist: achter.gemist.length,
    bronscannerSpook: achter.spook.length,
    meetkeuringGezakt: require('./meetkeuring').meet().telling.gezakt,
    refundOnverklaard: require('./refundmigratie').meet().telling.onbekend,
    /* Uit het register zelf, met dezelfde filter als test/schermeigenaar.test.js.
       Een onleesbaar register geeft undefined, en dat telt als slechter. */
    schermeigenaarOpen: leesRegister('SCHERMEIGENAAR.json', (j) => j.oordelen.filter(o => o.stand === 'open').length)
  };
}

function keuringRapport() {
  /* DE KEURING GEEFT EXITCODE 1 ZODRA HIJ IETS VINDT, en dat is precies zijn
     werk. execFileSync gooit daar standaard op, dus meet() klapte om op het
     moment dat er iets te meten viel -- de meetketen brak als de meting niet
     nul was. Dat kwam aan het licht bij het ijken van keuringStuk: een
     tijdelijk bestand met een echte fout erin gaf geen hoger cijfer maar een
     onleesbare stapel.

     Daarom lezen we de uitvoer en niet de exitcode. Een keuring die IETS
     teruggeeft is geslaagd; een keuring die niets teruggeeft (of onleesbaars)
     is een echte storing en die gooit alsnog, met de eerste regels van zijn
     eigen foutstroom erbij -- LAT-regel 3: een meter zonder invoer zakt. */
  const r = spawnSync(process.execPath,
    [path.join(__dirname, 'keuring.js'), '--json'],
    { cwd: WORTEL, encoding: 'utf8', timeout: 600000, maxBuffer: 128 * 1024 * 1024 });
  let k = null;
  try { k = JSON.parse(r.stdout); } catch (e) { k = null; }
  if (!k || !k.cijfers) {
    throw new Error('de keuring gaf geen leesbaar rapport (exit ' + r.status + '): ' +
      String(r.stderr || r.stdout || '').trim().split('\n').slice(0, 3).join(' | ').slice(0, 300));
  }
  return k;
}

function meet(bronnen) {
  /* meterijk voedt tientallen registermutaties aan dezelfde norm. Die
     mutaties veranderen de keuring NIET; hem daarvoor telkens opnieuw starten
     maakte 84 kleine oordelen tot bijna een uur werk. Een expliciet snapshot
     mag worden hergebruikt, maar alleen door de aanroeper die weet dat de
     bronboom niet wijzigde. De gewone norm gebruikt altijd een verse keuring. */
  const k = bronnen && bronnen.keuring ? bronnen.keuring : keuringRapport();

  /* De dependencies tellen we uit package.json zelf en niet uit een rapport:
     dit is de meter waar je bij twijfel de bron van wilt zien.

     TWEE METERS EN GEEN EEN, om dezelfde reden als bij de mutatiemotor en de
     geblende teller hieronder: dit waren twee onvergelijkbare dingen op een
     hoop. Het principe is "de RUNTIME draait zonder npm-pakketten" -- dat is
     wat een bezoeker raakt en wat de aanvalsoppervlakte bepaalt. Gereedschap
     om te METEN valt daar niet onder.

     Hij liep hierop vast: op 11 augustus kwam playwright er als devDependency
     bij, en dat was geen verslapping maar de reparatie van een gat waar niets
     anders voor bestond -- 114 van de 119 schermtoetsbestanden sloegen zichzelf
     over bij gebrek aan browser, en node meldde dat als groen (commit 483b1cfd).
     Met een opgetelde teller kon die verbetering alleen als verslechtering
     binnenkomen, en dan leert een ratel je om hem te omzeilen.

     `dependencies` blijft dus de harde nul, en `devPakketten` staat apart met
     zijn eigen norm. Ook die kan alleen omlaag: een tweede devDependency erbij
     is nog steeds een besluit dat je moet verantwoorden. */
  const pkg = JSON.parse(fs.readFileSync(path.join(WORTEL, 'package.json'), 'utf8'));
  const deps = Object.keys(pkg.dependencies || {}).length;
  const devPakketten = Object.keys(pkg.devDependencies || {}).length;

  const testMap = path.join(WORTEL, 'test');
  const inMap = fs.readdirSync(testMap);
  const testbestanden = inMap.filter(f => f.endsWith('.test.js')).length;
  const e2eBestanden = inMap.filter(f => f.endsWith('.e2e.js')).length;

  /* Hoeveel app-pagina's dragen de vormtaal nog niet? Geteld op de INSLUITING
     en niet op het gebruik: een pagina die rtg-ontwerp.css laadt kan er nog
     weinig mee doen, maar een pagina die hem niet laadt kan er zeker niets mee.
     Dit is de goedkope, eerlijke ondergrens van adoptie. Een scherm op het
     RTG Design System (/ds/rtg-ds.css, ONTWERPSYSTEEM.md) draagt de opvolger
     van die tokenlaag en telt dus als ingesloten. */
  const appMap = path.join(WORTEL, 'public', 'apps');
  const appPaginas = fs.readdirSync(appMap).filter(f => f.endsWith('.html'));
  const schermenZonderVormtaal = appPaginas.filter(f => {
    const html = fs.readFileSync(path.join(appMap, f), 'utf8');
    return !html.includes('rtg-ontwerp.css') && !html.includes('/ds/rtg-ds.css');
  }).length;

  /* Tel de toetsen die zichzelf kunnen overslaan. We tellen de AANROEP, niet
     het bestand: een bestand met acht toetsen achter een poort is acht toetsen
     die niet draaien. Zowel `{ skip: X }` als `{ skip: X ? .. : .. }` telt mee,
     en `skip: false` juist niet -- dat is een poort die openstaat.

     COMMENTAAR TELT NIET MEE, en dat is hier een geleerde les en geen detail.
     Deze teller las de RUWE bron, dus een toets die in zijn kop uitlegt hoe die
     skip-regel eruitziet, telde als een extra overgeslagen toets. Precies dat
     gebeurde bij test/browserpoort.e2e.js -- een bestand dat juist bestaat OM
     die poort te bewaken en zichzelf nooit overslaat. Dezelfde fout is op
     2026-08-01 al een keer uit scripts/keuring.js gehaald (zie de eerste
     notitie in NORM.json); een meter die tekst leest in plaats van code komt
     kennelijk twee keer terug. Nu gaat de bron eerst door de wringer. */
  const skips = telSkips(inMap.filter(n => /\.(test|e2e)\.js$/.test(n)),
    (f) => schoon(fs.readFileSync(path.join(testMap, f), 'utf8')));
  const zelfpoortendeToetsen = skips.dienst;
  const browserpoortToetsen = skips.browser;

  /* De mutatie-uitslag. Ontbreekt MUTATIES.json, dan hoort dit te ZAKKEN en niet
     stilzwijgend nul te melden (LAT.md regel 3): nul overlevers zou dan als
     perfect scoren terwijl er niets is gemeten. */
  /* DE BRON IS INJECTEERBAAR, EN DAT IS EEN REPARATIE EN GEEN NETHEID.

     test/meterijk.test.js ijkte deze twee meters door een verzonnen uitslag in
     het ECHTE MUTATIES.json te schrijven en het in een finally terug te zetten.
     Dat werkte, en het was een val met twee monden. (1) Wie in dat venster van
     een paar seconden `git add -A` doet, commit een uitslag waarin toetsen
     "overleefd" staan en alle details weg zijn -- eerlijkheidspunt 6.4, voor de
     derde keer. (2) Een kill in dat venster laat de finally NIET lopen, en dat
     is hier geen theorie: deze sessie bleef server/lokaal-tls.js zo gemuteerd
     staan. Dan is de uitslag van een campagne van 540 toetsen weg en vervangen
     door "alles overleefd" -- het slechtst mogelijke verlies, want het ziet
     eruit als een meting.

     Wat er wordt meegegeven is de LEZER en niet de uitkomst. Zou de ijking een
     kant-en-klaar geteld resultaat mogen aanleveren, dan bewijst ze dat het
     tellen werkt en niet dat DEZE meter het leest -- precies het onderscheid uit
     de kop van deze functie ("meet of hij draait en niet of hij ziet"). Nu loopt
     de hele weg (lezen, parsen, tellen, drempels) nog steeds door de meter.

     Wat hiermee NIET is bewezen: dat de standaardlezer naar het juiste pad
     wijst. Dat is die ene regel hieronder, en die staat er onbedekt bij. */
  const mutaties = (() => {
    const p = path.join(WORTEL, 'MUTATIES.json');
    const lees = (bronnen && bronnen.leesMutaties) || (() => fs.readFileSync(p, 'utf8'));
    let rauw;
    try { rauw = JSON.parse(lees()).toetsen || {}; }
    catch (e) { throw new Error('MUTATIES.json is er niet of onleesbaar (' + e.message + '); draai npm run mutatie -- twee meters hebben hem als invoer'); }
    const alle = inMap.filter(n => /\.(test|e2e)\.js$/.test(n));
    let overleefd = 0, gezakt = 0, nietGemeten = 0;
    for (const n of alle) {
      const m = rauw[n];
      if (!m) { nietGemeten++; continue; }
      if (m.staat === 'overleefd') overleefd++;
      else if (m.staat === 'gezakt') gezakt++;
      /* 'geen bronmutatie mogelijk' is GEEN niet-gemeten: de motor is er wel
         degelijk langs geweest en het oordeel staat gedocumenteerd in
         GEEN_BRONMUTATIE, elk met zijn foutklasse met de hand nagetrokken.
         Toen deze staat hier nog als niet-gemeten telde, werd de meter rood
         van precies het eerlijke werk -- dertien overlevers herklasseren
         duwde hem van 150 naar 158, terwijl er alleen MEER bekend was
         geworden. Een meter die eerlijkheid bestraft, leert iedereen om
         vaag te blijven (zelfde les als bij toetsenOngevoeligPct hierboven). */
      else if (m.staat === 'geen bronmutatie mogelijk') { /* gekend, eigen categorie */ }
      else nietGemeten++;      // 'al rood', 'geen module gevonden', 'slaat zichzelf over', ...
    }
    const gemeten = overleefd + gezakt;
    /* Een percentage over nul metingen is geen nul maar ONBEKEND, en dat mag geen
       perfecte score worden (LAT.md regel 3). Zonder metingen hoort de meter niet
       te bestaan; norm.js noemt hem dan als nieuw zonder grondwaarde. */
    if (!gemeten) throw new Error('MUTATIES.json bevat geen enkele gemeten toets; draai npm run mutatie voordat deze meter iets kan zeggen');
    return { ongevoeligPct: Math.round(1000 * overleefd / gemeten) / 10, nietGemeten, overleefd, gezakt };
  })();

  /* De derde voorraad: beweringen die op een lege verzameling vanzelf slagen.
     scripts/tandeloos.js doet de meting; hier komt alleen het getal binnen. Hij
     leest de toetsmap zelf, dus hij zakt vanzelf als die er niet is -- en dat
     hoort (LAT.md regel 3). */
  const tandeloos = (() => {
    const eigen = bronnen && bronnen.meetTandeloos;
    /* ONTHOUDEN, MAAR ALLEEN DE ECHTE METING. Deze telling leest en scant elk
       toetsbestand; test/meterijk.test.js roept norm.meet() tientallen keren aan
       (een keer per ijking) en zonder dit betaalt elke ijking die scan opnieuw --
       een suite die daardoor minuten langer duurt, is een suite die iemand gaat
       overslaan. Een INGEBRACHTE lezer wordt nooit onthouden: die is er juist om
       een ANDER getal te geven, en een cache zou de ijking dan naar nul brengen
       en hem stilletjes tandeloos maken. */
    if (eigen) return keur(eigen());
    if (tandeloosOnthouden === null) tandeloosOnthouden = keur(require('./tandeloos').meet({ stil: true }));
    return tandeloosOnthouden;
    function keur(r) {
      if (!r || !Number.isFinite(r.meldingen) || !r.bekeken)
        throw new Error('scripts/tandeloos.js gaf geen telling terug; dan is beweringenZonderVulcontrole niet gemeten');
      return r.meldingen;
    }
  })();

  /* De style="..."-attributen in public/, buiten de bouwuitvoer en de bundels om. */
  const PUB = path.join(WORTEL, 'public');
  const bundelPaden = new Set(Object.keys(require('./bundel').bundels).map(k => path.join(PUB, k)));
  const stijlBestanden = [];
  (function loop(map) {
    for (const naam of fs.readdirSync(map)) {
      const p = path.join(map, naam);
      let st; try { st = fs.statSync(p); } catch (e) { continue; }
      if (st.isDirectory()) { if (naam !== 'dist') loop(p); continue; }
      if (/\.(html|js)$/.test(naam) && !bundelPaden.has(p)) stijlBestanden.push(p);
    }
  })(PUB);
  const inlineStijlAttributen = telInlineStijl(p => fs.readFileSync(p, 'utf8'), stijlBestanden);

  /* De kruisproef op de commentaar-verwijderaar, uit dezelfde bron als de toets
     die hem bewaakt (regel 4: geen tweede implementatie). Faalt hij, dan zakt de
     meter in plaats van stil nul te geven -- juist bij een meter die over
     blindheid gaat is een stille nul de ergste uitkomst. */
  let bronBlindeBestanden;
  try { bronBlindeBestanden = require('./lib/bronblind').meetBlind({ wortel: WORTEL }).ongedekt; }
  catch (e) { throw new Error('de kruisproef op de commentaar-verwijderaar kon niet draaien (' + e.message + '); een meter zonder invoer is geen meter'); }

  /* De delen zonder onderwerpregel, uit dezelfde bron als BUNDELS.md zelf
     (regel 4: geen tweede implementatie). */
  let delenZonderOnderwerp;
  try {
    const { delenVan } = require('./deelindex');
    delenZonderOnderwerp = Object.values(require('./bundel').bundels)
      .reduce((som, map) => som + delenVan(map).filter(d => !d.onderwerp).length, 0);
  } catch (e) { throw new Error('de bundeldelen konden niet worden gelezen (' + e.message + '); een meter zonder invoer is geen meter'); }

  /* De grenzen uit dezelfde bron als het losse script (regel 4: geen tweede
     implementatie). Faalt hij, dan zakt de meter in plaats van stil nul te geven. */
  let grenzen;
  try { grenzen = require('./grenzen').meet(); }
  catch (e) { throw new Error('de grenzen konden niet worden gemeten (' + e.message + '); een meter zonder invoer is geen meter'); }

  /* De schakelbaarheid uit dezelfde bron als het losse script: een tweede
     implementatie zou binnen een week uiteenlopen (regel 4). */
  let routesNietSchakelbaar = 0;
  try { routesNietSchakelbaar = require('./schakelbaar').meet().ongedekt.length; }
  catch (e) { throw new Error('schakelbaarheid kon niet worden gemeten (' + e.message + '); een meter zonder invoer is geen meter'); }

  /* De onverklaarde randen uit dezelfde bron als het losse script en als de
     deltapoort. Drie lezers, een teller. */
  let verstrengelingOnverklaard = 0;
  try { verstrengelingOnverklaard = require('./verstrengeling').meet().onbekend; }
  catch (e) { throw new Error('de verstrengeling kon niet worden gemeten (' + e.message + '); een meter zonder invoer is geen meter'); }

  /* De activeringsgraden uit het vastgelegde bestand; zie de uitleg bij de
     meter waarom dit er niet vers wordt gemeten. Ontbreekt het bestand, dan
     zakt de meter in plaats van stil nul te melden -- nul zou hier "alles is
     gemeten" betekenen en dat is het tegenovergestelde van onbekend. */
  const loopFabricTijdelijk = leesLoopFabric(path.join(WORTEL, 'LOOP-FABRIC-COVERAGE.json'));
  const activeringOndergrens = leesActivering(path.join(WORTEL, 'ACTIVERING.json'));
  const activeringOnbepaald = leesActivering(path.join(WORTEL, 'ACTIVERING.json'), 'onbepaald');
  const activeringZonderReden = leesActivering(path.join(WORTEL, 'ACTIVERING.json'), 'zonderReden');
  const tredeLekken = leesTredeproef(path.join(WORTEL, 'TREDEPROEF.json'));
  const wekkersOnverklaard = leesWekkers(path.join(WORTEL, 'WEKKERS.json'));
  const wekkersFunctieUitToch = leesWekkers(path.join(WORTEL, 'WEKKERS.json'), 'functieUitMaarUitvoerbaar');
  const wekkersZonderTrede = leesWekkers(path.join(WORTEL, 'WEKKERS.json'), 'zonderTrede');
  const tredeRondgangGezakt = leesRondgang(path.join(WORTEL, 'TREDEPROEF.json'));
  const tredeIngangLekken = leesRondgang(path.join(WORTEL, 'TREDEPROEF.json'), 'ingangLekken');
  const zaakwigGezakt = leesZaakwig(path.join(WORTEL, 'ZAAKWIG.json'));
  const edgeKaart = (wat) => leesEdge(path.join(WORTEL, 'EDGEKAART.json'), wat);
  const edgeDekking = (wat, teller) => leesEdge(path.join(WORTEL, 'EDGEDEKKING.json'), wat, teller);
  const meetleerBlind = leesMeetleer(path.join(WORTEL, 'MEETLEER.json'));
  const schil = (wat) => leesSchil(path.join(WORTEL, 'SCHILHERSTART.json'), wat);

  /* De deuren naar db.data uit dezelfde bron als het losse script, om dezelfde
     reden als hierboven: een tweede implementatie loopt binnen een week uiteen. */
  let deuren = null;
  try { deuren = require('./deuren').meet(); }
  catch (e) { throw new Error('de deuren naar db.data konden niet worden geteld (' + e.message + '); een meter zonder invoer is geen meter'); }

  /* Hoeveel meters staan er in de ijk-registratie met alleen een REDEN? Die
     hebben we dus NIET zien uitslaan. De teller leest het registratiebestand
     zelf, want een getal dat je hier hardcodeert is precies het soort meter
     waar regel 10 over gaat. Ontbreekt het bestand, dan is niets geijkt en
     hoort deze meter dat te zeggen in plaats van stil nul te geven. */
  const ijkPad = path.join(WORTEL, 'test/meterijk.test.js');
  if (!fs.existsSync(ijkPad)) {
    throw new Error('test/meterijk.test.js ontbreekt; dan is geen enkele meter geijkt en kan deze meter niet meten');
  }
  /* Ook de meters die in een eigen script wonen tellen mee (zie telOngeijkt).
     Zelfde vindwijze als check.js regel 35, zodat de twee tellingen niet
     uiteen kunnen lopen -- dat is eerder gebeurd en zo begint een meter te
     liegen. */
  const losseSleutels = [];
  for (const b of fs.readdirSync(path.join(WORTEL, 'scripts')).filter(f => f.endsWith('.js') && f !== 'norm.js')) {
    const bron = fs.readFileSync(path.join(WORTEL, 'scripts', b), 'utf8');
    for (const m of bron.matchAll(/^const METER[A-Z_]*\s*=\s*'([a-zA-Z0-9]+)'/gm)) losseSleutels.push(m[1]);
  }
  const metersOngeijkt = telOngeijkt(fs.readFileSync(ijkPad, 'utf8'), losseSleutels);

  /* DE RATEL OVER ZICHZELF. `losseSleutels` is hierboven al verzameld voor
     metersOngeijkt; dezelfde verzameling is precies wat hier geteld moet
     worden, dus hij wordt niet opnieuw opgehaald (regel 4 geldt ook binnen een
     functie). De prestatiemeters tellen mee: ook zij hangen aan een ratel, hij
     staat alleen onder een andere sleutel in NORM.json. */
  const geratelde = new Set(METERS.concat(PRESTATIEMETERS).map(m => m.sleutel).concat(losseSleutels));
  const ratelTanden = geratelde.size;

  /* En de meetbestanden waar GEEN ratel achter staat. Een regel in het register
     telt alleen mee als hij na te trekken is: een `meter`-regel moet sleutels
     noemen die werkelijk geratelde zijn, en een `eigenRatel`-regel moet naar een
     bestaand bestand wijzen dat deze meting ook echt noemt. Een register vol
     beweringen zou deze meter tot nul kunnen praten, en dan meet hij het
     tegenovergestelde van wat hij moet meten. */
  const { REGISTER, GEEN_METING } = require('./lib/metingen');
  const metingen = fs.readdirSync(WORTEL).filter(f => f.endsWith('.json') && !GEEN_METING.has(f));
  const metingenZonderRatel = metingen.filter(bestand => {
    const regel = REGISTER[bestand];
    if (!regel) return true;
    if (Array.isArray(regel.meter)) return !regel.meter.every(sleutel => geratelde.has(sleutel));
    if (regel.eigenRatel) {
      const pad = path.join(WORTEL, regel.eigenRatel);
      if (!fs.existsSync(pad)) return true;
      return !fs.readFileSync(pad, 'utf8').includes(bestand);
    }
    return true;
  }).length;

  /* EEN MISLUKTE METING IS GEEN NUL, en hier was dat de duurste vorm ervan.

     scripts/keuring.js start scripts/routekaart.js om de routes te krijgen.
     Lukt dat niet, dan meldt hij dat netjes en geeft `{ routes: 0, gedekt: 0 }`
     terug -- zonder `ongedekt`. En dan wordt endpointsZonderTest 0 en dekkingPct
     0. Voor de eerste is nul de allerbeste stand die er is, dus de ratel juicht;
     voor de tweede is nul de allerslechtste, dus de ratel klaagt. Twee tanden
     die tegengesteld reageren op DEZELFDE storing, en geen van beide zegt wat er
     werkelijk aan de hand is.

     Dat is niet theoretisch: de routekaart kapte tot vandaag zijn eigen uitvoer
     af zodra hij door een pijp ging (zie de kop van scripts/routekaart.js), en
     dat gebeurde vanzelf toen de kaart over de 146 kilobyte kwam. LAT.md regel 3
     zegt wat er dan hoort te gebeuren: een meter zakt als zijn invoer ontbreekt.
     Dus zakt hij, net als hierboven bij een ontbrekende ijkregistratie. */
  if (!k.cijfers.dekking || !k.cijfers.dekking.routes) {
    throw new Error('de routekaart gaf geen routes; dan zijn endpointsZonderTest en dekkingPct niet gemeten ' +
      '(draai: node scripts/routekaart.js --json)');
  }

  /* De bewijslaag zelf aan de ratel; het hele verhaal staat bij telBewijslaag. */
  const { bewijsCellenBewezen, bewijsAchterstand } = telBewijslaag(
    (naam) => fs.readFileSync(path.join(WORTEL, naam), 'utf8'));

  /* De losse ratels als laatste, NA alles wat kan gooien: een meet() die toch
     omvalt op een onbruikbaar MUTATIES.json hoeft geen server te starten. */
  const los = bronnen && bronnen.losseRatels ? bronnen.losseRatels : losseRatels();

  return {
    ...los,
    bewijsCellenBewezen, bewijsAchterstand,
    metersOngeijkt,
    routesNietSchakelbaar,
    verstrengelingOnverklaard,
    loopFabricTijdelijk,
    activeringOndergrens,
    activeringOnbepaald,
    activeringZonderReden,
    tredeLekken,
    tredeRondgangGezakt,
    tredeIngangLekken,
    zaakwigGezakt,
    edgeGeblokkeerdZonderWaarom: edgeDekking('geblokkeerdZonderWaarom'),
    edgeDubbeleEigenaars: edgeKaart('dubbeleEigenaars'),
    schilHerstarts: schil('herstarts'),
    schilDubbeleVerzoeken: schil('dubbeleVerzoeken'),
    rtgDodeKanalen: edgeKaart('dodeKanalen'),
    edgeVeldIdentiteit: edgeDekking('identiteit'),
    edgeVeldWereld: edgeDekking('wereld'),
    edgeVeldContext: edgeDekking('context'),
    edgeVeldContextZelf: edgeDekking('context', 'zelf'),
    edgeVeldObject: edgeDekking('object'),
    edgeVeldActiviteit: edgeDekking('activiteit'),
    edgeVeldPresence: edgeDekking('presence'),
    edgeVeldVoortzetting: edgeDekking('voortzetting'),
    edgeVeldHoofdactie: edgeDekking('hoofdactie'),
    edgeVeldTrust: edgeDekking('trust'),
    meetleerBlind,
    wekkersOnverklaard,
    wekkersFunctieUitToch,
    wekkersZonderTrede,
    bronBlindeBestanden,
    delenZonderOnderwerp,
    dbDeuren: deuren.deuren,
    dbDeurenSchrijvend: deuren.schrijvendeDeuren,
    endpointsZonderTest: (k.cijfers.dekking.ongedekt || []).length,
    dekkingPct: k.cijfers.dekking.pct || 0,
    keuringStuk: k.stuk, keuringScheef: k.scheef,
    keuringTeGroot: (k.cijfers.uitschieters || {}).teGroot || 0,
    ...telPerGroep(k),
    grensToekenningen: grenzen.grensToekenningen,
    grensOpslagContexten: grenzen.grensOpslagContexten,
    grensIdentiteitContexten: grenzen.grensIdentiteitContexten,
    kernBreedte: grenzen.kernBreedte, kernGedeeld: grenzen.kernGedeeld,
    kernBreedsteBestand: grenzen.kernBreedsteBestand,
    kernOngebruikt: grenzen.kernOngebruikt,
    toetsenOngevoeligPct: mutaties.ongevoeligPct,
    toetsenNietGemeten: mutaties.nietGemeten,
    beweringenZonderVulcontrole: tandeloos,
    dependencies: deps, devPakketten, testbestanden, zelfpoortendeToetsen, browserpoortToetsen, e2eBestanden,
    schermenZonderVormtaal,
    inlineStijlAttributen,
    ratelTanden, metingenZonderRatel,
    /* Het bewijspaspoort. De wortel is de invoer en niet een vaste lijst: een
       register dat er morgen bijkomt, telt vanzelf mee. */
    registersUitVuileBoom: vuileRegisters(WORTEL).length,
    laatSpoorVerdacht: leesRegister('LAATSPOOR.json', (j) => j.gemeten.verdacht),
    rollbackUitzonderingen: leesRegister('ROLLBACKBESLUIT.json', (j) => Object.keys(j.routes || {}).length),
    faalproefGezakt: leesRegister('FAALPROEF.json', (j) => j.gemeten.gezakt),
    carriereDomeinenGemeten: leesRegister('CARRIEREVORM.json', (j) => j.gemeten.domeinen),
    aiContextLek: leesRegister('AICONTEXT.json', (j) => j.muur.lek.length),
    aiContextVeldenGezien: leesRegister('AICONTEXT.json', (j) => j.ledenstaat.aantal),
    idemVerklaard: leesRegister('IDEMIDENTITEIT.json', (j) => j.verklaard),
    idemAfdrukVoegtNietsToe: leesRegister('IDEMIDENTITEIT.json', (j) => j.voegtNietsToe),
    idemHandwerkGeenVergelijking: leesRegister('IDEMIDENTITEIT.json', (j) => j.handwerkGeenVergelijking),
    stilSpoor: leesRegister('STILSPOOR.json', (j) => j.gemeten.spoorGesmoord),
    stilLezing: leesRegister('STILLEZING.json', (j) => j.gemeten.server.smeltSamen),
    stilLezingMeters: leesRegister('STILLEZING.json', (j) => j.gemeten.scripts.smeltSamen),
    stilLezingBereik: leesRegister('STILLEZING.json', (j) => j.gemeten.server.bewijslezingen + j.gemeten.scripts.bewijslezingen),
    bewijsOnderscheidt: leesRegister('STILLEZING.json', (j) => j.gemeten.server.onderscheidt + j.gemeten.scripts.onderscheidt),
    herbouwVerschilt: leesRegister('HERBOUWPROEF.json', (j) => j.gemeten.verschilt),
    herbouwBewezen: leesRegister('HERBOUWPROEF.json', (j) => j.gemeten.herbouwbaar),
    afgeleidZonderEigenaar: leesRegister('AFGELEID.json', (j) => j.gemeten.afgeleidZonderEigenaar),
    afgeleidOnbeslist: leesRegister('AFGELEID.json', (j) => j.gemeten.onbeslist),
    afgeleidMetEigenaar: leesRegister('AFGELEID.json', (j) => j.gemeten.metEigenaar),
    stilleOpslag: leesRegister('STILSPOOR.json', (j) => j.gemeten.opslagGesmoord),
    stilSpoorAanroepen: leesRegister('STILSPOOR.json', (j) => j.gemeten.spoorAanroepen),
    gastTegenspraak: leesRegister('GASTSPLITSING.json', (j) => j.gemeten.tegenspraak),
    gastOnderscheidt: leesRegister('GASTSPLITSING.json', (j) => j.gemeten.perSoort.onderscheidt || 0),
    bodemDruk: leesRegister('BODEMDRUK.json', (j) => j.gemeten.metDruk),
    bodemSchermen: leesRegister('BODEMDRUK.json', (j) => j.gemeten.schermen),
    stempelOngevraagd: leesRegister('STEMPELVEILIGHEID.json', (j) => j.klassen.KAN_COMMITBEWIJS_ONGELDIG_MAKEN),
    stempelInPoort: leesRegister('STEMPELVEILIGHEID.json', (j) => j.inEenPoort.length),
    stempelSchrijversGezien: leesRegister('STEMPELVEILIGHEID.json', (j) => j.schrijvers),
    stageDomeinenGemeten: leesRegister('STAGEVORM.json', (j) => j.gemeten.vorm.domeinen),
    planDomeinenGemeten: leesRegister('PLANVORM.json', (j) => j.rondes.ruim.vorm.domeinen.length),
    plaatsDomeinenGemeten: leesRegister('PLAATSVORM.json', (j) => j.rondes.ruim.domeinen.length),
    officeDomeinenGemeten: leesRegister('OFFICEVORM.json', (j) => j.rondes.ruim.vorm.domeinen.length),
    overgangenGemeten: leesRegister('OVERGANGSVORM.json', (j) => j.overgangen.length),
    overgangCitaatRot: leesRegister('OVERGANGSVORM.json', (j) => j.citaten.rot + j.wetten.rot),
    overgangWoordenOnverklaard: leesRegister('OVERGANGSVORM.json', (j) => j.woorden.onverklaard),
    neigingVerwijzingRot: leesRegister('NEIGINGVORM.json', (j) => j.gemeten.voorstel.rot),
    neigingVoorkeurBlind: leesRegister('NEIGINGVORM.json', (j) => j.gemeten.voorkeur.metAffiniteit - j.gemeten.voorkeur.metAlledrie),
    connectDomeinenGemeten: leesRegister('CONNECTLUS.json', (j) => j.werkwoorden.domeinen),
    /* De WERKWOORD-as en niet de vorm-as, want die telt alleen mechanismen die
       iets OPSLAAN -- en kern/stuur/mandaat.js slaat met opzet niets op. Het
       bereik van deze meter is dus het aantal mechanismen dat hij op zijn
       grammatica heeft nagelopen, en dat zijn ze alle zeven. */
    namensMechanismenGemeten: leesRegister('NAMENSVORM.json', (j) => j.gemeten.werkwoord.mechanismen),
    spoorConvergent: leesRegister('SPOORVORM.json', (j) => j.gemeten.volledigConvergent),
    positieZonderTermijn: leesRegister('POSITIESTROOM.json', (j) => j.gemeten.zonderTermijn),
    positieNietVergeten: leesRegister('POSITIESTROOM.json', (j) => j.gemeten.nietVergeten),
    positieStromenGezien: leesRegister('POSITIESTROOM.json', (j) => j.gemeten.stromen),
    positieNavBlijft: leesRegister('POSITIEPROEF.json', (j) => j.tellers.blijvendeNavPositie),
    positieNaTaak: leesRegister('POSITIEPROEF.json', (j) => j.tellers.positieNaVenster),
    positiePassages: leesRegister('POSITIEPROEF.json', (j) => j.tellers.passageLog),
    aankomstUitPositie: leesRegister('POSITIEPROEF.json', (j) => j.tellers.aankomstUitPositie),
    wekZonderUitspraak: leesRegister('WEKDEKKING.json', (j) => j.gemeten.zonderUitspraak),
    momentOpenBekend: leesRegister('MOMENTPROEF.json', (j) => j.telling.openBekend),
    gemeenschapOpenBekend: leesRegister('GEMEENSCHAPSPROEF.json', (j) => j.telling.openBekend),
    lussenGeenUitweg: leesRegister('LUSSEN.json', (j) => j.ratel.geenUitwegGevonden),
    lussenKritiek: leesRegister('LUSSEN.json', (j) => j.ratel.kritiek),
    lussenZonderOverlapRem: leesRegister('LUSSEN.json', (j) => j.ratel.wekkersAsyncZonderRem),
    appwerktDefecten: leesRegister('APPWERKT.json', (j) => j.gemeten.defecten),
    geldRoutesPubliek: leesRegister('GELDDEKKING.json', (j) => j.ratel.geldRoutesPubliek),
    geldRoutesZonderSemantiek: leesRegister('GELDDEKKING.json', (j) => j.ratel.geldRoutesZonderSemantiek),
    geldRoutesZonderIdemBewijs: leesRegister('GELDDEKKING.json', (j) => j.ratel.geldRoutesZonderIdemBewijs),
    geldRoutesZonderTerugweg: leesRegister('GELDDEKKING.json', (j) => j.ratel.geldRoutesZonderTerugweg),
    geldRoutesHerstelOnbesloten: leesRegister('GELDDEKKING.json', (j) => j.ratel.geldRoutesHerstelOnbesloten),
    geldRoutesMeldOnbesloten: leesRegister('GELDDEKKING.json', (j) => j.ratel.geldRoutesMeldOnbesloten),
    /* Uit de TELLING en niet uit `per`: deze stand is per route en niet per
       (route x grens), dus rij en route zijn hier hetzelfde ding. */
    geldRoutesValsSucces: leesRegister('SCHRIJFPROEF.json', (j) => j.telling.VALS_SUCCES || 0),
    geldRoutesHerstelTegenspraak: leesRegister('GELDDEKKING.json', (j) => j.ratel.geldRoutesHerstelTegenspraak),
    geldpadGezakt: leesRegister('FACTUURPROEF.json', (j) => j.telling.FAILED),
    /* BLOCKED en UNKNOWN worden hier WEL opgeteld, en alleen hier: allebei
       betekenen ze "geen bewijs", en de tand die ertoe doet is de andere. Het
       verschil tussen die twee staat per stap in het register zelf. */
    geldpadOnbewezen: leesRegister('FACTUURPROEF.json', (j) => (j.telling.BLOCKED || 0) + (j.telling.UNKNOWN || 0)),
    crashasOnbekend: leesRegister('CRASHAS.json', (j) => j.telling.onbekend),
    /* Bestaand MIN meetbaar, en niet een eigen veld in het register: de twee
       getallen die dit verschil dragen staan daar al, en een derde dat ze
       samenvat zou bij de eerstvolgende wijziging uit de pas lopen. */
    crashasNietMeetbaar: leesRegister('CRASHAS.json', (j) => j.telling.bestaat - j.telling.meetbaar),
    /* GEZAKT TELT RIJEN, DE BLOKKADES TELLEN ROUTES, en dat verschil is met
       opzet. Een gezakte rij is een gebroken belofte op EEN crashgrens: twee
       grenzen die zakken op dezelfde route zijn twee defecten, geen een. Een
       blokkade is het tegenovergestelde -- daar is de route niet aan het werk
       gekomen, en het WERK dat dat oplost (een lijf, een voorziening, de juiste
       rol) is per ROUTE en niet per grens.

       Dat werd duur toen de derde crashgrens erbij kwam: de drie blokkadetanden
       sprongen van 22/2/2 naar 33/3/3 terwijl er geen route slechter was
       geworden -- dezelfde elf, een, een, nu met drie grenzen elk. Een tand die
       omhoogschiet van werk dat je juist goed deed, leert iedereen om hem te
       negeren.

       AFGELEID UIT `per` EN NIET UIT EEN EIGEN VELD IN HET REGISTER, om exact
       de reden die twee regels hierboven bij crashasNietMeetbaar staat: een
       samenvattend getal loopt bij de eerstvolgende wijziging uit de pas met de
       rijen waaruit het komt. `per` is de bron; hier wordt hij alleen geteld. */
    crashproefGezakt: leesRegister('CRASHPROEF.json', (j) => j.telling.FAILED || 0),
    crashproefGeenLijf: leesRegister('CRASHPROEF.json', (j) => routesInStand(j, 'BLOCKED_BODY')),
    crashproefGeenWereld: leesRegister('CRASHPROEF.json', (j) => routesInStand(j, 'BLOCKED_WORLD')),
    crashproefGeenRol: leesRegister('CRASHPROEF.json', (j) => routesInStand(j, 'BLOCKED_ROLE')),
    crashproefOnbepaald: leesRegister('CRASHPROEF.json', (j) => routesInStand(j, 'BLOCKED_ONBEPAALD')),
    gevolgPadenOnbekend: leesRegister('GEVOLGDEKKING.json', (j) => j.tellers.onbekendeEffectpaden),
    gevolgContractVolledig: leesRegister('GEVOLGDEKKING.json', (j) => j.tellers.contractVolledig),
    gevolgContractenGezakt: leesRegister('GEVOLGDEKKING.json', (j) => j.tellers.contractenGezakt),
    handelingZonderVasteNaam: leesRegister('public/shared/handelingindex.json', (j) => require('./lib/handelingcontract').schuld(j).zonderVasteNaam),
    handelingOverlap: leesRegister('public/shared/handelingindex.json', (j) => require('./lib/handelingcontract').schuld(j).overlap.length),
    schermKopieparen: (() => { const k = require('./lib/schermkopie'); return k.kopieparen(k.schermen()).length; })(),
    eersteMinuutGezakt: leesRegister('EERSTEMINUUT.json', (j) => j.telling.gezakt),
    pakteMisgelopen: leesRegister('PAKTE.json', (j) => j.telling.misgelopen),
    menstaalTeVer: leesRegister('MENSTAALPROEF.json', (j) => j.telling.teVer),
    goudenPlakGebreken: leesRegister('MENSTAALPROEF.json', (j) => (j.goudenPlak.gebreken || []).length),
    samenhangGebreken: leesRegister('MENSTAALPROEF.json', (j) => (j.gesprekssamenhang.gebreken || []).length),
    referentGebreken: leesRegister('MENSTAALPROEF.json', (j) => (j.referentveiligheid.gebreken || []).length),
    geldGebreken: leesRegister('MENSTAALPROEF.json', (j) => (j.geldveiligheid.gebreken || []).length),
    bevestigGebreken: leesRegister('MENSTAALPROEF.json', (j) => (j.bevestigveiligheid.gebreken || []).length),
    verwijzingGebreken: leesRegister('MENSTAALPROEF.json', (j) => (j.verwijzingveiligheid.gebreken || []).length),
    mensmutatieZonderWacht: leesRegister('MENSMUTATIE.json', (j) => j.telling.geenWacht),
    bewijsAlleenKeten: leesRegister('BEWIJSLADDER.json', (j) => j.telling.alleenKeten),
    bewijsKetenEigen: leesRegister('BEWIJSLADDER.json', (j) => j.telling.ketenEigen),
    bewijsDeelsLokaalRijen: leesRegister('BEWIJSLADDER.json', (j) => j.telling.deelsLokaalRijen),
    veranderbereikZonderBereik: leesRegister('VERANDERBEREIK-RONDE.json', (j) => j.gemeten.zonderBereik),
    veranderbereikStatisch: leesRegister('VERANDERBEREIK-KENNIS.json', (j) => j.gemeten.statischBereik),
    /* Vers gerekend en niet uit het register gelezen: deze meting kost een paar
       milliseconden en een afdruk die achterloopt zou hier een groen getal
       geven voor een poort die inmiddels openstaat. */
    ...(() => {
      try {
        const t = require('./taalkwaliteit').meet();
        /* Geteld op de BESTANDEN en niet op het register: een schil die uit
           TAALSCHIL.json is verdwenen maar nog op schijf staat, is nog steeds
           offline beschikbaar -- en andersom is een register dat een taal
           belooft die er niet ligt, precies de stilte die dit huis niet wil. */
        const aanwezig = require('./taalschil').offlineTalen();
        return { taalPoortHoudtTegen: t.poortHoudtTegen, taalCellenVerkeerdSchrift: t.cellenVerkeerdSchrift,
          taalBetekenisOngemeten: t.betekenisOngemeten, taalSchilOffline: aanwezig };
      } catch (e) { return {}; }
    })()
  };
}

/* ONTBREEKT HIJ, OF IS HIJ KAPOT? DAT IS NIET HETZELFDE.

   Deze functie gaf voor allebei `null`, en de aanroeper maakte daar "nog niet
   vastgelegd" van: hij schreef een verse NORM.json weg op basis van waar de code
   NU staat, en gaf exitcode 0. Eén onleesbaar bestand -- een half geschreven
   commit, een verkeerde merge, een afgekapte schrijfactie -- en de hele lat was
   weg. Stilzwijgend, en met een groen vinkje.

   Dat is precies LAT.md regel 3 (een meter zakt als zijn invoer ontbreekt), in
   de ratel die daar zelf over gaat. Nu: ontbreken mag (dat is de eerste keer),
   maar onleesbaar is een fout en die overschrijft niets. */
/* De onthouden telling van scripts/tandeloos.js; zie de reden bij het gebruik. */
let tandeloosOnthouden = null;

function leesNorm() {
  if (!fs.existsSync(NORMBESTAND)) return null;                 // eerste keer: mag
  const ruw = fs.readFileSync(NORMBESTAND, 'utf8');
  try { return JSON.parse(ruw); }
  catch (e) { throw new Error('NORM.json staat er wel maar is onleesbaar (' + e.message +
    '). Herstel hem uit de git-historie; ik overschrijf de lat niet met de huidige stand.'); }
}

/* De vingerafdruk waar een prestatiecijfer alleen binnen geldig is. Bewust grof:
   kernen, geheugen, platform en modus. De node-versie zit er NIET in -- die
   wisselt vaker dan de machine en zou de lat elke upgrade wissen, terwijl het
   effect op deze cijfers klein is vergeleken met het aantal kernen. */
function bron(c) {
  if (!c || !c.machine) return null;
  return c.machine.kernen + 'k/' + c.machine.geheugenGB + 'g/' + c.machine.platform + '/' + (c.modus || '?');
}

/* WELK BESTAND DE ACTUELE CIJFERS DRAAGT. Apart en met een injecteerbare
   bestaat-controle, zodat een toets deze voorrang echt kan beproeven zonder
   bestanden in de repowortel te verzetten. De regel zelf is de kern van de
   splitsing: bestaat er een verse meting, dan wint die ALTIJD van de basislijn --
   anders laat een gezakte ronde de vorige geslaagde staan en meldt de ratel
   groen terwijl de laatste echte ronde zakte. */
function prestatiePad(bestaat) {
  const f = typeof bestaat === 'function' ? bestaat : fs.existsSync;
  return f(METINGBESTAND) ? METINGBESTAND : PRESTATIEBESTAND;
}

/* Geeft altijd hetzelfde soort antwoord: { cijfers, bron, reden }. `reden`
   ingevuld = niet bruikbaar, en dan zegt de aanroeper WAAROM. Nooit stil null. */
function leesPrestatie(bestand) {
  /* DE ACTUELE METING WINT VAN DE BASISLIJN, en die volgorde is het hele punt.

     Sinds beproeving.js de basislijn alleen na een GESLAAGDE ronde bijwerkt,
     zou lezen-uit-BEPROEVING.json betekenen dat een gezakte ronde de vorige
     geslaagde laat staan -- en dan meldt deze ratel vrolijk groen terwijl de
     laatste echte ronde zakte. Dat is erger dan de fout die we repareren.
     Daarom leest hij LAATSTE_METING.json zodra die bestaat: die is altijd van de
     laatste ronde, geslaagd of niet. De GEZAKT-regel hieronder maakt hem dan
     rood, zoals het hoort. */
  const pad = bestand || prestatiePad();
  if (!fs.existsSync(pad)) return { reden: 'BEPROEVING.json ontbreekt (draai: npm run beproeving)' };
  let c;
  try { c = JSON.parse(fs.readFileSync(pad, 'utf8')); }
  catch (e) { return { reden: 'BEPROEVING.json is onleesbaar (' + e.message + ')' }; }
  if (!c || !c.meters) return { reden: 'BEPROEVING.json heeft geen meters' };
  /* Een GEZAKTE ronde levert geen grondwaarde. De cijfers van een run die zijn
     eigen drempels niet haalde zijn geen norm om aan vast te houden. */
  if (c.oordeel !== 'PASS') return { reden: 'de laatste beproeving is GEZAKT (' + c.gezakteDrempels + ' drempel(s)); die cijfers zijn geen lat' };
  return { cijfers: c.meters, bron: bron(c), gedraaid: c.gedraaid,
    kalibratie: c.machine && c.machine.kalibratieBasisMs || null };
}

/* DE ACTUELE METING, die iets anders is dan de lat.

   leesPrestatie() hierboven beantwoordt precies een vraag: mogen deze getallen
   als lat dienen? Daar hoort een GEZAKTE ronde niet bij, en dat blijft zo -- een
   slechte ronde die de lat verlaagt en zichzelf daarna goedkeurt is een ratel die
   achteruit klikt.

   Maar "geen lat" werd tot 9 september 2026 verward met "geen meting". Een
   gezakte ronde kon nergens landen: BEPROEVING.json was tegelijk verslag en lat,
   en CI weigerde het bestand zodra het rood was. Dus bleef de laatste GESLAAGDE
   ronde staan, en mat de ratel 22 dagen tegen een basislijn die de code niet
   meer beschreef.

   Deze lezer is er voor de andere helft van die vraag: WAT stond er in de laatste
   ronde, geslaagd of niet. Hij oordeelt niet en hij levert nooit een lat; hij
   zorgt alleen dat rood bewijs zichtbaar blijft in plaats van te verdwijnen
   omdat er geen plek voor was. */
function leesMeting(bestand) {
  const pad = bestand || METINGBESTAND;
  if (!fs.existsSync(pad)) return null;
  let c;
  try { c = JSON.parse(fs.readFileSync(pad, 'utf8')); } catch (e) { return null; }
  if (!c || !c.meters) return null;
  return { meters: c.meters, oordeel: c.oordeel || null, gedraaid: c.gedraaid || null,
    gezakteDrempels: c.gezakteDrempels || 0, gezakteNamen: c.gezakteNamen || null,
    bron: bron(c), gezakt: c.oordeel !== 'PASS' };
}

/* Beweegt de meter de goede kant op, de verkeerde kant op, of staat hij stil? */
function oordeel(m, nu, norm) {
  if (nu === norm) return 'gelijk';
  const beter = m.richting === 'omlaag' ? nu < norm : nu > norm;
  return beter ? 'beter' : 'slechter';
}

/* ---------------------------- DE VEER -------------------------------------

   Een ratel houdt tegen dat het slechter wordt. Over STILSTAND zegt hij niets,
   en stilstand is groen: bij de laatste ronde stonden negentien van de
   drieentwintig meters op "gelijk", en dat mag zo blijven tot in lengte van
   dagen zonder dat er iets klaagt. inlineStijlAttributen mag eeuwig op 5863
   blijven staan; de poort gaat gewoon open.

   Dit is geen tand maar een veer. Hij verandert geen exitcode en houdt niets
   tegen -- hij stelt alleen de vraag die de ratel niet stelt: welke meter staat
   het langst stil terwijl er nog werk aan is?

   WAAROM HIJ NIET ZAKT, EN DAT IS EEN KEUZE EN GEEN ZWAKTE. Een poort die op
   stilstand zou zakken, koopt cosmetische winst: dan wordt er een attribuut
   verplaatst om de datum te verzetten, en dat is precies het soort beweging dat
   deze codebase al een keer heeft afgeleerd bij de dekkingsteller (op te poetsen
   met een zoek-en-vervang). Voor "wat is het langst blijven liggen" werkt wijzen
   beter dan dwingen: het antwoord is zelden oncomfortabel, alleen vergeten.

   WELKE METERS MEEDOEN: alleen die met een BEKEND einde. Een meter die omlaag
   moet en boven nul staat, of een percentage dat omhoog moet en onder de honderd.
   `testbestanden` en `e2eBestanden` hebben geen plafond -- meer toetsen is altijd
   beter en nooit af -- dus die zouden hier eeuwig bovenaan staan en de lijst
   onbruikbaar maken. De prestatiemeters doen niet mee omdat ze alleen binnen
   dezelfde machine vergelijkbaar zijn: een p99 die stilstaat op een andere runner
   zegt niets. */
function heeftEinde(m, waarde) {
  if (typeof waarde !== 'number') return false;
  if (m.richting === 'omlaag') return waarde > 0;
  return /Pct$/.test(m.sleutel) && waarde < 100;
}

function dagenTussen(a, b) {
  const ms = Date.parse(String(a) + 'T00:00:00Z') - 0;
  const bs = Date.parse(String(b) + 'T00:00:00Z');
  if (!Number.isFinite(ms) || !Number.isFinite(bs)) return null;
  return Math.max(0, Math.round((bs - ms) / 86400000));
}

/* De meters die nog werk hebben, langste stilstand eerst. `sinds` staat in
   NORM.json en wordt gezet op het moment dat een meter WERKELIJK verbetert.
   Ontbreekt hij, dan geldt de dag waarop de norm is vastgelegd -- dat is de
   eerste dag waarop we van deze meter iets weten, en het staat er als GESCHAT
   bij zodat niemand die datum voor een meting aanziet. */
function traagsteTanden(norm, vandaag) {
  const sinds = (norm && norm.sinds) || {};
  const grond = (norm && norm.vastgelegd) || null;
  const uit = [];
  for (const m of METERS) {
    const waarde = norm && norm.meters ? norm.meters[m.sleutel] : undefined;
    if (!heeftEinde(m, waarde)) continue;
    const vanaf = sinds[m.sleutel] || grond;
    if (!vanaf) continue;
    const dagen = dagenTussen(vanaf, vandaag);
    if (dagen === null) continue;
    uit.push({ sleutel: m.sleutel, waarde, sinds: vanaf, geschat: !sinds[m.sleutel], dagen, wat: m.wat });
  }
  return uit.sort((a, b) => b.dagen - a.dagen || String(a.sleutel).localeCompare(b.sleutel));
}

function toonVeer(norm, vandaag) {
  const traag = traagsteTanden(norm, vandaag);
  if (!traag.length) return;
  console.log('\n  \x1b[1mde veer\x1b[0m \x1b[2m(geen poort: welke meter staat het langst stil terwijl er nog werk aan is)\x1b[0m');
  for (const t of traag.slice(0, 3))
    console.log('  \x1b[2m' + String(t.dagen).padStart(4) + ' dagen  \x1b[0m' + t.sleutel.padEnd(22) +
      String(t.waarde).padStart(6) + '\x1b[2m  sinds ' + t.sinds + (t.geschat ? ' (geschat: de dag van de grondwaarde)' : '') + '\x1b[0m');
  if (traag.length > 3) console.log('  \x1b[2m' + (traag.length - 3) + ' meter(s) met minder stilstand niet getoond\x1b[0m');
}

function main() {
  const nu = meet();
  let norm;
  try { norm = leesNorm(); }
  catch (e) { console.error('\n  \x1b[31m' + e.message + '\x1b[0m\n'); return 2; }
  const vastleggen = process.argv.includes('--vastleggen');

  if (!norm) {
    console.log('\n\x1b[1mDE NORM\x1b[0m -- nog niet vastgelegd.\n');
    for (const m of METERS) console.log('  ' + m.sleutel.padEnd(22) + String(nu[m.sleutel]).padStart(6) + '   ' + m.wat);
    fs.writeFileSync(NORMBESTAND, JSON.stringify({ vastgelegd: new Date().toISOString().slice(0, 10), grens: NORM_GRENS, meters: nu }, null, 2) + '\n');
    console.log('\n  \x1b[32mNORM.json aangemaakt.\x1b[0m Vanaf nu mag geen van deze meters nog slechter worden.\n');
    return 0;
  }

  console.log('\n\x1b[1mDE NORM\x1b[0m\x1b[2m -- vastgelegd op ' + (norm.vastgelegd || '?') + '\x1b[0m\n');
  const slechter = [], beterDan = [], nieuw = [];
  for (const m of METERS) {
    const n = norm.meters[m.sleutel];
    /* HIER STOND EEN STIL `continue`. Een meter die je toevoegt maar nog niet
       vastlegt, deed dus helemaal niets en zei er ook niets over -- precies de
       vorm die deze hele ratel moet vangen. Nu staat hij er, elke run, tot
       iemand hem met --vastleggen een grondwaarde geeft. Zakken doet hij niet:
       zonder grondwaarde valt er niets te vergelijken, en een meter die faalt
       omdat hij nieuw is leert je niets. */
    if (n === undefined) { nieuw.push({ m, nu: nu[m.sleutel] }); continue; }
    const v = nu[m.sleutel];
    const o = oordeel(m, v, n);
    const merk = o === 'slechter' ? '\x1b[31mSLECHTER\x1b[0m' : o === 'beter' ? '\x1b[32mbeter   \x1b[0m' : '\x1b[2mgelijk  \x1b[0m';
    console.log('  ' + merk + '  ' + m.sleutel.padEnd(22) + String(v).padStart(6) +
      '\x1b[2m  (norm: ' + n + ')\x1b[0m');
    if (o === 'slechter') slechter.push({ m, nu: v, norm: n });
    if (o === 'beter') beterDan.push({ m, nu: v, norm: n });
  }

  for (const n of nieuw)
    console.log('  \x1b[36mNIEUW   \x1b[0m  ' + n.m.sleutel.padEnd(22) + String(n.nu).padStart(6) +
      '\x1b[2m  (nog geen grondwaarde -- leg vast met npm run norm:vast)\x1b[0m');

  /* ---------- de prestatiehelft ---------- */
  const pres = leesPrestatie();
  const machinepaar = MACHINEPAAR.lees();
  const presNorm = norm.prestatie || {};
  const heeftGrond = Object.keys(presNorm).length > 0;
  const presNieuw = [], presBeter = [];
  let presFout = null;

  console.log('\n  \x1b[1mprestatie\x1b[0m \x1b[2m(uit BEPROEVING.json)\x1b[0m');
  /* De actuele meting eerst, ook (juist) als hij rood is. Zonder deze regels
     eindigde een gezakte ronde als "GEEN CIJFERS" -- alsof er niet gemeten was,
     terwijl er wel degelijk gemeten was en het antwoord slecht was. Die twee
     horen niet op elkaar te lijken. */
  const meting = leesMeting();
  if (meting) {
    const wanneer = meting.gedraaid ? String(meting.gedraaid).slice(0, 16).replace('T', ' ') : 'onbekend';
    if (meting.gezakt) {
      console.log('  \x1b[31mLAATSTE METING GEZAKT\x1b[0m ' + meting.gezakteDrempels
        + ' drempel(s) -- gemeten ' + wanneer + ' op ' + (meting.bron || '?'));
      if (meting.gezakteNamen && meting.gezakteNamen.length) {
        console.log('  \x1b[31m  ' + meting.gezakteNamen.join(', ') + '\x1b[0m');
      }
      console.log('  \x1b[2m  (LAATSTE_METING.json; de lat in NORM.json blijft ongemoeid)\x1b[0m');
    } else {
      console.log('  \x1b[2mlaatste meting: PASS, gemeten ' + wanneer + ' op ' + (meting.bron || '?') + '\x1b[0m');
    }
  }
  if (pres.reden) {
    /* Ontbrekende invoer terwijl er een lat staat: dat is een fout en geen
       stilte. Staat er nog geen lat, dan is het een mededeling. Een GEZAKTE
       meting is hierboven al uitgeschreven; die telt hier als fout omdat de lat
       niet te controleren valt, maar hij verdwijnt niet meer uit beeld. */
    if (heeftGrond) { presFout = pres.reden; console.log('  \x1b[31mGEEN LAT\x1b[0m ' + pres.reden); }
    else console.log('  \x1b[2m' + pres.reden + ' -- nog geen prestatielat gezet\x1b[0m');
  } else if (heeftGrond && norm.prestatieBron && norm.prestatieBron !== pres.bron) {
    console.log('  \x1b[33mNIET VERGELEKEN\x1b[0m: deze ronde draaide op ' + pres.bron
      + ', de lat staat op ' + norm.prestatieBron + '.');
    console.log('  \x1b[2mEen p99 van een andere machine of modus is geen betere of slechtere p99, maar een andere.\x1b[0m');
  } else if (heeftGrond && norm.prestatieKalibratie && pres.kalibratie &&
      (pres.kalibratie / norm.prestatieKalibratie > 1.4 || norm.prestatieKalibratie / pres.kalibratie > 1.4)) {
    /* DEZELFDE VORM IS NOG NIET DEZELFDE MACHINE. Twee cloudcontainers met
       "4k/17g/linux/sqlite" bleken op ander silicium te draaien: de een
       haalde p99 144, de ander consistent 233 -- en de kalibratie (dezelfde
       vaste spin-werklast, in rust) verschilde navenant. Latenties vergelijken
       tussen die twee is dezelfde fout als darwin met linux vergelijken,
       alleen onzichtbaarder. De vorm-sleutel hierboven vangt dat niet; deze
       gemeten snelheid wel. Factor 1,4 en niet strakker: de kalibratie zelf
       heeft ruis (gemeten ruisfactor ~1,1-1,2 op een rustige machine). */
    console.log('  \x1b[33mNIET VERGELEKEN\x1b[0m: zelfde vorm (' + pres.bron + '), andere snelheid -- ' +
      'kalibratie nu ' + pres.kalibratie + ' ms, bij de lat ' + norm.prestatieKalibratie + ' ms.');
    console.log('  \x1b[2mEen p99 van trager silicium is geen slechtere p99, maar een andere. De lat verzet\x1b[0m');
    console.log('  \x1b[2malleen wie op vergelijkbare snelheid meet, of met de hand (met reden, in de historie).\x1b[0m');
  } else if (heeftGrond && norm.prestatieKalibratie && !pres.kalibratie) {
    console.log('  \x1b[33mNIET VERGELEKEN\x1b[0m: deze BEPROEVING.json draagt geen kalibratie; draai npm run beproeving opnieuw.');
  } else if (heeftGrond && pres.kalibratie && !norm.prestatieKalibratie) {
    /* De lat komt uit een tijd dat de snelheid niet werd meegemeten. Tegen
       zo'n lat is elke vergelijking een gok -- misschien zelfde silicium,
       misschien niet, en dat verschil is precies wat hier fout ging. */
    console.log('  \x1b[33mNIET VERGELEKEN\x1b[0m: de lat draagt geen kalibratie (hij is gezet voordat de snelheid werd meegemeten).');
    console.log('  \x1b[2mZet de lat met de hand op de cijfers van een ronde MET kalibratie (met reden, in de historie);\x1b[0m');
    console.log('  \x1b[2mvanaf dan vergelijkt hij alleen nog metingen van vergelijkbaar silicium.\x1b[0m');
  } else {
    for (const m of PRESTATIEMETERS) {
      const v = pres.cijfers[m.sleutel];
      if (v == null) { console.log('  \x1b[2mniet gemeten\x1b[0m ' + m.sleutel); continue; }
      const n = presNorm[m.sleutel];
      if (n === undefined) { presNieuw.push({ m, nu: v }); continue; }
      const o = oordeel(m, v, n);
      const merk = o === 'slechter' ? '\x1b[31mSLECHTER\x1b[0m' : o === 'beter' ? '\x1b[32mbeter   \x1b[0m' : '\x1b[2mgelijk  \x1b[0m';
      console.log('  ' + merk + '  ' + m.sleutel.padEnd(22) + String(v).padStart(6) + '\x1b[2m  (norm: ' + n + ')\x1b[0m');
      /* Mat de weekronde main op dezelfde machine (lib/machinepaar.js), en is deze meting niet
         trager, dan is de lat hier een streefdoel. Zonder zo'n paar blijft hij hard. */
      const paarUitslag = o === 'slechter' && MACHINEPAAR.geldtVoor(machinepaar, pres) && machinepaar.resultaten[m.sleutel];
      if (paarUitslag && !paarUitslag.trager)
        console.log('  \x1b[33mSTREEFDOEL OPEN\x1b[0m  niet trager dan main; ' + MACHINEPAAR.zin(m.sleutel, paarUitslag));
      else if (o === 'slechter') slechter.push({ m, nu: v, norm: n });
      if (o === 'beter') presBeter.push({ m, nu: v, norm: n });
    }
    for (const n of presNieuw)
      console.log('  \x1b[36mNIEUW   \x1b[0m  ' + n.m.sleutel.padEnd(22) + String(n.nu).padStart(6) +
        '\x1b[2m  (nog geen grondwaarde)\x1b[0m');
    console.log('  \x1b[2mgemeten op ' + (pres.gedraaid || '?').slice(0, 16).replace('T', ' ') + ' op ' + pres.bron + '\x1b[0m');
  }

  if (presFout) {
    console.log('\n\x1b[31m  DE PRESTATIELAT KAN NIET WORDEN GECONTROLEERD.\x1b[0m\n');
    console.log('    ' + presFout);
    console.log('\n  Er staat een prestatielat in NORM.json, dus deze cijfers horen er te zijn.');
    console.log('  Een ratel zonder invoer is geen ratel; hij zwijgt dan precies wanneer het ertoe doet.\n');
    return 1;
  }

  if (slechter.length) {
    console.log('\n\x1b[31m  DE NORM IS NIET GEHAALD.\x1b[0m\n');
  console.log('  \x1b[2mbereik: de ratels en aantalsnormen in NORM.json. Zegt niets over gedrag, routedekking, ketens of documentwaarheid.\x1b[0m\n');
    for (const s of slechter)
      console.log('    ' + s.m.sleutel + ': ' + s.nu + ' terwijl de norm ' + s.norm + ' is  -- ' + s.m.wat);
    console.log('\n  Dit is geen advies. Wat een keer goed was, hoort niet stilletjes slechter te');
    console.log('  worden. Herstel het, of verlaag de norm met de hand in NORM.json -- dan staat');
    console.log('  het als bewuste keuze in de historie.\n');
    return 1;
  }

  /* De veer komt NA het oordeel en voor de schrijfactie: hij hoort bij een
     gehaalde ronde ("en wat ligt er dan nog?") en niet bij een gezakte, want dan
     is de gezakte meter het onderwerp en niet de traagste. */
  toonVeer(norm, new Date().toISOString().slice(0, 10));

  const teSchrijven = beterDan.length + nieuw.length + presBeter.length + presNieuw.length;
  if (teSchrijven && !vastleggen) {
    console.log('\n\x1b[32m  De norm is gehaald\x1b[0m' +
      (beterDan.length + presBeter.length ? ', en op ' + (beterDan.length + presBeter.length) + ' punt(en) ruim' : '') +
      (nieuw.length + presNieuw.length ? '; ' + (nieuw.length + presNieuw.length) + ' meter(s) wachten nog op een grondwaarde' : '') + '.');
    console.log('  \x1b[2mLeg dat vast met: node scripts/norm.js --vastleggen\x1b[0m\n');
  console.log('  \x1b[2mbereik: de ratels en aantalsnormen in NORM.json. Zegt niets over gedrag, routedekking, ketens of documentwaarheid.\x1b[0m\n');
    return 0;
  }
  /* HIER STOND `if (beterDan.length && vastleggen)`. Een meter die je toevoegt
     terwijl er verder niets verbeterde, viel dus door naar "de norm is gehaald"
     en werd NOOIT vastgelegd -- hij bleef eeuwig zonder grondwaarde en dus
     eeuwig tandeloos. Nieuwe meters zijn nu op zichzelf reden om te schrijven. */
  if (teSchrijven) {
    /* Alleen de verbeterde meters opschuiven. Een meter die gelijk bleef of
       (onmogelijk, want dan waren we hierboven al gestopt) slechter werd, raken
       we niet aan.
       De overige velden van NORM.json blijven staan: `notities` draagt de reden
       van een met de hand verlaagde norm, en die mag niet bij de eerstvolgende
       --vastleggen stilzwijgend verdwijnen. */
    const vandaag = new Date().toISOString().slice(0, 10);
    const uit = { ...norm, vastgelegd: vandaag, meters: { ...norm.meters }, sinds: { ...(norm.sinds || {}) } };
    /* DE DATUM HOORT BIJ DE METER EN NIET BIJ HET BESTAND. `vastgelegd` staat op
       de dag waarop er voor het LAATST iets is opgeschoven, welke meter dan ook.
       Daaruit is niet af te lezen dat inlineStijlAttributen sinds april niet is
       bewogen terwijl de dekking wekelijks stijgt -- en juist dat verschil is wat
       de veer hierboven laat zien. Vandaar een datum per meter, gezet op het
       moment dat hij werkelijk verbetert. */
    for (const b of beterDan) { uit.meters[b.m.sleutel] = b.nu; uit.sinds[b.m.sleutel] = vandaag; }
    for (const m of METERS) if (uit.meters[m.sleutel] === undefined) {
      uit.meters[m.sleutel] = nu[m.sleutel];
      uit.sinds[m.sleutel] = vandaag;                 // een nieuwe meter begint vandaag stil te staan
    }
    /* De prestatielat schrijven we alleen als er cijfers ZIJN en ze van dezelfde
       machine en modus komen. Anders zou een ronde op een andere machine de lat
       stilletjes verzetten -- omhoog of omlaag, allebei fout. */
    if (presBeter.length || presNieuw.length) {
      uit.prestatie = { ...(norm.prestatie || {}) };
      for (const b of presBeter) uit.prestatie[b.m.sleutel] = b.nu;
      for (const n of presNieuw) uit.prestatie[n.m.sleutel] = n.nu;
      uit.prestatieBron = pres.bron;
      if (pres.kalibratie) uit.prestatieKalibratie = pres.kalibratie;
      uit.prestatieGemeten = pres.gedraaid;
    }
    uit.grens = NORM_GRENS;
    fs.writeFileSync(NORMBESTAND, JSON.stringify(uit, null, 2) + '\n');
    if (beterDan.length) {
      console.log('\n  \x1b[32mNorm strakker gezet op ' + beterDan.length + ' punt(en).\x1b[0m');
      for (const b of beterDan) console.log('    ' + b.m.sleutel + ': ' + b.norm + ' -> ' + b.nu);
    }
    if (nieuw.length) {
      console.log('  \x1b[36m' + nieuw.length + ' nieuwe meter(s) vastgelegd.\x1b[0m');
      for (const n of nieuw) console.log('    ' + n.m.sleutel + ': ' + n.nu);
    }
    if (presBeter.length) {
      console.log('  \x1b[32mPrestatielat strakker gezet op ' + presBeter.length + ' punt(en).\x1b[0m');
      for (const b of presBeter) console.log('    ' + b.m.sleutel + ': ' + b.norm + ' -> ' + b.nu);
    }
    if (presNieuw.length) {
      console.log('  \x1b[36m' + presNieuw.length + ' prestatiemeter(s) vastgelegd\x1b[0m \x1b[2m(geldig op ' + pres.bron + ')\x1b[0m');
      for (const n of presNieuw) console.log('    ' + n.m.sleutel + ': ' + n.nu);
    }
    console.log('');
    return 0;
  }

  console.log('\n  \x1b[32mDe norm is gehaald.\x1b[0m\n');
  console.log('  \x1b[2mbereik: de ratels en aantalsnormen in NORM.json. Zegt niets over gedrag, routedekking, ketens of documentwaarheid.\x1b[0m\n');
  return 0;
}

if (require.main === module) process.exit(main());
module.exports = { meet, keuringRapport, losseRatels, leesNorm, METERS, schoon, traagsteTanden, heeftEinde, dagenTussen, oordeel, leesActivering, leesLoopFabric, leesTredeproef, leesWekkers, leesRondgang, leesZaakwig, leesEdge, leesSchil, leesMeetleer,
  PRESTATIEMETERS, leesPrestatie, leesMeting, prestatiePad, bron, PRESTATIEBESTAND, METINGBESTAND, telOngeijkt, telInlineStijl, telSkips,
  telBewijslaag };
