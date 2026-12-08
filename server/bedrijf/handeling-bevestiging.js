'use strict';
const { veiligGelijk } = require('../kern/util');
const { nu } = require('../lib/klok');
const { HANDELINGEN } = require('./handeling-lijst');
const GELDIG_MS = 10 * 60 * 1000;

/* Eén beslisregel voor de bestaande menselijke bevestiging. Geen mutatie,
   geen opslag en geen bevoegdheid ophalen: g moet actueel zijn. Verbruiken
   is een opdracht aan de commitbezitter, nooit een tweede schrijfweg. */
function controleer(g, plan, bevestiging) {
  const nee = (status, error, verbruiken = false, recht) => ({ ok: false, status,
    body: { error, ...(recht ? { recht } : {}) }, verbruiken });
  if (!plan) return nee(404, 'Dit voornemen bestaat niet meer. Voornemens verlopen na 10 minuten; maak een nieuw plan.');
  if (!g || !g.w || !g.l || !Array.isArray(g.rechten) ||
      plan.lidId !== g.l.id || (!g.directie && !g.l.id))
    return nee(403, 'Dit voornemen is van iemand anders. Bevestigen doet degene die het maakte.');
  if (!g.w.code || plan.werkruimte !== g.w.code || !g.w.handelplannen ||
      !Object.hasOwn(g.w.handelplannen, plan.id) || g.w.handelplannen[plan.id] !== plan)
    return nee(409, 'Het voornemen hoort niet bij deze werkruimte. Maak een nieuw plan.');
  if (g.alleenLezen) return nee(403, 'Deze werkcontext is alleen-lezen.', false, 'schrijven');
  const at = Date.parse(plan.at), tijd = nu();
  if (!Number.isFinite(at) || at > tijd || tijd - at >= GELDIG_MS)
    return nee(409, 'Dit voornemen is niet meer geldig. Maak en beoordeel een nieuw plan.', true);
  if (typeof bevestiging !== 'string' || !bevestiging || typeof plan.token !== 'string' ||
      !plan.token || !veiligGelijk(bevestiging, plan.token))
    return nee(400, 'Zonder de bevestigingscode gebeurt er niets. Dat is geen formaliteit: een machine mag klaarzetten, bevestigen doet een mens.');
  if (!Object.hasOwn(HANDELINGEN, plan.handeling))
    return nee(409, 'Deze handeling bestaat niet meer.', true);
  const recht = HANDELINGEN[plan.handeling].recht;
  if (!g.directie && !g.rechten.includes(recht))
    return nee(403, 'U had het recht "' + recht + '" toen dit plan werd gemaakt, en nu niet meer. Er is niets uitgevoerd.', true, recht);
  return { ok: true };
}
module.exports = { controleer, GELDIG_MS };
