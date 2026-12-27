/* EEN OVERSTAP, bekeken: is hij haalbaar, wie staat ervoor in, waar blijft de
   koffer, en moet de reiziger ergens anders heen of er slapen?

   BESCHERMD OF ZELFSTANDIG is het verschil dat telt als het misgaat. Beschermd
   zijn twee vluchten van dezelfde airline, of van airlines die de verkoper onder
   dezelfde afspraak zette. Dan zorgt de airline voor de rest van de reis. Al het
   andere is zelfstandig, ook als we het niet weten: een reiziger mag nooit
   denken dat hij beschermd is als niemand dat heeft gezegd.

   DE KORTSTE TIJD die nog kan: een uur beschermd, twee uur zelfstandig (koffer
   halen en opnieuw inchecken), drie uur bij een andere luchthaven of station, en
   nooit minder dan de verkoper opgeeft. Het zijn veilige afspraken van RTG en
   geen officiele tijden per luchthaven; die hebben we niet. Puur rekenwerk. */
'use strict';

const tz = require('../tijdzone');
const { zelfdePlek } = require('../../lib/geo');
const MIN = 60000, MAX_WACHT = 24 * 60, TIJD = { beschermd: 60, zelfstandig: 120, wissel: 180 };
const kaal = p => String(p || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s-]+/g, ' ').trim().toLowerCase();
const gelijk = (a, b) => kaal(a) === kaal(b);
/* De klok ter plaatse omrekenen kost het meest van een zoekvraag, en een zoekvraag
   stelt dezelfde vraag honderden keren. Puur onthouden; de uitkomst hangt nergens
   anders van af. */
const ONTHOUDEN = 20000;
function onthoud(maak, bak = new Map()) {
  return (sleutel, ...rest) => {
    if (!bak.has(sleutel)) { if (bak.size >= ONTHOUDEN) bak.clear(); bak.set(sleutel, maak(...rest)); }
    return bak.get(sleutel);
  };
}

/* Een nacht: wachten over drie uur 's nachts heen, en minstens zes uur.
   Kennen we de klok ter plaatse niet, dan rekenen we met de Nederlandse tijd die
   het lid ook te zien krijgt. */
const drieUur = onthoud((van, zone) => {
  const d = tz.datumIn(new Date(van), zone);
  return [d, tz.plusDagen(d, 1)].map(x => tz.moment(x, 3 * 60, zone).getTime()).find(m => m > van);
});
function nacht(van, tot, zone) {
  if (tot - van < 6 * 60 * MIN) return false;
  return drieUur(van + '|' + (zone || ''), van, zone) < tot;
}
/* In een trein, bus of boot houdt u uw bagage bij u; alleen tussen twee vluchten gaat hij door. */
const grond = s => !!s.wijze && s.wijze !== 'vlucht';
function overstap(a, b) {
  if (a.aan == null) return null;
  const minuten = Math.round((b.op - a.aan) / MIN);
  const beschermd = !!((a.airline && b.airline && gelijk(a.airline, b.airline)) || (a.samen && b.samen && gelijk(a.samen, b.samen)));
  const wissel = a.halteNaar && b.halteVan && !gelijk(a.halteNaar, b.halteVan) && !zelfdePlek(a.puntNaar, b.puntVan, a.wijze !== 'vlucht' && b.wijze !== 'vlucht') ? { van: a.halteNaar, naar: b.halteVan } : null;
  const minimaal = Math.max(beschermd ? TIJD.beschermd : TIJD.zelfstandig, wissel ? TIJD.wissel : 0, a.minOverstap || 0, b.minOverstap || 0);
  return { plaats: a.naar, minuten, minimaal, beschermd, wissel, nacht: nacht(a.aan, b.op, a.zoneNaar || b.zoneVan),
    bagage: grond(a) || grond(b) ? 'zelf' : beschermd && !wissel ? 'door' : 'ophalen', krap: minuten < minimaal, teKort: minuten < minimaal / 2 };
}
module.exports = { overstap, kaal, onthoud, MAX_WACHT, TIJD };
