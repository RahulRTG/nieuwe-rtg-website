/* DE LUSSEN VAN DE RTFOUNDATION (december 2026). Geen ervan bewaart een antwoord:
   de stand op de rij zelf weigert de tweede keer. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/rtf/eigen-ingang/bekijk': { leest: true },
  'POST /api/foundation/school/kosten/betaler': stand('dezelfde betaler geeft dezelfde stand terug en meldt niets meer'),
  'POST /api/rtf/eigen-ingang/hulp': stand('een open vraag blijft dezelfde vraag, ook met verbeterde gegevens; het antwoord is altijd hetzelfde'),
  'POST /api/rtf/eigen-ingang/bezwaar': stand('een tweede bezwaar vervangt de tekst van het eerste'),
  'POST /api/office/balie/ingang': { leest: true },
  'POST /api/office/balie/ingang/beslis': stand('na een besluit geeft een tweede 409'),
  'POST /api/rtf/eigen-ingang/kies': stand('de link en elke oude sessie sluiten bij de eerste keuze; daarna 404'),
  // vrijwilliger worden (kern/rtfos/vrijwilligeraanmelding.js)
  'POST /api/rtfos/vrijwilliger-mijn': { leest: true },
  'POST /api/rtfos/vrijwilliger-ouder': { leest: true },
  'POST /api/rtfos/vrijwilliger-ouder/beslis': stand('gegeven toestemming geeft dezelfde stand terug; na weigeren of intrekken bestaat de vraag niet meer: 404'),
  'POST /api/rtfos/vrijwilliger-mijn/aanmelden': stand('een lopend dossier in die stad geeft hetzelfde dossier terug'),
  'POST /api/rtfos/vrijwilliger-mijn/zet': stand('zet de meegestuurde velden; twee keer geeft dezelfde stand'),
  'POST /api/rtfos/vrijwilliger-mijn/uren': stand('dezelfde dag, uren en project die nog wachten tellen als een melding'),
  'POST /api/rtfos/vrijwilliger-mijn/stop': stand('een gestopt dossier blijft gestopt en meldt niets meer'),
  'POST /api/rtfos/portaal/vrijwilliger/stop': stand('een gestopt dossier blijft gestopt en meldt niets meer'),
  'POST /api/rtfos/vrijwilliger/besluit': stand('na een besluit geeft een tweede 409'),
  'POST /api/rtfos/vrijwilliger/uren-weiger': stand('een afgehandelde melding bestaat niet meer: 404'),
  // de meerjarige gift (kern/rtfos/gift-periodiek-kantoor.js)
  'POST /api/rtfos/gift/plan/vastleggen': stand('hetzelfde kenmerk en dezelfde datum geven dezelfde stand terug en melden niets meer'),
  'POST /api/rtfos/gift/plan/afwijzen': stand('een geweigerd voorstel geeft dezelfde stand terug en meldt niets meer'),
  // de winkel (kern/rtfos/winkel-orders.js): Pay betaalt terug op een vaste sleutel per bestelling
  'POST /api/rtfos/winkel/annuleer': stand('een geannuleerde bestelling geeft dezelfde stand terug; de terugbetaling heeft een sleutel per bestelling'),
  'POST /api/rtfos/winkel/stand': stand('dezelfde stand geeft dezelfde uitkomst; annuleren betaalt een keer terug'),
  // opvang (kern/rtfos/opvang-lus.js)
  'POST /api/rtfos/opvang/intrek': stand('een ingetrokken aanvraag geeft dezelfde stand terug en meldt niets meer'),
  'POST /api/rtfos/opvang/afronden': stand('een afgeronde opvang geeft dezelfde stand terug'),
  'POST /api/rtfos/portaal/partner/opvang/terug': stand('een teruggenomen plek geeft dezelfde stand terug en meldt niets meer')
};
module.exports = { SLEUTELS };
