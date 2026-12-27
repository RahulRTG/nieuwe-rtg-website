/* ============================================================================
   BURGERPADEN -- welke verzoeken pseudoniem in de sporen komen (POLITIEK.md
   fase C3, besluit van 25 september 2026).

   Een burger die een kwestie inbrengt, staat in DemocratieOS alleen als een
   inbrengersnummer, en alleen kern/democratie/koppeling.js weet welke mens
   erachter zit. De twee sporen die elk verzoek vastleggen (lib/handelingsspoor
   en het API-spoor in opzet/auditspoor.js) schreven er naast het pad zijn
   RTG-sleutel, een tijd tot op de milliseconde en een afdruk van het lichaam
   bij. Die afdruk van `{ id: 'KW-...' }` is door het kantoor na te rekenen, dus
   het spoor legde precies de koppeling die de laag zelf niet maakt.

   HET BESLUIT IS NIET "GEEN SPOOR" MAAR "GEEN ONNODIG IDENTIFICEERBAAR SPOOR".
   De regel blijft staan -- dat een handeling plaatsvond, op welk pad en met
   welke uitslag -- maar zonder sleutel, zonder afdruk en met alleen de DAG.
   Wie namens het kantoor over een kwestie beslist, blijft wel op naam staan:
   dat gaat via /api/office/democratie/ en valt hier met opzet buiten.

   DE TWEEDE LIJST (22 december 2026): WAAR HET HUIS GEHEIM OF ANONIEM BELOOFT.
   "Wie wat stemde, ziet niemand" en "het stembriefje blijft geheim" stonden al
   op het scherm en in de code, en ook van zo'n stem hielden de twee sporen de
   sleutel, de milliseconde en een afdruk bij. Een stem heeft drie mogelijke
   inhouden: die afdruk was in een handomdraai na te rekenen. Per regel staat
   welke belofte erachter zit. Een pad zonder zo'n belofte hoort hier niet, want
   een regel zonder sleutel kan een betwiste handeling niet meer uitleggen.

   - Het spoor kent het pad en niet de keuze: ook een melding OP NAAM staat er
     zonder sleutel in. De naam staat waar hij hoort, bij de melding zelf.
   - Het zijn vaste paden. Ze gaan door vastePaden() uit ../web/routeindex.js:
     de router brengt /api/beraad/stem/ bij dezelfde handler, en een letterlijke
     vergelijking schreef daar gewoon de sleutel op.
   - Het doorgeefjournaal (kern/doorgeefjournaal.js) noemt nooit wie, en krijgt
     hier alleen de dag: met de milliseconde was hij in de andere sporen te vinden.
   - Niemand stemt hierdoor twee keer. Een dubbele stem wordt geweigerd op de
     stand van het domein zelf en nooit op een spoor.

   Wat dit NIET wegneemt, voor beide lijsten: de volgorde van de regels in een
   keten blijft zichtbaar (kern/democratie/bewijsstand.js). En een regel van voor
   zijn datum blijft zoals hij is, want herschrijven breekt de keten; hij gaat
   weg met de termijn van het spoor. */
'use strict';

const { vastePaden } = require('../web/routeindex');

const BURGERPADEN = ['/api/member/democratie/'];
const BELOOFD = new Map([
  ['/api/beraad/stem', 'wie wat stemde, ziet niemand (kern/beraad/zicht.js)'],
  ['/api/overheid/stem', 'het stembriefje blijft geheim (kern/overheid/bestuur.js)'],
  ['/api/foundation/school/peiling/antwoord', 'de schoolpeiling is anoniem (school/peiling.js)'],
  ['/api/foundation/school/peiling/antwoord-personeel', 'de schoolpeiling is anoniem (school/peiling.js)'],
  ['/api/rtfos/melding/maak', 'de melder mag anoniem blijven, en dan ook echt (kern/rtfos/integriteit.js)'],
  ['/api/staff/trust/send', 'verstuur anoniem, buiten de werkgever om (routes/staff/dienst-vertrouwen.js)'],
  ['/api/staff/trust/thread', 'wie hier meeleest, schreef er ook (routes/staff/dienst-vertrouwen.js)']
]);
const PSEUDONIEM = 'burger (pseudoniem)';

const isBurgerpad = (pad) => {
  const p = String(pad || '').split('?')[0];
  return BURGERPADEN.some(v => p.startsWith(v)) || vastePaden(p).some(v => BELOOFD.has(v));
};

/* Alleen de dag, in dezelfde vorm als een gewone tijd, zodat een lezer die
   een ISO-tijd verwacht niet breekt. */
const dag = (ms) => new Date(ms == null ? Date.now() : ms).toISOString().slice(0, 10) + 'T00:00:00.000Z';
// De dag van een tijd die er al stond; null als het geen tijd is.
const dagVan = (at) => (Number.isFinite(Date.parse(at)) ? dag(Date.parse(at)) : null);

module.exports = { BURGERPADEN, BELOOFD, PSEUDONIEM, isBurgerpad, dag, dagVan };
