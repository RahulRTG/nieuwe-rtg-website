/* WERK, LOON EN LIDMAATSCHAP: de schrijfroutes die een halve lus rond maken.
   Geen ervan bewaart een antwoord: de stand op de rij zelf weigert de tweede keer. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/staff/klok/voorstel': stand('na een afwijzing mag dezelfde eindtijd opnieuw; dezelfde eindtijd die al wacht verandert niets en meldt niets'),
  'POST /api/staff/klok/beoordeel': stand('een dienst die al is nagekeken geeft 409: een toestandscontrole in de route'),
  'POST /api/supplier/payroll/terug': stand('een loonrun die al vervallen of definitief is geeft 409'),
  'POST /api/supplier/payroll/vervanger': stand('RTG vragen antwoordt de tweede keer herhaald; een nieuwe code maakt met opzet de vorige ongeldig, want de kale code is maar een keer te lezen'),
  'POST /api/member/loonrun/open': { leest: true },
  'POST /api/member/loonrun/teken': stand('na tekenen of terugsturen opent de code niets meer: 404'),
  'POST /api/office/payroll/run/namens': stand('een run die al getekend is, is 409; handtekening en factuur leggen samen vast'),
  'POST /api/office/payroll/run/vervallen': stand('een loonrun die al vervallen of definitief is geeft 409'),
  'POST /api/supplier/contract/weiger': stand('een contract dat al is afgesloten geeft 409'),
  'POST /api/supplier/contract/intrek': stand('een contract dat al is afgesloten geeft 409'),
  'POST /api/concern/toegang/intrek': stand('wie geen toegang meer heeft staat niet meer in de lijst en geeft 409'),
  'POST /api/member/apply/intrek': stand('een sollicitatie die al dicht is geeft 409'),
  'POST /api/rtf/solliciteer/intrek': stand('een sollicitatie die al dicht is geeft 409'),
  'POST /api/aanmelding/bewijs/weiger': stand('over een stuk wordt een keer beslist; daarna 409'),
  'POST /api/aanmelding/bewijs/open': { leest: true },
  'POST /api/mijn/aanmelding': { leest: true }
};
module.exports = { SLEUTELS };
