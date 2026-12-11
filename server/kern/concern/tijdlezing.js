/* De tijdgebonden lezing van concernfeiten. Toont de oorspronkelijke bron en
   geschiedenis; kan geen feit toevoegen, beëindigen of verwijderen. */
'use strict';
const { bronBeeld } = require('./bron');
module.exports = ({ bak, dag, SOORTEN, isDatum }) => {
  /* Geldt dit feit op deze dag? Inclusief aan beide kanten, precies zoals
     bedrijf/rollen.js het venster leest. */
  const geldtOp = (f, d) => !(f.van && String(f.van) > d) && !(f.tot && String(f.tot) < d);

  /* ---- lezen ---- */

  const beeld = (f) => ({
    id: f.id, soort: f.soort, label: SOORTEN[f.soort] ? SOORTEN[f.soort].label : f.soort,
    sleutel: f.sleutel || null, waarde: f.waarde,
    van: f.van, tot: f.tot, loopt: f.tot === null,
    bron: bronBeeld(f.bron), extra: f.extra || null,
    duiding: f.duiding ? { was: f.duiding.was, bron: bronBeeld(f.duiding.bron), at: f.duiding.at } : null
  });

  /* ALLES WAT OP DEZE DAG GOLD. Dit is de tijdmachine zelf: geef een datum en
     je krijgt de entiteit zoals zij er toen bij stond, niet zoals zij er nu bij
     staat. Zonder datum: vandaag. */
  function opDatum(entiteit, datum) {
    const d = isDatum(datum) ? datum : dag();
    const uit = {};
    for (const f of bak()) {
      if (f.entiteit !== entiteit || f.vervallen || !geldtOp(f, d)) continue;
      if (SOORTEN[f.soort] && SOORTEN[f.soort].meervoud) (uit[f.soort] = uit[f.soort] || []).push(beeld(f));
      else uit[f.soort] = beeld(f);
    }
    return { op: d, feiten: uit };
  }

  /* Een enkel gegeven op een dag -- de vorm die de graaf en de bevoegdheidsvraag
     gebruiken. Bij een meervoudig gegeven een lijst, anders een feit of null. */
  function opDatumVan(entiteit, soort, datum) {
    const r = opDatum(entiteit, datum).feiten[soort];
    if (r !== undefined) return r;
    return SOORTEN[soort] && SOORTEN[soort].meervoud ? [] : null;
  }

  /* De hele lijn van een gegeven, oud naar nieuw. Dit is wat een auditor leest:
     niet de stand, maar het verloop. */
  function geschiedenis(entiteit, soort, sleutel) {
    return bak()
      .filter(f => f.entiteit === entiteit && !f.vervallen
        && (soort ? f.soort === soort : true)
        && (sleutel ? f.sleutel === sleutel : true))
      .sort((a, b) => String(a.van).localeCompare(String(b.van)) || String(a.gezet).localeCompare(String(b.gezet)))
      .map(beeld);
  }

  /* Wat er binnenkort afloopt. Een vergunning die over 18 dagen verloopt is
     geen fout maar een seintje, en het verschil hoort in het antwoord te staan
     (zie ./readiness.js, dat hier zijn "aandacht"-punten uit haalt). */
  function verlooptBinnen(entiteit, dagen) {
    const d = dag();
    const grens = new Date(d + 'T00:00:00Z');
    grens.setUTCDate(grens.getUTCDate() + (Number.isFinite(dagen) ? dagen : 60));
    const tot = grens.toISOString().slice(0, 10);
    return bak()
      .filter(f => (!entiteit || f.entiteit === entiteit) && !f.vervallen
        && f.tot && String(f.tot) >= d && String(f.tot) <= tot)
      .sort((a, b) => String(a.tot).localeCompare(String(b.tot)))
      .map(f => Object.assign(beeld(f), { entiteit: f.entiteit }));
  }

  return { beeld, opDatum, opDatumVan, geschiedenis, verlooptBinnen };
};
