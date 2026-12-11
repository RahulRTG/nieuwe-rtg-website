'use strict';
// Een expliciete beslisbron blijft vast vanaf de controle tot de commit.
// Gewone lezingen blijven ongemoeid; alleen gezagsbesluiten melden hun bron.
const bronnen = new WeakMap();
function bewaar(ctx, vak) {
  if (!bronnen.has(ctx)) bronnen.set(ctx, new Map());
  const lijst = bronnen.get(ctx);
  if (!lijst.has(vak.sleutel)) lijst.set(vak.sleutel, {
    sleutel: vak.sleutel, basisBestaat: vak.basisBestaat, basisJson: vak.basisJson
  });
}
function lijst(ctx) { return [...(bronnen.get(ctx) || new Map()).values()]; }
module.exports = { bewaar, lijst };
