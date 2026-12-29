/* Care bezit de betekenis van een onbevestigde intrekking. Het Consent Center
   neemt alleen deze minimale projectie op; geen medische tekst of kluisref. */
'use strict';
module.exports = (care, sleutel) => ((care && care.intakes) || []).map(i => ({
  laag: 'care-intake', id: i.id, wie: i.aanbiederNaam,
  partij: sleutel(i.aanbiederCode || i.aanbiederNaam),
  wat: i.stopOnbevestigd ? 'Intrekking nog niet bevestigd; probeer opnieuw.' : 'De medische context die u apart met deze aanbieder deelde',
  tot: i.vervaltOp, richting: 'ziet', intrekbaar: true
}));
