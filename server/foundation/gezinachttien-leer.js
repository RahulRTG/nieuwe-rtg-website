/* RTFoundation (deelmodule): HET LEERDOSSIER BIJ DE EIGEN INGANG (besluit eigenaar, 30 december 2026).

   De jongere kiest: meenemen of wissen. Wat bij HEM hoort en dus weg kan: zijn leerpaspoort met de
   behaalde doelen en het bewijs, zijn oefensessies, examentraining en gesprekken met Rahul Bijles.
   Elke kern wist zijn eigen lade.

   WAT DE SCHOOL BEWAART BLIJFT STAAN: inschrijving, cijfers, rapporten, aanwezigheid en ingeleverd
   werk. Dat is de administratie van de school, zij is er verantwoordelijk voor, en SCHOOL.md par. 11
   regel 10 zegt al dat registratie niet met een knop verdwijnt. Het scherm noemt de school bij naam.
   HIER STAAT GEEN WETTELIJKE TERMIJN: die is niet door een jurist nagekeken.

   Wissen gaat na de overgang en niet erin: het zijn andere collecties. Het vinkje op het profiel
   blijft staan tot het gelukt is, en de uurronde probeert het opnieuw. */
'use strict';
const handle = (g, p) => 'rtf:' + g.code + ':' + p.id; // dezelfde vorm als rtfHandle in ./gezinshulp.js
module.exports = ({ F, save }) => {
  let kern = null;
  const setLeer = fn => { kern = typeof fn === 'function' ? fn : null; };
  const lijst = bak => Object.values(bak || {}).filter(Boolean);

  // de scholen die hem in de administratie of in een klas hebben
  function scholen(g, p) {
    const sleutel = g.code + ':' + p.id, f = F(), mijn = l => l && (l.sleutel === sleutel || (l.gezinCode === g.code && l.profielId === p.id)), uit = new Set();
    for (const s of lijst(f.scholen)) if (lijst(s.leerlingen).some(mijn)) uit.add(s.naam);
    for (const k of lijst(f.klassen)) if ((k.leerlingen || []).some(mijn)) uit.add(k.school || k.naam);
    return [...uit].filter(Boolean);
  }
  const bijlesSleutel = (g, p) => 'gezin:' + g.code + ':' + p.id;
  function aantal(g, p) {
    const k = kern && kern(), h = handle(g, p), eigen = (F().bijles || {})[bijlesSleutel(g, p)];
    if (!k) return 0;
    return k.onderwijs.paspoortTel(h) + k.leerstof.oefeningTel(h) + k.vervolg.examenTel(h) +
      k.bijles.gesprek('lid:' + h).beurten.length + (eigen ? (eigen.beurten || []).length : 0);
  }
  // geeft false als de leerkern er (nog) niet is: dan blijft het vinkje staan
  function wis(g, p) {
    const k = kern && kern(), h = handle(g, p);
    if (!k || !k.onderwijs || !k.leerstof || !k.vervolg || !k.bijles) return false;
    k.onderwijs.wisPaspoort(h); k.leerstof.wisOefening(h); k.vervolg.wisExamens(h); k.bijles.wisGesprek('lid:' + h);
    if (F().bijles) delete F().bijles[bijlesSleutel(g, p)];
    delete p.leerWis; save();
    return true;
  }
  return { setLeer, scholen, aantal, wis };
};
