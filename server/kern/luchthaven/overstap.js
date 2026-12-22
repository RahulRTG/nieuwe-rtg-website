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
const MIN = 60000, MAX_WACHT = 24 * 60, TIJD = { beschermd: 60, zelfstandig: 120, wissel: 180 };
const kaal = p => String(p || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s-]+/g, ' ').trim().toLowerCase();
const gelijk = (a, b) => kaal(a) === kaal(b);
/* Twee verkopers schrijven dezelfde luchthaven anders. Liggen hun punten binnen
   anderhalve kilometer, dan is het dezelfde plek, hoe zij hem ook noemen. */
const DICHTBIJ = 1.5;
function zelfdePlek(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return false;
  const rad = Math.PI / 180, dy = (a.lat - b.lat) * 111.2, dx = (a.lng - b.lng) * 111.2 * Math.cos(a.lat * rad);
  return Math.hypot(dx, dy) <= DICHTBIJ;
}

/* Een nacht: wachten over drie uur 's nachts heen, en minstens zes uur.
   Kennen we de klok ter plaatse niet, dan rekenen we met de Nederlandse tijd die
   het lid ook te zien krijgt. */
function nacht(van, tot, zone) {
  if (tot - van < 6 * 60 * MIN) return false;
  const d = tz.datumIn(new Date(van), zone);
  return [d, tz.plusDagen(d, 1)].some(x => { const m = tz.moment(x, 3 * 60, zone).getTime(); return m > van && m < tot; });
}
function overstap(a, b) {
  if (a.aan == null) return null;
  const minuten = Math.round((b.op - a.aan) / MIN);
  const beschermd = !!((a.airline && b.airline && gelijk(a.airline, b.airline)) || (a.samen && b.samen && gelijk(a.samen, b.samen)));
  const wissel = a.halteNaar && b.halteVan && !gelijk(a.halteNaar, b.halteVan) && !zelfdePlek(a.puntNaar, b.puntVan) ? { van: a.halteNaar, naar: b.halteVan } : null;
  const minimaal = Math.max(beschermd ? TIJD.beschermd : TIJD.zelfstandig, wissel ? TIJD.wissel : 0, a.minOverstap || 0, b.minOverstap || 0);
  return { plaats: a.naar, minuten, minimaal, beschermd, wissel, nacht: nacht(a.aan, b.op, a.zoneNaar || b.zoneVan),
    bagage: beschermd && !wissel ? 'door' : 'ophalen', krap: minuten < minimaal, teKort: minuten < minimaal / 2 };
}
module.exports = { overstap, kaal, MAX_WACHT, TIJD };
