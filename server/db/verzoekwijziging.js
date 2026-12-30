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
   mee (./verzoekwikkel.js zoekt de rij daar op).

   Hetzelfde geldt voor een rij UIT de stap: de bewerker geeft hem terug, of zette er een
   object in dat de handler nog heeft. De gedeelde stand krijgt een kopie, dus wat er daarna
   op gebeurt hoort alleen bij dit verzoek. Het landt met een save() aan het eind, en bij een
   weigering nergens. Daarvoor stond het zonder commit in het gedeelde geheugen, ook na een
   weigering, en een klok die iets anders bewaarde legde het dan alsnog vast. */
'use strict';

const { zonderLegeBakken } = require('./legebak');
const { kendeNaast } = require('../pg/verzoekbasis');
const aanhang = require('./aanhang');

const nu = (vak) => (vak.bestaat ? JSON.stringify(vak.waarde) : null);

/* Een vak: de werkkopie van een collectie, met de weg heen (gedeeld object -> kopie) en terug. `kende` is wat de
   database van deze stand kende, als er in het gedeelde geheugen meer staat (../pg/verzoekbasis.js). */
function maakVak(sleutel, bestaat, origineel) {
  const heen = new WeakMap(), terug = new WeakMap();
  const loop = (v) => {
    if (!v || typeof v !== 'object') return v;
    if (heen.has(v)) return heen.get(v);
    const uit = Array.isArray(v) ? [] : {};
    heen.set(v, uit); terug.set(uit, v);
    for (const k of Object.keys(v)) uit[k] = loop(v[k]);
    return uit;
  };
  const basisJson = bestaat ? JSON.stringify(origineel) : null;
  return { sleutel, basisBestaat: bestaat, basisJson, kende: kendeNaast(origineel, basisJson),
    origineel, waarde: loop(origineel), bestaat, heen, terug };
}

function hou(ctx, vak) {
  if (!ctx.eerder) ctx.eerder = new Map();
  ctx.eerder.set(vak.sleutel, [...(ctx.eerder.get(vak.sleutel) || []), vak]);
  return vak;
}

/* Het vak waar een schrijfactie op een object uit versie `stam` thuishoort. Schreef het verzoek al in een
   ANDERE versie, dan staat er een tweede werkkopie naast. Aan het eind komen ze op elkaar, en wat werkelijk
   botst, botst daar. Zonder dit gaf een verzoek na zijn EIGEN tussenstap een botsing waar niemand anders bij
   was, en opnieuw proberen hielp dan nooit. */
function bijStam(ctx, sleutel, stam) {
  const loopt = ctx.vakken.get(sleutel);
  if (loopt && loopt.origineel === stam) return loopt;
  const lijst = (ctx.eerder && ctx.eerder.get(sleutel)) || [], al = lijst.find((v) => v.origineel === stam);
  if (loopt) return al || hou(ctx, maakVak(sleutel, true, stam));
  if (al) ctx.eerder.set(sleutel, lijst.filter((v) => v !== al));
  const vak = al || maakVak(sleutel, true, stam);
  ctx.vakken.set(sleutel, vak);
  return vak;
}

function verschil(vak) {
  const na = nu(vak);
  if (vak.basisBestaat === vak.bestaat && vak.basisJson === na) return null;
  return { sleutel: vak.sleutel, basisBestaat: vak.basisBestaat, basisJson: vak.basisJson, ...(vak.strikt ? { strikt: vak.strikt } : {}),
    ...(vak.kende === undefined ? {} : { kende: vak.kende }), waardeBestaat: vak.bestaat, waardeJson: na };
}

/* Een vak op de stand van NU, voor een stap die met het verzoek meegaat (./metverzoek.js). Schreef het verzoek nog niets
   in een oudere kopie, dan mag die los. Wie er een rij uit vasthoudt, schrijft daar gewoon in verder. */
function versVak(ctx, sleutel) {
  const al = ctx.vakken.get(sleutel), bestaat = Object.hasOwn(ctx.bron, sleutel);
  if (al && (verschil(al) || (al.bestaat === bestaat && al.origineel === ctx.bron[sleutel]))) return al;
  if (al) hou(ctx, al);
  const vak = maakVak(sleutel, bestaat, bestaat ? ctx.bron[sleutel] : undefined);
  ctx.vakken.set(sleutel, vak);
  return vak;
}

/* Wat er hoogstens mag staan (./hoogstens.js) gaat mee. Niet meer als het verzoek al iets vastlegde: dan kan er geld weg zijn.
   `eigenStap`: in deze collectie legde het zelf al iets vast. Wat daar nieuw staat kan dus van hemzelf zijn, ook een stand
   (../pg/verzoektelling.js); een botsing met zichzelf lost geen tweede kans op. */
function begrens(ctx, w) {
  if ((ctx.eerder && ctx.eerder.has(w.sleutel)) || (ctx.gezet && ctx.gezet.has(w.sleutel))) w.eigenStap = true;
  const grenzen = ctx.hoogstens && !ctx.achter && !ctx.stappen && !ctx.eerdereStappen && ctx.hoogstens.get(w.sleutel);
  return grenzen ? Object.assign(w, { hoogstens: grenzen }) : w;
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
  return echt.map((w) => begrens(ctx, w)).concat(aanhang.wijzigingen(ctx)).sort((a, b) => a.sleutel.localeCompare(b.sleutel));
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
    eigen.set(k, begrens(ctx, w));
  }
  return eigen;
}

// En wat het verzoek ELDERS klaar heeft staan: de bewerker van een boeking kijkt daar ook (../pg/eigenwerk.js).
const eigenWerkElders = (ctx, sleutels) => verzamel(ctx).filter((w) => !sleutels.includes(w.sleutel))
  .map((w) => (ctx.wissing ? { ...w, wissing: ctx.wissing } : w));

/* Na een vroege commit. `mee`: het eigen werk is met de bewerker vastgelegd. Kwam er TIJDENS de
   commit iets bij (een stap die niet werd afgewacht), dan blijft het vak staan met alleen dat. */
function laatLos(ctx, sleutels, spoor) {
  const { eigen, eigenMee: mee, bewerkt } = spoor || {};
  ctx.gezet = new Set([...(ctx.gezet || []), ...sleutels]);
  for (const k of sleutels) {
    const vak = ctx.vakken.get(k), w = eigen && eigen.get(k);
    if (!vak || (w && !mee)) continue;
    if (w) { vak.basisBestaat = w.waardeBestaat; vak.basisJson = w.waardeJson; vak.kende = undefined; }
    ctx.vroeg = (ctx.vroeg || 0) + 1;
    if (eigen && verschil(vak)) continue;
    ctx.vakken.delete(k);
    if (eigen) hou(ctx, vak);
  }
  // Losse objecten en geen wikkels: geen rij van ervoor is hier te vinden, dus lege kaarten.
  for (const b of bewerkt || []) hou(ctx, { sleutel: b.sleutel, basisBestaat: true, basisJson: b.json,
    waarde: b.waarde, bestaat: true, heen: new WeakMap(), terug: new WeakMap() });
}

module.exports = { maakVak, bijStam, versVak, wijzigingen, onbevestigdeWijzigingen, eigenWerk, eigenWerkElders, laatLos };
