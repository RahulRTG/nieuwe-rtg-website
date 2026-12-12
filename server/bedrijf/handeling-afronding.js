'use strict';
const { HANDELINGEN } = require('./handeling-lijst');
const MAX_BONNEN = 5000;

/* Eén domeineigenaar voor uitvoeren, plan verbruiken en bewijs vastleggen.
   De aanroeper controleert actuele identiteit, quota en bevestiging en houdt
   deze gehele synchrone bewerking binnen zijn opslagtransactie. Dit bestand
   bewaart niet en stuurt geen HTTP-antwoord: een bon is nog geen commitbewijs. */
module.exports = ({ voerUit, rid, nu, log }) => (g, plan) => {
  if (!g || !g.w || !g.l || !Array.isArray(g.rechten) || !plan ||
      !Object.hasOwn(HANDELINGEN, plan.handeling) ||
      typeof plan.id !== 'string' || !plan.id ||
      !g.w.handelplannen || !Object.hasOwn(g.w.handelplannen, plan.id) ||
      g.w.handelplannen[plan.id] !== plan ||
      !g.w.code || plan.werkruimte !== g.w.code || plan.lidId !== g.l.id ||
      (!g.directie && !g.l.id) || g.alleenLezen ||
      (!g.directie && !g.rechten.includes(HANDELINGEN[plan.handeling].recht))) {
    return { uit: { ok: false, status: 403,
      reden: 'Het bevestigde voornemen hoort niet bij deze actuele werkcontext.', verwijzing: null }, bon: null };
  }
  const uit = voerUit(g, plan);
  // Een async uitslag niet als geslaagde afronding behandelen. De uitvoerders
  // zelf moeten synchroon blijven; dit annuleert geen al gestarte promise.
  if (!uit || typeof uit.then === 'function') {
    if (uit && typeof uit.catch === 'function') uit.catch(() => {});
    throw new TypeError('Een werkhandeling moet synchroon een uitslag geven.');
  }
  delete g.w.handelplannen[plan.id];
  const bon = { id: rid(5), planId: plan.id, handeling: plan.handeling, bedoeling: plan.bedoeling,
    samenvatting: plan.samenvatting, recht: HANDELINGEN[plan.handeling].recht,
    door: plan.door, lidId: plan.lidId, gepland: plan.at, uitgevoerd: nu(),
    resultaat: uit.verwijzing ?? null, gelukt: !!uit.ok, reden: uit.reden || null };
  const bonnen = g.w.actiebonnen || (g.w.actiebonnen = []);
  bonnen.unshift(bon);
  if (bonnen.length > MAX_BONNEN) bonnen.length = MAX_BONNEN;
  log(g.w, g.l, 'handeling:' + plan.handeling, uit.verwijzing?.id ?? null, plan.bedoeling);
  return { uit, bon };
};
