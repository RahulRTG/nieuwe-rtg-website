/* EEN KLEIN GETAL WIJST EEN MENS AAN.

   "1 aangemelde klant" is voor een zaak die weet wie zich gisteren aanmeldde
   geen aantal maar een naam. Daarom krijgt een zaak onder de vijf niet het getal
   te zien maar dat het er minder dan vijf zijn. Dezelfde grens als bij "Uw
   publiek" (./marketing/studio.js MIN_KLANTEN); hier staat hij als regel, zodat
   de verzonden map (./rtmail-massa.js), de draaiboeken, de Email Analyst, de
   campagnes en de nieuwsbrief niet elk hun eigen versie krijgen.

   NUL MAG ALLEEN ALS ER NIEMAND ACHTER ZIT. Bij het totaal van de aanmeldingen
   is dat zo, en een manager moet kunnen zien dat er niets te versturen valt. Op
   twee plekken is het niet zo, want daar kent de zaak de mens er al bij:
   - een campagne (./marketing/campagnes.js). De zaak ziet een nieuwe reservering
     met codenaam binnenkomen; springt de teller dan van 0 naar "minder dan 5", dan
     weet zij wie er via de campagne kwam. Van 0 tot en met 4 staat er dus altijd
     hetzelfde: `vanaf` en `nogGeen`;
   - een draaiboekregel met maar een paar klanten erin, of juist erbuiten. Valt alleen
     Anna erin, dan zegt 0 dat zij niet aangemeld is en "minder dan 5" dat zij het wel
     is. Daar staat helemaal geen aantal (./marketing/draaiboekregels.js `aantalDicht`), ook
     niet bij de mailing die eruit voortkomt: `mailing`.

   EN HET GETAL IS VAN GISTEREN. De zaak ziet elke bon en elke reservering met codenaam
   binnenkomen. Verspringt een teller op dat moment, dan zegt hij iets over die ene. De
   campagnes, de draaiboeken en het totaal van de aanmeldingen (./marketing/aanmelding.js
   `stand`) tonen daarom de stand van gisteravond.

   WAT DIT NIET DEKT: het VERSCHIL tussen twee tellingen. Vallen er 6 klanten in
   de regel van 60 dagen en 5 in die van 90, dan is het verschil een mens. Is er op een
   dag maar een klant, of kwamen ze allemaal of geen van alle via de campagne, dan zegt
   de stand van de volgende ochtend het van hen. En is de regel te klein voor een aantal,
   dan zegt nog altijd dat er een mail uitging, of juist niet, of die ene klant zich
   aanmeldde. Dat vraagt afronden of niet versturen, en dat is een besluit van de
   eigenaar (MARKETING.md par. 3.3); deze module doet niet alsof ze het oplost. */
'use strict';

const MIN = 5;
const heel = (n) => Math.max(0, Math.floor(Number(n) || 0));
/* null betekent hier "te klein om te tonen", want zo komt het uit `getal`. Wat
   al is weggelaten blijft dus weggelaten en wordt nergens een nul. */
const klein = (n) => n === null || (heel(n) > 0 && heel(n) < MIN);

/* Het getal, of null als het te klein is om te tonen. */
const getal = (n) => (klein(n) ? null : heel(n));

/* Dezelfde regel in woorden: "12 aangemelde klanten", "minder dan 5 aangemelde
   klanten". Altijd meervoud: een staat er nooit. */
const woorden = (n, meervoud) => (klein(n) ? 'minder dan ' + MIN : String(heel(n))) + ' ' + meervoud;

/* De strengere vorm, waar ook nul iemand aanwijst: vanaf vijf het getal, en
   daaronder altijd null en altijd "nog geen 5 ...". */
const vanaf = (n) => (heel(n) < MIN ? null : heel(n));
const nogGeen = (n, meervoud) => (heel(n) < MIN ? 'nog geen ' + MIN : String(heel(n))) + ' ' + meervoud;

/* Een mailing aan aangemelde klanten, zoals de zaak hem te zien krijgt. Is het aantal
   dicht, dan staat er waarom. De zin past aan beide kanten: een mail aan veertig klanten
   met maar twee vaste klanten erbuiten heeft genoeg ontvangers, en toch geen aantal. */
const TE_WEINIG = 'er vallen te weinig klanten binnen de regel van dit draaiboek, of juist erbuiten';
const mailing = (n, dicht) => (dicht ? { aantal: null, tekst: 'aangemelde klanten; wij noemen geen aantal, want ' + TE_WEINIG }
  : { aantal: getal(n), tekst: woorden(n, 'aangemelde klanten') });

/* Een mailing van voor 22 december 2026 draagt het echte getal nog in haar zin ("aan 3
   aangemelde klanten", in het logboek "aan 3 aangemelde(n)"). Er is niets omgeschreven:
   wie zo'n zin aan de zaak laat zien, haalt hem hierlangs. */
const OUDE_ZIN = /\baan (\d+) aangemelde(\(n\)| klant(?:en)?\b| leden\b)/g;
const zin = (tekst) => (typeof tekst !== 'string' ? tekst : tekst.replace(OUDE_ZIN, (heleZin, n, wie) =>
  (klein(n) ? 'aan ' + woorden(n, wie === '(n)' ? 'aangemelden' : wie === ' leden' ? 'aangemelde leden' : 'aangemelde klanten') : heleZin)));

module.exports = { MIN, klein, getal, woorden, vanaf, nogGeen, mailing, TE_WEINIG, zin };
