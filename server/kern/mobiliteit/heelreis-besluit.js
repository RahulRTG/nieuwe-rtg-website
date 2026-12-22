/* DE HELE REIS (deelmodule): wat moet er met een rit of kaartje gebeuren als de
   vlucht anders wordt? Puur rekenwerk; ./heelreis-volg voert het uit na akkoord.

   DE MARGES VAN HET PLAN BLIJVEN GELDEN. Een rit die na een vertraging zou
   meeschuiven maar het volgende vertrek niet meer haalt, schuift niet mee: dan
   staat er eerlijk dat het lid iets anders moet regelen. */
'use strict';

const { TIJD, merk } = require('./heelreis-plan');
const anker = (kant, v) => (kant === 'voor' ? v.vertrekAt : v.aankomstAt) || null;

/* Welke overstap van vlucht `v` is dit? Op naam en niet op volgorde: een andere
   route heeft andere overstappen, en dan is nummer een een andere stad. */
const wissel = (d, v) => (v.wissels || []).find((w, i) => (d.wissel ? merk(w) === d.wissel : i === Number(d.kant.split('-')[1]))) || null;
const schuif = (d, oud, nu) => new Date(Date.parse(d.vertrekAt) + Date.parse(nu) - Date.parse(oud)).toISOString();
/* Wat moet er met dit onderdeel bij vlucht `v`? `doe` is blijft, schuif, weg of
   zelf; bij `zelf` staat de reden erbij. */
function besluit(r, d, v) {
  if (!v) return { doe: 'weg', uitleg: 'RTG annuleert deze rit.' };
  const naar = at => ({ doe: at === d.vertrekAt ? 'blijft' : 'schuif', at, uitleg: 'RTG vraagt de rit opnieuw aan voor de nieuwe tijd.' });
  if (d.kant.startsWith('over')) {
    const w = wissel(d, v);
    if (!w) return { doe: 'weg', uitleg: 'Deze overstap zit niet meer in uw reis. RTG annuleert deze rit.' };
    const b = naar(schuif(d, d.anker || w.landt, w.landt));
    return Date.parse(b.at) + ((d.minuten || 0) + TIJD.wissel) * 60000 > Date.parse(w.vertrekt)
      ? { doe: 'zelf', uitleg: 'Met deze rit haalt u uw volgende vertrek niet. Kies een andere verbinding of regel ander vervoer.' } : b;
  }
  const oud = anker(d.kant, { vertrekAt: d.bijVertrek || r.vertrekAt, aankomstAt: d.bijAankomst || r.aankomstAt }), nu = anker(d.kant, v);
  if (!oud || !nu) return { doe: 'zelf', onbekend: true, uitleg: 'Van de nieuwe vlucht kennen we de aankomsttijd niet. Plan deze rit zelf opnieuw.' };
  if (d.kant === 'na' && d.landing && v.aankomst && v.aankomst.label !== d.landing)
    return { doe: 'zelf', uitleg: 'U landt nu op ' + v.aankomst.label + ' en niet op ' + d.landing + '. Annuleer deze rit en plan een nieuwe.' };
  return naar(schuif(d, oud, nu));
}

module.exports = { besluit, wissel };
