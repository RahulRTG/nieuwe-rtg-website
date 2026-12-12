/* HET VRIJGAVEREGISTER: welke capabilities dit huis los aan en uit kan zetten,
   en wat elk van ze nodig heeft voordat hij werkelijk BESCHIKBAAR is.

   WAAROM DIT BESTAAT. Het besluit van de eigenaar: wat juridisch, operationeel,
   bij een provider of qua bewijs nog niet voor productie mag, wordt NIET
   weggehaald. Het wordt volledig gebouwd en getoetst, en staat achter EEN
   centrale, expliciete poort die bij twijfel dicht is. Weghalen kost twee keer
   bouwen; een losse vlag per plek kost een huis vol poorten die elk een eigen
   definitie van "aan" hebben. Vandaar een register in code, op een plek.

   VIJF ASSEN, nooit opgeteld tot een cijfer: geimplementeerd (de code staat
   er; anders `false` met reden), geverifieerd (bewijs gebonden aan DEZE
   release, ./bewijs.js), geautoriseerd (kern/bevoegdheid/ of een vastgelegd
   extern besluit), ingeschakeld (een mens zette hem aan, ./stand.js) en
   beschikbaar (alle vier, plus gezonde afhankelijkheden en een actor met recht).
   Ontbreekt er een of is er een onbekend: dicht.

   WAT ER BEWUST NIET IS: een `MONEY_ENABLED`. Elke geldhandeling die financieel
   iets anders is (geld ontvangen, opwaarderen, terugbetalen, een partner
   afrekenen, saldo terugstorten), staat hier als eigen regel en gaat los aan en
   uit. Een generieke geldschakelaar zou bij de eerste storing in de
   uitbetaalrail ook het ontvangen stilleggen -- of, erger, bij het aanzetten
   van het ontvangen ook het uitbetalen openen.

   WOORDEN. `vrijgave` gaat in dit huis over het VRIJGEVEN van iets voor
   productie (server/config/foundation-vrijgave.js gebruikt het in dezelfde
   betekenis, voor de Foundation als geheel). `capability` heeft hier de
   betekenis uit OS.md: platformvermogen ("mag deze aanroep, en doet hij het?"),
   nooit domeinvermogen. `VERMOGENS` (twee keer bezet) en `mandaat` worden hier
   niet gebruikt; de bevoegdheden heten `bevoegdheid.vermogen` omdat het daar
   letterlijk een sleutel uit kern/bevoegdheid/lijst.js IS. */
'use strict';

/* De standen. Gesloten lijst: een stand die hier niet staat, is een
   CONFIGURATIEFOUT en nooit een variant van uit of aan (./stand.js). */
const STANDEN = Object.freeze(['disabled', 'shadow', 'sandbox', 'enabled', 'suspended', 'emergency_disabled']);

/* Alleen `enabled` en `sandbox` laten iets GEBEUREN (./oordeel.js). `shadow`
   rekent het oordeel uit en telt het, zodat een nieuwe regel eerst meeloopt
   (CONTROLPLANE.md par. 5.3), maar het effect blijft dicht; `sandbox` werkt
   alleen op een rail zonder echt geld en nooit in een openbare installatie.

   ACTIVEREND: uitzetten moet altijd snel kunnen (een noodknop die een passkey
   vraagt is geen noodknop); aanzetten van geld of veiligheid vraagt een verse
   passkey, en schaduw telt daarbij als aanzetten. */
const ACTIVEREND = Object.freeze(['enabled', 'sandbox', 'shadow']);

/* De rails zonder echt geld (NEPRAILS, LOKALE_NEPRAILS) en de echte providers:
   ./rails.js. */
const { NEPRAILS, LOKALE_NEPRAILS, ECHTE_PROVIDERS } = require('./rails');

const REGISTER = require('./capabilitycatalogus')(STANDEN);

const OP_ID = new Map(REGISTER.map(c => [c.id, c]));
const vind = id => (typeof id === 'string' && OP_ID.get(id)) || null;
const { BESLUITEN } = require('./besluiten');
/* De keuring staat in ./registerkeur.js; hier alleen doorgegeven, met dit
   register als standaard. */
const valideerRegister = (lijst = REGISTER, opties) => require('./registerkeur').valideerRegister(lijst, opties);

module.exports = { STANDEN, ACTIVEREND, NEPRAILS, LOKALE_NEPRAILS, ECHTE_PROVIDERS, REGISTER, BESLUITEN,
  valideerRegister, vind };
