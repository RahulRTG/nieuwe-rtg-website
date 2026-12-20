/* HET IDEM-REGISTER, deel "marketing" -- het marketingteam van een zaak
   (server/routes/supplier/marketing.js, MARKETING.md).

     leest           het dossier en de balie: de motor schrijft niets;
     nietIdempotent  de vier schrijvers (de agent dient een voorstel in). De motor beantwoordt een herhaling zelf
                     uit de stand (versie van het dossier, status van een
                     voorstel); een teruggespeeld eerste antwoord zou een stand
                     melden die intussen veranderd kan zijn. */
'use strict';

const STAND = 'de motor beantwoordt een herhaling zelf uit de actuele stand (dossierversie of status van het voorstel); een teruggespeeld antwoord zou een stand melden die intussen veranderd kan zijn';

const SLEUTELS = {
  'POST /api/supplier/marketing/dossier': { leest: true },
  'POST /api/supplier/marketing/balie': { leest: true },
  'POST /api/supplier/marketing/dossier/zet': { nietIdempotent: true, waarom: STAND },
  'POST /api/supplier/marketing/balie/voorstel': { nietIdempotent: true, waarom: STAND },
  'POST /api/supplier/marketing/balie/beslis': { nietIdempotent: true, waarom: STAND },
  'POST /api/supplier/marketing/agent': { nietIdempotent: true,
    waarom: 'elk verzoek is een nieuw voorstel op de balie; een dubbel gaat nergens heen zonder goedkeuring van de manager' },
  'POST /api/supplier/marketing/draaiboek': { leest: true },
  'POST /api/member/zaakpost': { leest: true },
  'POST /api/supplier/marketing/draaiboek/start': { nietIdempotent: true,
    waarom: 'starten dient een nieuw voorstel in op de balie; een dubbel gaat nergens heen zonder goedkeuring van de manager' },
  'POST /api/supplier/marketing/hergebruik': { nietIdempotent: true,
    waarom: 'de motor beantwoordt een herhaling zelf uit de balie: een uitgang met al een afgeleid voorstel wordt overgeslagen en dat staat in het antwoord' },
  'POST /api/supplier/marketing/vindbaarheid': { leest: true },
  'POST /api/supplier/marketing/vindbaarheid/voorstel': { nietIdempotent: true,
    waarom: 'de SEO Writer dient een nieuw voorstel in op de balie; een dubbel gaat nergens heen zonder goedkeuring van de manager' },
  'POST /api/supplier/marketing/analyse': { leest: true },
  'POST /api/supplier/marketing/finance/herinneringen': { nietIdempotent: true,
    waarom: 'de Invoice Chaser slaat zelf over wat al op de balie staat; een teruggespeeld antwoord zou een telling melden die niet meer klopt' },
  'POST /api/supplier/marketing/support/antwoorden': { nietIdempotent: true,
    waarom: 'de Ticket Answerer slaat zelf over waarvoor al een antwoord wacht; een teruggespeeld antwoord zou een telling melden die niet meer klopt' },
  'POST /api/supplier/marketing/finance/koppelen': { nietIdempotent: true,
    waarom: 'de Payment Matcher slaat zelf over wat al in een voorstel staat; een teruggespeeld antwoord zou een telling melden die niet meer klopt' },
  'POST /api/supplier/marketing/pipeline/opvolgen': { nietIdempotent: true,
    waarom: 'de Follow-up Writer slaat zelf over wat al op de balie staat of kort geleden is goedgekeurd; een teruggespeeld antwoord zou een telling melden die niet meer klopt' },
  'POST /api/supplier/marketing/pipeline/voorbereiding': { leest: true },
  'POST /api/supplier/marketing/finance/factuur': { nietIdempotent: true,
    waarom: 'elke opdracht wordt een eigen factuurvoorstel op de balie; geboekt wordt pas na goedkeuren, en twee keer dezelfde opdracht kan twee bedoelde facturen zijn' },
  'POST /api/supplier/marketing/delivery/kickoff': { nietIdempotent: true,
    waarom: 'de Kickoff Writer slaat zelf over wat al op de balie staat of is goedgekeurd; een teruggespeeld antwoord zou een telling melden die niet meer klopt' },
  'POST /api/supplier/marketing/delivery/updates': { nietIdempotent: true,
    waarom: 'de Weekly Update slaat zelf over wat deze week al is voorgesteld; een teruggespeeld antwoord zou een telling melden die niet meer klopt' },
  'POST /api/supplier/marketing/support/helpdocs': { nietIdempotent: true,
    waarom: 'Help Docs slaat zelf over als er al een pagina wacht; een teruggespeeld antwoord zou een voorstel melden dat intussen beslist kan zijn' },
  'POST /api/supplier/marketing/outreach/openers': { nietIdempotent: true,
    waarom: 'de Opener Writer slaat zelf over waarvoor al een voorstel wacht; een teruggespeeld antwoord zou een telling melden die niet meer klopt' },
  'POST /api/supplier/marketing/research/markt': { leest: true },
  'POST /api/supplier/marketing/research/briefs': { leest: true },
  'POST /api/supplier/marketing/analyse/mailkliks': { leest: true },
  'POST /api/supplier/marketing/analyse/campagnes': { leest: true },
  'POST /api/supplier/marketing/analyse/campagnes/maak': { nietIdempotent: true,
    waarom: 'elke aanvraag maakt een nieuwe campagne met een eigen code' },
  'POST /api/supplier/marketing/planning': { leest: true },
  'POST /api/supplier/marketing/research/trends': { leest: true },
  'POST /api/supplier/marketing/research/publiek': { leest: true },
  'POST /api/supplier/marketing/beeld': { leest: true },
  'POST /api/supplier/marketing/salon/reacties': { nietIdempotent: true,
    waarom: 'de agent slaat zelf over waarvoor al een voorstel wacht; een teruggespeeld antwoord zou een telling melden die niet meer klopt' },
  'POST /api/supplier/marketing/leadmagnet': { nietIdempotent: true,
    waarom: 'elke aanvraag legt een nieuw voorstel op de balie' },
  'POST /api/member/rtmail/klik': { nietIdempotent: true,
    waarom: 'elke klik telt een keer; een teruggespeeld antwoord zou een klik verzwijgen' },
  'POST /api/supplier/marketing/teampost': { leest: true },
  'POST /api/supplier/marketing/teampost/zet': { nietIdempotent: true,
    waarom: 'een team koppelen is een eindstand die de motor zelf zet; een teruggespeeld antwoord zou een koppeling melden die intussen veranderd kan zijn' },
  'POST /api/member/zaakpost/zet': { nietIdempotent: true,
    waarom: 'aan- of afmelden is een eindstand die de motor zelf zet; een teruggespeeld antwoord zou een stand melden die het lid intussen veranderd kan hebben' },
};

module.exports = { SLEUTELS };
