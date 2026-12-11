/* Het bewijs voor handhaving, los van opslag en moduswijziging. */
'use strict';

/* Beide minima gelden: veel waarnemingen op één dag vervangen geen week. */
const RIJP = { minWaarnemingen: 200, minDagen: 7 };
const DAG = 86400000;

function beoordeelRijpheid(r, tijd) {
  if (r.vrijstelling) return { ok: true, reden: 'vrijgesteld: ' + r.vrijstelling.reden, vrijgesteld: true };
  const dagen = Math.floor((tijd() - r.sinds) / DAG);
  const tekort = [];
  if (r.waarnemingen < RIJP.minWaarnemingen)
    tekort.push(r.waarnemingen + ' van ' + RIJP.minWaarnemingen + ' waarnemingen');
  if (dagen < RIJP.minDagen) tekort.push(dagen + ' van ' + RIJP.minDagen + ' dagen');
  if (tekort.length) return { ok: false, reden: 'nog niet genoeg meegelopen: ' + tekort.join(', '), dagen };
  return { ok: true, reden: r.waarnemingen + ' waarnemingen over ' + dagen + ' dagen', dagen,
    /* Geen blokkade, wel zichtbaar: zonder negatieve waarneming is niet
       aangetoond dat de regel werkelijk iets tegenhoudt. */
    let: r.zouTegenhouden === 0
      ? 'deze regel zou in de hele schaduwperiode niemand hebben tegengehouden; er is geen bewijs dat hij werkt'
      : null };
}

module.exports = { RIJP, DAG, beoordeelRijpheid };
