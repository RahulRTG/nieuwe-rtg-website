/* Bouwt identiteitsregistratie en de gedeelde sessiebron.
   De resolver blijft dezelfde bron voor leden, AI en isolatie; de contractstand
   leest de later gebouwde kern. De HTTP-poort woont in lid-auth.js. */
'use strict';
module.exports = ({ DEMO, PERSONAS, accounts, db, save, bewerkCollectie, kernGeef, sessionFor }) => {
/* Het sessieregister van MIJN RTG (blok 1). Het houdt de CONTEXT van een sessie
   bij -- waarmee zij ontstond, aan welk toestel zij gebonden is, namens wie er
   gehandeld wordt -- en verleent zelf geen enkele toegang. Zie de kop van
   kern/identiteit/sessieregister.js voor waarom dat een apart ding moet zijn. */
const sessieregister = require('../kern/identiteit/sessieregister').maakSessieregister({ db, save });
/* Het toestelregister hoort naast het sessieregister en niet erin: een toestel
   overleeft zijn sessies, en een sessie kan aan een toestel gebonden zijn zonder
   dat het toestel bij die sessie hoort. Twee levensduren, twee registers. */
const toestellen = require('../kern/identiteit/toestellen').maakToestellen({ db, save, bewerkCollectie });
/* Het bezitsbewijs leunt op het toestelregister (daar ligt de publieke sleutel)
   en wordt door auth gebruikt; daarom hier, naast de andere twee. */
/* ZIJN ENIGE SCHRIJFACTIE IS BOEKHOUDING VAN DE DEUR: de jti van elk bewijs gaat
   de database in tegen herhaling, bij elk getekend verzoek en wat de route
   daarna ook doet. De effectmeter telt dat in het vak `huisspoor` en niet als
   opslag van de route (zie alsHuisspoor() in ../effectmeter.js); anders meet
   elke getekende leesroute als schrijver. Aan het bewijs zelf verandert niets. */
const effectmeter = require('../effectmeter');
const bezitsbewijs = require('../kern/identiteit/bezitsbewijs').maakBezitsbewijs({ db, toestellen,
  bewerkCollectie: (naam, werk) => effectmeter.alsHuisspoor(() => bewerkCollectie(naam, werk)) });
/* De tweede factor woont bij accounts en niet bij db.data: het geheim gaat het
   versleutelde ledendossier in (zie de kop van kern/identiteit/tweefactor.js). */
const tweefactor = require('../kern/identiteit/tweefactor').maakTweefactor({ accounts });
/* Commerciele toestemming: standaard uit, met tijdstip en herkomst. Hij levert
   ook `commercieelStand` en `commercieelZet` aan het Consent Center, zodat
   "wie mag mij benaderen" op hetzelfde scherm staat als "wie mag iets van mij
   zien" -- een lid hoort niet te moeten weten dat dat twee lagen zijn. */
const commercieel = require('../kern/identiteit/commercieel').maakCommercieel({ db, save });
/* De doelpoort hoort HIER en niet bij de gegevenskaart: hij leunt op de
   commerciele laag hierboven (daar woont de toestemming, en er komt geen tweede
   boekhouding bij) en hij moet meetbaar zijn vanuit het kantoor. Hij weigert in
   de standaardstand nog niets -- zie de kop van kern/identiteit/doelpoort.js. */
const doelpoort = require('../kern/identiteit/doelpoort').maakDoelpoort({ commercieel });

/* DE CONTRACTSTAND VAN EEN LID, in de schaduw (AFSPRAAK.md stap 3).

   WAT HIER WORDT GESLOTEN. `kern/commercie/contract.js` is een volwaardige
   overeenkomstmotor, en geteld op 11 september 2026 vroegen 46 ledenroute-bestanden
   naar de pas van een lid -- 45 of hij geen gast is, 1 naar een specifieke
   betalende pas, en NUL of de overeenkomst nog loopt. De pas hangt aan `sess.tier`,
   die een mens een keer omhoog zet en die daarna nooit meer beweegt. Een opgezegd
   contract laat de pas dus staan, en niemand weet hoe vaak dat voorkomt.

   DIT HOUDT NIEMAND TEGEN. Beide regels staan in SCHADUW (zie
   kern/commercie/schaduw.js): ze oordelen, ze tellen, en ze laten iedereen door.
   Pas als er bewijs is -- 200 waarnemingen over 7 dagen -- mag een mens er een
   aanzetten, en dat is stap 7 en geen schakelaar hier.

   EEN WEGING PER LID EN NIET PER VERZOEK, en dat is geen zuinigheid maar de juiste
   EENHEID. De vraag is "hoeveel leden hebben een pas zonder lopende afspraak", niet
   "hoeveel verzoeken". Per verzoek tellen zou het getal laten bepalen door wie het
   hardst klikt, en dat is precies het soort maat dat LEVEN.md verbiedt (nooit
   vergelijkend) en KOSTEN.md over opslag opmerkt (wie een stand als stroom telt,
   ziet de rekening van wie niets doet het hardst groeien). De keerzijde staat
   hieronder: de teller van deze twee regels is dus NIET vergelijkbaar met die van
   de abonnementspoort, die per verzoek telt.

   En het scheelt echt iets: auth() draait op elk ledenverzoek, en `schaduw.weeg`
   schrijft. Per verzoek wegen zou een opslagactie aan elk verzoek hangen. */
const kernVoorAuth = new Proxy({}, { get: (_, naam) => {
  try { const k = kernGeef && kernGeef(); return k ? k[naam] : undefined; } catch (e) { return undefined; }
} });
const lidpoort = require('../kern/commercie/lidpoort');
// het oordeel per verzoek en de schaduwteller per venster: zie ./contractstand.js
const contractStandVoor = require('./contractstand')({ kernVoorAuth, lidpoort });

/* Eén resolver voor leden-, AI- en isolatiepoorten; het contextregister
   verandert geen autorisatiebesluit. */
const { resolveSession } = require('./sessieoplosser')({
  DEMO, PERSONAS, sessionFor, accounts, sessieregister
});

/* DE ISOLATIEPOORT DEELT resolveSession OOK, en dat moest wel. Die middleware
   staat VOOR `auth`, dus req.session bestaat daar nog niet; zonder deze regel
   viel de drager `identiteit` terug op null en keek de poort langs de gewoonste
   beschermstand heen (gemeten: nul gewogen verzoeken tegenover 117 met een
   stand op `sessie`). Inhangen en niet nabouwen: resolveSession heeft nu drie
   takken, en een tweede kopie geeft een ander antwoord zodra er een vierde
   bijkomt -- die derde tak (`sid` uit het sessieregister) kwam van main en had
   een kopie meteen achterhaald. */
require('../kern/isolatie/sessiedragers').zetSessieOplosser(resolveSession);

/* De AI-poort deelt resolveSession met auth hieronder: een vertaalverzoek en een
   gewone API-aanroep horen dezelfde sessies te herkennen. */
const aiPoort = require('../kern/aipoort').maakAiPoort({ resolveSession });

  return { aiPoort, sessieregister, toestellen, bezitsbewijs, tweefactor,
    commercieel, doelpoort, contractStandVoor, resolveSession };
};
