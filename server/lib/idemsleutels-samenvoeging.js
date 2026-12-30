/* ROUTES UIT SAMENVOEGINGEN, elk met zijn idem-verklaring: vier van #542 en acht van #836.

   Geen van de takken verklaarde ze zelf; elke tak tilde alleen zijn eigen
   idemschuld op, en in de samenvoeging kwamen die op een stand uit. Hier staat
   per route wat een herhaling doet. */
'use strict';

const SLEUTELS = {
  /* Het eigen ledger om mee te nemen (#581): een projectie, de sleutel komt uit de sessie. */
  'POST /api/carriere/ledger/afschrift': { leest: true },
  /* Opnieuw beginnen (#580): een overzicht over export, wissen en herstel dat zelf niets bewaart. */
  'POST /api/privacy/opnieuw': { leest: true },
  /* #836: vijf overzichten zonder schrijfvorm in handler of kern. */
  'POST /api/office/voogdij/open': { leest: true },
  'POST /api/office/moderatie': { leest: true },
  'POST /api/office/commissie': { leest: true },
  'POST /api/supplier/verkoopafspraak': { leest: true },
  'POST /api/member/bureau/lus/zaken': { leest: true },
  /* #836: drie standen die heen en terug kunnen; een bewaard antwoord zou de laatste wijziging tegenhouden. */
  'POST /api/staff/leave/beter': { nietIdempotent: true,
    waarom: 'wie later opnieuw ziek wordt, meldt zich met dezelfde oproep opnieuw beter; zonder open melding volgt een 404' },
  'POST /api/supplier/care/termijn': { nietIdempotent: true,
    waarom: 'een termijn heen, terug en weer heen zetten moet elke keer doorgaan; dezelfde waarde geeft dezelfde stand' },
  'POST /api/office/commissie/btw': { nietIdempotent: true,
    waarom: 'een btw-behandeling heen, terug en weer heen zetten moet elke keer doorgaan; staat zij al zo, dan verandert er niets' },
  /* De risicogoedkeuring van een incassoronde (#564, eigenaarsbesluit 2C). */
  'POST /api/office/bank/incasso/risico/opties': { nietIdempotent: true,
    waarom: 'de ceremonie voor de risicogoedkeuring, gebonden aan dat voornemen; een herhaalde challenge is een herbruikbare challenge' },
  'POST /api/office/bank/incasso/risico': { nietIdempotent: true,
    waarom: 'een tweede goedkeuring op hetzelfde voornemen weigert met 409: een toestandscontrole in de route, en een bewaard antwoord zou de verse passkey van die goedkeuring omzeilen' }
};

module.exports = { SLEUTELS };
