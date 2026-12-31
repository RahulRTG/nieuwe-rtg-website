/* RTG ETEN EN DE BEZORGING: annuleren, weigeren, klacht en niemand thuis.
   Geen ervan bewaart een antwoord: de stand op de bestelling zelf bepaalt wat een
   tweede tik doet (bewijs: test/eten-lus, eten-klacht en bezorg-mislukt). */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });
const NIET_THUIS = 'staat de levering al op niet thuis, dan verandert er niets en gaat er geen tweede melding uit';
const BESLUIT = 'over een mislukte levering wordt een keer besloten; daarna verandert er niets';

const SLEUTELS = {
  'POST /api/gast/eten/annuleer': stand('een geannuleerde bestelling blijft geannuleerd; de teruggave draagt een eigen sleutel per betaling'),
  'POST /api/supplier/eten/weiger': stand('een geannuleerde bestelling blijft geannuleerd; de teruggave draagt een eigen sleutel per betaling'),
  'POST /api/supplier/eten/klacht': stand('een beantwoorde klacht geeft hetzelfde antwoord, zonder tweede melding'),
  'POST /api/supplier/eten/niet-thuis': stand(NIET_THUIS),
  'POST /api/supplier/bezorg/niet-thuis': stand(NIET_THUIS),
  'POST /api/supplier/eten/niet-thuis/besluit': stand(BESLUIT),
  'POST /api/supplier/bezorg/niet-thuis/besluit': stand(BESLUIT),
  'POST /api/supplier/bezorg/teruggeef': stand('een rit zonder bezorger teruggeven verandert niets')
};
module.exports = { SLEUTELS };
