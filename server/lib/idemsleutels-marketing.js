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
};

module.exports = { SLEUTELS };
