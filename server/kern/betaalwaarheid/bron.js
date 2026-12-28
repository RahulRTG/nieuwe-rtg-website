/* EEN STUK, EEN BETALING TEGELIJK.

   Een rekening of een aanvraag onthoudt zelf welke betaling er voor haar loopt. Op PostgreSQL ziet een
   tweede verzoek die aantekening pas als het eerste klaar is, en het eerste wacht op de bank: twee
   tabbladen lieten zo allebei afschrijven. De betaling zelf ligt wel al vast voordat de bank wordt gebeld
   (./start.js). Daar staat dus de grens: wie als tweede komt vindt de eerste, onder het slot van diezelfde
   vastlegging, en belt niet.

   Alleen voor een soort die dat vraagt (`enkel` bij begin). Twee keer opladen, of twee aankopen bij
   dezelfde zaak, is geen fout. `gekend` zijn de betalingen die het stuk zelf al verwerkt heeft. */
'use strict';
const VRIJ = new Set(['GEWEIGERD', 'GEANNULEERD', 'TERUGBETAALD']);
const CODE = 'BETAALBRON_BEZET';

/* Aangemaakt maar nooit aangeboden is geen lopende betaling: er is dan niets gestart. */
const loopt = r => !VRIJ.has(r.status) && (r.status !== 'AANGEMAAKT' ||
  (r.gebeurtenissen || []).some(g => g.soort === 'PROVIDER_START'));

/* De betaling die voor een stuk loopt, of undefined. Het stuk zelf kan haar kwijt zijn: viel de server om tijdens
   de start, dan ligt de betaling vast en de aantekening niet. */
const lopend = (kaart, soort, bronRef, gekend, behalve) => Object.values(kaart).find(r => r && r.id !== behalve &&
  r.soort === soort && r.bronRef === bronRef && !gekend.includes(r.id) && loopt(r));

function eisVrij(kaart, id, gekend) {
  const eigen = kaart[id];
  const andere = eigen && lopend(kaart, eigen.soort, eigen.bronRef, gekend, id);
  if (andere) throw Object.assign(new Error('Voor dit stuk loopt al een betaling.'),
    { code: CODE, betalingId: andere.id, nietVerstuurd: true });
}

module.exports = { eisVrij, lopend, BEZET: CODE };
