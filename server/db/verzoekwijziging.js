/* Wat een verzoek werkelijk veranderde, en wat daarvan na een VROEGE commit nog
   te doen is. Los van ./verzoekcontext.js, dat over de levensloop van een verzoek
   gaat en vol was; dit zijn rekenregels op zijn vakken, zonder eigen toestand.

   EEN VROEGE COMMIT ZIET HET EIGEN WERK VAN HET VERZOEK, EN NEEMT HET MEE.
   Een collectietransactie en een economische boeking leggen MIDDEN in een verzoek
   vast. Had het verzoek zelf al iets in dezelfde collectie gezet, dan zag die stap
   dat niet, en daarna werd de werkkopie losgelaten met alles wat erin stond. Bij een
   pakket met twee betalingen, waarvan de tweede eerst het saldo aanvulde, verdween zo
   de eerste betaling terwijl het pakket op betaald stond en het antwoord 200 was. Op
   de JSON-opslag werkt zo'n stap op dezelfde stand als het verzoek, en zo hoort het.

   Dus: het eigen werk gaat mee in die transactie (../pg/eigenwerk.js), de bewerker
   ziet het, en het staat met zijn werk samen vast. Deed de bewerker NIETS, dan is er
   ook niets vastgelegd en blijft het eigen werk gewoon in het verzoek staan: een
   weigering halverwege legt niets vast.

   WAT DAARNA NOG KOMT, GAAT NIET VERLOREN. De werkkopie wordt losgelaten, zodat wie
   opnieuw leest de vastgelegde stand ziet. Een handler houdt soms nog een rij van
   ervoor vast en zet daar later zijn eindstand op. Losgelaten vakken blijven daarom in
   `ctx.eerder` staan, met wat er is vastgelegd als nieuwe basis, en doen aan het eind
   mee (./verzoekwikkel.js zoekt de rij daar op). */
'use strict';

const { zonderLegeBakken } = require('./legebak');

const nu = (vak) => (vak.bestaat ? JSON.stringify(vak.waarde) : null);

function verschil(vak) {
  const na = nu(vak);
  if (vak.basisBestaat === vak.bestaat && vak.basisJson === na) return null;
  return { sleutel: vak.sleutel, basisBestaat: vak.basisBestaat,
    basisJson: vak.basisJson, waardeBestaat: vak.bestaat, waardeJson: na };
}

function verzamel(ctx) {
  if (!ctx) return [];
  const uit = [];
  // Eerst wat bij een oudere stand hoort, dan het lopende vak: in die volgorde komen ze op elkaar.
  for (const lijst of ctx.eerder ? ctx.eerder.values() : []) uit.push(...lijst.map(verschil));
  for (const vak of ctx.vakken.values()) uit.push(verschil(vak));
  const echt = uit.filter(Boolean), keer = new Map();
  for (const w of echt) keer.set(w.sleutel, (keer.get(w.sleutel) || 0) + 1);
  // Twee wijzigingen op EEN collectie: hetzelfde getal evenveel veranderd is dan twee keer, en niet een keer.
  for (const w of echt) if (keer.get(w.sleutel) > 1) w.dubbel = true;
  return echt.sort((a, b) => a.sleutel.localeCompare(b.sleutel));
}
function wijzigingen(ctx) { return ctx && ctx.opslaan ? verzamel(ctx) : []; }
// Zonder save() telt een leeg klaargelegde bak niet mee (./legebak.js).
function onbevestigdeWijzigingen(ctx) {
  const w = verzamel(ctx);
  return ctx && ctx.opslaan ? w : zonderLegeBakken(w);
}

/* Bij het begin van een vroege commit: wat het verzoek in deze collecties al had staan. */
function eigenWerk(ctx, sleutels) {
  const eigen = new Map();
  for (const k of sleutels) {
    const vak = ctx.vakken.get(k), w = vak && verschil(vak);
    if (!w) continue;
    if (ctx.wissing) w.wissing = ctx.wissing;
    eigen.set(k, w);
  }
  return eigen;
}

/* Na een vroege commit. `mee`: het eigen werk is met de bewerker vastgelegd. Kwam er TIJDENS de
   commit iets bij (een stap die niet werd afgewacht), dan blijft het vak staan met alleen dat. */
function laatLos(ctx, sleutels, eigen, mee) {
  for (const k of sleutels) {
    const vak = ctx.vakken.get(k), w = eigen && eigen.get(k);
    if (!vak || (w && !mee)) continue;
    if (w) { vak.basisBestaat = w.waardeBestaat; vak.basisJson = w.waardeJson; }
    ctx.vroeg = (ctx.vroeg || 0) + 1;
    if (eigen && verschil(vak)) continue;
    ctx.vakken.delete(k);
    if (!eigen) continue;
    if (!ctx.eerder) ctx.eerder = new Map();
    ctx.eerder.set(k, [...(ctx.eerder.get(k) || []), vak]);
  }
}

module.exports = { wijzigingen, onbevestigdeWijzigingen, eigenWerk, laatLos };
