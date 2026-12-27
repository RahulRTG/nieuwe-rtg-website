/* DE HELE REIS (deelmodule): wat moet er met een rit of kaartje gebeuren als de
   vlucht anders wordt, en hoe staat een rit ervoor? Puur rekenwerk; ./heelreis-volg
   voert het uit na akkoord en ./heelreis-beeld laat het zien.

   DE MARGES VAN HET PLAN BLIJVEN GELDEN. Vervoer dat na een vertraging het
   volgende vertrek niet meer haalt, of waarvan de nieuwe tijd al voorbij is,
   schuift niet mee: dan staat er eerlijk dat het lid iets anders moet regelen.

   DEZELFDE PLEK HEET NIET OVERAL HETZELFDE. `was` is de vlucht waar het vervoer op
   gepland is; daar staan de punten bij, en de bewaarde reis zelf houdt er geen. */
'use strict';

const { TIJD, merk } = require('./heelreis-plan');
const { zelfdePlek } = require('../../lib/geo');
const MIN = 60000;

/* Per stand uit ./keten wat het lid leest en of de rit vast ligt. Een stand die
   hier niet bij staat, is geen bevestiging. */
const RIT = {};
for (const [stand, signaal, standen] of [
  ['wacht op een chauffeur', 'wacht', ['aangevraagd', 'geprijsd', 'aangeboden']],
  ['chauffeur bevestigd', 'vast', ['geaccepteerd', 'onderweg', 'aangekomen', 'ingestapt', 'rijdt']],
  ['er wordt een andere wagen gezocht', 'wacht', ['vervangend-voertuig']],
  ['gereden', 'vast', ['voltooid', 'afgerekend']],
  ['geannuleerd', 'let-op', ['geannuleerd']],
  ['de chauffeur trof niemand aan', 'let-op', ['no-show']],
  ['er is iets voorgevallen', 'let-op', ['incident']],
  ['de betaling lukte niet', 'let-op', ['betaalprobleem']]
]) for (const s of standen) RIT[s] = { stand, signaal };
const VERZETBAAR = ['aangevraagd', 'geprijsd', 'aangeboden', 'geaccepteerd', 'vervangend-voertuig'];
const ONDERWEG = ['onderweg', 'aangekomen'], VOORBIJ = ['geannuleerd', 'voltooid', 'afgerekend', 'no-show'];

/* Welke overstap van vlucht `v` is dit? Op naam en niet op volgorde: een andere
   route heeft andere overstappen. Heet hij anders, dan beslissen de punten. */
function wissel(d, v, was) {
  const zoek = (x, f) => ((x && x.wissels) || []).find(f) || null, opNaam = w => merk(w) === d.wissel;
  const al = zoek(v, opNaam), oud = al ? null : zoek(was, opNaam);
  return al || (oud && zoek(v, w => zelfdePlek(w.van, oud.van) && zelfdePlek(w.naar, oud.naar)));
}
const schuif = (d, oud, nu) => new Date(Date.parse(d.vertrekAt) + Date.parse(nu) - Date.parse(oud)).toISOString();
/* Hoe lang na de landing is het HELE vervoer van deze overstap klaar? De taxi kan
   op tijd zijn terwijl de bus erna het vertrek mist. */
const klaarNa = (r, d) => Math.max(...r.onderdelen.filter(x => x.kant === d.kant && x.stand !== 'los')
  .map(x => Date.parse(x.vertrekAt) - Date.parse(x.anker) + (x.minuten || 0) * MIN));

/* Wat moet er met dit onderdeel bij vlucht `v`? `doe` is blijft, schuif, weg of
   zelf. `uitleg` is de reden; wat RTG of het lid dan doet, zegt ./heelreis-volg.
   `zet` is wat er bij het onderdeel hoort te staan als het mee is gegaan. */
function besluit(r, d, v, was, nu) {
  if (!v) return { doe: 'weg', uitleg: '' };
  const zet = { bijVlucht: v.id, bijVertrek: v.vertrekAt, bijAankomst: v.aankomstAt || null };
  const naar = (at, meer) => (at === d.vertrekAt ? { doe: 'blijft', at, zet: Object.assign(zet, meer) }
    : Date.parse(at) <= nu ? { doe: 'zelf', uitleg: (d.kant === 'voor' ? 'Met dit vervoer haalt u de vlucht niet meer op tijd.' : 'De nieuwe tijd van dit vervoer is al voorbij.') + ' Regel ander vervoer.' }
      : { doe: 'schuif', at, uitleg: '', zet: Object.assign(zet, meer, { vertrekAt: at }) });
  if (d.kant.startsWith('over')) {
    const w = wissel(d, v, was);
    if (!w) return { doe: 'weg', uitleg: 'Deze overstap zit niet meer in uw reis.' };
    if (Date.parse(w.landt) + klaarNa(r, d) + TIJD.wissel * MIN > Date.parse(w.vertrekt))
      return { doe: 'zelf', uitleg: 'Met dit vervoer haalt u uw volgende vertrek niet. Kies een andere verbinding of regel ander vervoer.' };
    return naar(schuif(d, d.anker, w.landt), { anker: w.landt, wissel: merk(w) });
  }
  if (d.kant === 'voor') return naar(schuif(d, d.bijVertrek || r.vertrekAt, v.vertrekAt));
  if (!v.aankomstAt || !v.aankomst) return { doe: 'zelf', uitleg: 'Van de nieuwe vlucht kennen we de aankomsttijd niet. Plan dit vervoer zelf opnieuw.' };
  if (d.landing && v.aankomst.label !== d.landing && !zelfdePlek(v.aankomst, was && was.aankomst))
    return { doe: 'zelf', uitleg: 'U landt nu op ' + v.aankomst.label + ' en niet op ' + d.landing + '. Plan dit vervoer zelf opnieuw.' };
  return naar(schuif(d, d.bijAankomst || r.aankomstAt, v.aankomstAt), { landing: v.aankomst.label });
}

module.exports = { besluit, wissel, RIT, VERZETBAAR, ONDERWEG, VOORBIJ };
