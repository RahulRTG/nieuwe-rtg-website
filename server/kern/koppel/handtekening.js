/* Begrensde geometrie voor een handtekening op een gekoppeld scherm.
   Valideert alleen paden; bevoegdheid en aftekenen blijven bij koppel. */
'use strict';
/* Een handtekening is een lijst paden; elk pad is een lijst punten
   [x, y] tussen 0 en 1 (verhoudingen, dus schermgrootte doet er niet
   toe). Begrensd, zodat niemand er een bestand in kwijt kan. */
function schoonHandtekening(ruw) {
  if (!Array.isArray(ruw)) return null;
  const paden = [];
  for (const pad of ruw.slice(0, 12)) {
    if (!Array.isArray(pad)) continue;
    const punten = [];
    for (const p of pad.slice(0, 120)) {
      if (!Array.isArray(p) || p.length < 2) continue;
      const x = Math.round(Math.min(1, Math.max(0, Number(p[0]))) * 1000) / 1000;
      const y = Math.round(Math.min(1, Math.max(0, Number(p[1]))) * 1000) / 1000;
      if (Number.isFinite(x) && Number.isFinite(y)) punten.push([x, y]);
    }
    if (punten.length > 1) paden.push(punten);
  }
  return paden.length ? paden : null;
}

module.exports = { schoonHandtekening };
