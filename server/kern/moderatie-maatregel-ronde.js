/* De uurronde van ./moderatie-maatregel.js (opzet/verloopronde.js). Zij besluit niets: zij laat
   voorbijgaan wat een einddatum had, en voert uit wat twee medewerkers al besloten. */
'use strict';
const { loopt, dag } = require('./sociaal/rust');
const { BEZWAAR_DAGEN } = require('./moderatie-bezwaar');
const DAG = 86400000, VOORSTEL_DAGEN = 30;

module.exports = ({ S, rijen, save, zeg, audit, opzeggen, bezwaarLoopt, nu, iso }) => {
  /* Bezwaar houdt het opzeggen tegen. Lukt opzeggen niet, dan staat dat in het journaal en
     probeert het volgende uur het opnieuw; het lid hoort pas iets als het gebeurd is. */
  const teDoen = t => rijen().filter(m => m.soort === 'beeindigen' && m.besluit === 'maatregel' && !m.uitgevoerd && !bezwaarLoopt(m) && Date.parse(m.uitvoerAt) <= t);

  return async function ronde() {
    const t = nu(); let gedaan = 0;
    for (const m of rijen()) {
      if (m.besluit === 'voorstel' && t - Date.parse(m.at) > VOORSTEL_DAGEN * DAG) {
        m.besluit = 'vervallen'; gedaan++;
        audit('ronde', 'Voorstel tot beëindigen vervallen, geen tweede medewerker (' + m.id + ')');
      }
      if (m.soort === 'schorsing' && m.besluit === 'maatregel' && !m.voorbijAt && !loopt(m, t)) {
        m.voorbijAt = iso(t); gedaan++;
        zeg(m, 'Het sociale deel is weer open', 'U kunt weer plaatsen, reageren en gesprekken beginnen.');
      }
    }
    for (const { id, key, tweede, reden } of teDoen(t)) {
      const r = await opzeggen(key, { door: tweede, reden });
      const m = rijen().find(x => x.id === id); // opnieuw gelezen: opzeggen heeft een eigen vastlegging
      if (!m) continue;
      if (!r || r.error) { audit('ronde', 'Opzeggen lukt niet (' + id + '): ' + ((r || {}).error || 'geen antwoord')); continue; }
      m.uitgevoerd = { at: iso(t), eindigtOp: r.eindigtOp || null }; gedaan++;
      zeg(m, 'Uw lidmaatschap is opgezegd', (r.eindigtOp ? 'U blijft lid tot ' + dag(r.eindigtOp) + ' en houdt daarna de gratis app.' : 'U houdt de gratis app.') + ' Uw facturen blijven beschikbaar.');
    }
    const klaarAt = m => Math.max(...[m.at, m.tot, m.uitvoerAt, (m.uitgevoerd || {}).at].filter(Boolean).map(x => Date.parse(x)));
    const blijft = rijen().filter(m => bezwaarLoopt(m) || t - klaarAt(m) <= BEZWAAR_DAGEN * DAG);
    if (blijft.length !== rijen().length) { gedaan += rijen().length - blijft.length; S.zet('gedragsmaatregelen', blijft); }
    if (gedaan) save();
    return { gedaan };
  };
};
module.exports.VOORSTEL_DAGEN = VOORSTEL_DAGEN;
