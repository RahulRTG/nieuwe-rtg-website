/* ZAKELIJKE AANKOPEN: de stand van de aankoop of van haar factuur weigert de tweede keer. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/aankoop/werkgevers': { leest: true },
  'POST /api/aankoop/mijn': { leest: true },
  'POST /api/aankoop/toestemming': stand('een vraag die al openstaat of al ja is, antwoordt herhaald en meldt niets'),
  'POST /api/supplier/aankoop/rekening': stand('hetzelfde besluit nog eens antwoordt herhaald en meldt niets'),
  'POST /api/supplier/aankoop/overzicht': { leest: true },
  'POST /api/supplier/aankoop/verkocht': { leest: true },
  'POST /api/supplier/aankoop/beleid': stand('zet de regels op een waarde; dezelfde waarde nog eens verandert niets'),
  'POST /api/supplier/aankoop/besluit': stand('hetzelfde besluit nog eens antwoordt herhaald; een ander besluit is 409'),
  'POST /api/supplier/aankoop/intrekken': stand('een ingetrokken aankoop antwoordt herhaald'),
  'POST /api/supplier/aankoop/bezwaar': stand('zolang er een vraag openstaat antwoordt de tweede herhaald; daarna 409'),
  'POST /api/supplier/aankoop/voldaan': stand('de eerste melding telt; de tweede antwoordt herhaald en meldt niets'),
  'POST /api/supplier/aankoop/credit': stand('het scherm stuurt mee wat er nog te crediteren viel; klopt dat niet meer, dan herhaald of 409'),
  'POST /api/supplier/aankoop/antwoord': stand('over een vraag wordt een keer geantwoord; daarna herhaald of 409'),
  'POST /api/supplier/aankoop/afboeken': stand('staat er niets meer open, dan antwoordt de tweede herhaald')
};
module.exports = { SLEUTELS };
