/* De Ghost Driver zonder voorspelmodel: wat we weten, en meer niet.

   De kansen, vertragingen en omleidingen van ./ghost.js komen uit een
   rekenmodel met een bedacht weerbeeld. Dat mag in Magnaat Test. Een echte
   vervoerder krijgt hier alleen feiten uit het huis zelf: welk evenement met
   verkochte kaarten wanneer uitloopt, en welke ritten zij al gepland heeft. */
'use strict';
const klokuur = uur => String(uur).padStart(2, '0') + ':00';

function ghostFeiten({ s, uren, punten, ritten, horizon }) {
  const momenten = [];
  for (const uur of uren) for (const punt of punten) {
    const ev = punt.uitloop.get(uur);
    if (ev) momenten.push({ tijd: klokuur(uur), knooppunt: punt.naam, bronnen: ev.bronnen });
  }
  const nu = Date.now(), eind = nu + horizon * 3600000;
  const gepland = ritten.filter(r => {
    const t = r.supplierCode === s.code && r.plannedFor ? new Date(r.plannedFor).getTime() : NaN;
    return t >= nu && t < eind && !['geweigerd', 'geannuleerd', 'afgerond'].includes(r.status);
  }).length;
  return {
    feiten: true, stad: s.city || 'alle steden', horizonUren: horizon, momenten, gepland,
    knooppunten: punten.map(p => p.naam), uurbeeld: [], waarschuwingen: [],
    toelichting: 'Dit komt uit verkochte kaarten en geplande ritten binnen RTG. Er is geen verkeers- of weerdienst aangesloten, dus files en weer staan hier niet.'
  };
}
module.exports = { ghostFeiten };
