/* De afgeleide rangorde van een App Store-spel. Deze lezer kan geen score
   vastleggen of verwijderen en levert nooit rechtstreeks een brugantwoord.
   De 18+-poort en de publieke codenaamprojectie blijven in arena.js. */
'use strict';

/* De week waarin een score valt. Een bord "deze week" is er omdat een
   ranglijst-voor-altijd na drie maanden hetzelfde is als geen ranglijst: wie
   later begint, komt er nooit meer op. Hij wordt AFGELEID uit het tijdstip en
   niet apart bijgehouden, zodat hij niet kan achterlopen. */
function weekVan(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '?';
  const dag = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const nr = (dag.getUTCDay() + 6) % 7;                 // maandag = 0
  dag.setUTCDate(dag.getUTCDate() - nr + 3);            // de donderdag van deze week
  const eerste = new Date(Date.UTC(dag.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((dag - eerste) / 86400000 - 3 + ((eerste.getUTCDay() + 6) % 7)) / 7);
  return dag.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
}

const beterDan = (richting) => (a, b) => (richting === 'laag' ? a - b : b - a);

function maakRangorde({ kijk, vorm, nu }) {
  /* De gesorteerde deelnemers van een periode. `altijd` telt de beste ooit,
     `week` alleen wat er deze week is neergezet -- en dat tweede bestaat omdat
     een lijst voor altijd na een half jaar niemand meer laat meedoen. */
  function rangen(sleutel, periode) {
    const p = kijk(sleutel);
    const v = vorm(sleutel);
    const nuWeek = weekVan(nu());
    const uit = [];
    for (const key of Object.keys(p)) {
      const r = p[key];
      const s = periode === 'week' ? (r.week === nuWeek ? r.weekBeste : null) : r.beste;
      if (s == null) continue;
      uit.push({ key, score: s, at: r.at, codenaam: r.codenaam || 'onbekend' });
    }
    uit.sort((a, b) => beterDan(v.richting)(a.score, b.score));
    return uit;
  }

  function positieVan(sleutel, key, periode) {
    const lijst = rangen(sleutel, periode);
    const i = lijst.findIndex(r => r.key === String(key));
    return i === -1 ? null : i + 1;
  }

  return { rangen, positieVan };
}

module.exports = { maakRangorde, weekVan, beterDan };
