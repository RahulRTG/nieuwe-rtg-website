/* Levensband, deel "vergeten": EEN BAND WAAR EEN VAN BEIDEN WEGGAAT (AVG art. 17), gevraagd
   door ../vergeten/eigenladen.js.

   HET GAAT ALSOF HIJ DE BAND ZELF VERBRAK (./banden.js), ook bij een verzoek dat nog openstond:
   alles wat via de band te zien was vervalt meteen, en de ander ziet dertig dagen dat er een
   band eindigde, welke soort en wanneer. Niet met wie: dat staat er bij een verbroken band
   nooit, en de rij noemt hem ook niet meer. Gingen beide kanten weg, dan gaat de rij weg.

   Op de plek van zijn sleutel staat null: een lege kant is van niemand (`isKant`). */
'use strict';

module.exports = ({ kijk, nuIso, isKant }) => function vergeet(wie) {
  if (!wie) return;
  const { banden, delingen } = kijk();
  const zijn = new Set(banden.filter((b) => b && isKant(b, wie)).map((b) => b.id));
  for (let n = delingen.length - 1; n >= 0; n--) {
    if (delingen[n] && (delingen[n].van === wie || zijn.has(delingen[n].bandId))) delingen.splice(n, 1);
  }
  for (let n = banden.length - 1; n >= 0; n--) {
    const b = banden[n];
    if (!b || !zijn.has(b.id)) continue;
    if (b.staat !== 'verbroken') Object.assign(b, { staat: 'verbroken', verbrokenAt: nuIso() });
    for (const veld of ['lid', 'profiel', 'gevraagdDoor', 'verbrokenDoor']) if (b[veld] === wie) b[veld] = null;
    if (!b.lid && !b.profiel) banden.splice(n, 1);
  }
};
