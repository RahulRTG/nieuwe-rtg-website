/* Kalendercontrole voor datums uit berichttekst. De lezer behoudt de
   taalpatronen, twijfelgevallen en de bevestiging door de ontvanger. */
'use strict';
const twee = n => String(n).padStart(2, '0');
const isoVan = (j, m, d) => j + '-' + twee(m) + '-' + twee(d);

/* Bestaat deze dag echt? 31 februari komt door elke vormcontrole heen en valt
   pas om als iemand hem gebruikt (lat, regel 8). Heen en terug rekenen is de
   enige controle die dat vangt. */
function echteDag(j, m, d) {
  if (!(j >= 1970 && j <= 2999) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return null;
  const iso = isoVan(j, m, d);
  const dt = new Date(iso + 'T12:00:00Z');
  return (!Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === iso) ? iso : null;
}

const dagenTussen = (van, tot) =>
  Math.round((new Date(tot + 'T12:00:00Z') - new Date(van + 'T12:00:00Z')) / 86400000);

/* Een dag-en-maand zonder jaartal: de eerstvolgende keer dat hij valt, gerekend
   vanaf vandaag. Vandaag zelf telt mee -- "de levering komt op 8 augustus" op 8
   augustus gaat over vandaag en niet over volgend jaar. */
function eerstvolgende(vandaag, m, d) {
  const jaarNu = Number(vandaag.slice(0, 4));
  for (const j of [jaarNu, jaarNu + 1]) {
    const iso = echteDag(j, m, d);
    if (iso && iso >= vandaag) return iso;
  }
  // 29 februari bestaat niet elk jaar; dan de eerstvolgende die wel bestaat
  for (let j = jaarNu; j <= jaarNu + 8; j++) {
    const iso = echteDag(j, m, d);
    if (iso && iso >= vandaag) return iso;
  }
  return null;
}


module.exports = { twee, echteDag, dagenTussen, eerstvolgende };
