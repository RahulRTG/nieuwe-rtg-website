'use strict';
const { HANDELINGEN } = require('./handeling-lijst');
const { GELDIG_MS } = require('./handeling-bevestiging');
const regelhandeling = require('./handeling-regel');

// Eén deterministische zeef en één planvorm, ook buiten de HTTP-commandobalk.
function lees(bedoeling) {
  for (const [id, h] of Object.entries(HANDELINGEN)) for (const re of h.zeef) {
    const m = re.exec(bedoeling);
    if (m) return { id, h, velden: h.velden(m) };
  }
  return null;
}
module.exports = sctx => (g, invoer) => {
  const { schoon, rid, crypto, nu } = sctx, b = invoer || {};
  const uit = (status, body) => ({ status, body });
  if (!g || !g.w || !g.w.code || !g.l || !Array.isArray(g.rechten) || (!g.directie && !g.l.id))
    return uit(403, { error: 'Een actuele werkcontext is vereist.', plan: null });
  if (g.alleenLezen) return uit(403, { error: 'Deze werkcontext is alleen-lezen.', recht: 'schrijven', plan: null });
  let bedoeling = schoon(b.bedoeling, 300), gelezen;
  if (Object.hasOwn(b, 'regelVoorstel')) {
    const r = regelhandeling.bereidVoor(sctx, g, b);
    if (r.error) return uit(r.status, { error: r.error });
    gelezen = { id: 'regel.zet', h: HANDELINGEN['regel.zet'], velden: r.velden };
    bedoeling = 'Beoordeeld bedrijfsregelvoorstel opslaan';
  } else {
    if (!bedoeling) return uit(400, { error: 'Wat wilt u dat er gebeurt?' });
    gelezen = lees(String(bedoeling).trim());
  }
  if (!gelezen) return uit(200, { ok: true, plan: null,
    let: 'Dit begrijp ik niet als een handeling, dus ik stel er geen voor. Wat ik wel kan: ' +
      Object.values(HANDELINGEN).map(h => h.wat).join(', ') + '. Zoeken kan altijd.' });
  if (!g.directie && !g.rechten.includes(gelezen.h.recht))
    return uit(403, { error: 'Daar heeft u het recht "' + gelezen.h.recht + '" voor nodig.',
      recht: gelezen.h.recht, plan: null });
  const plan = {
    id: rid(6), werkruimte: g.w.code, handeling: gelezen.id, bedoeling,
    velden: gelezen.velden, recht: gelezen.h.recht,
    samenvatting: gelezen.h.samenvat(gelezen.velden), raakt: gelezen.h.raakt(gelezen.velden),
    lidId: g.l.id, door: g.l.naam || (g.directie ? 'beheer' : null),
    // De exportlaag verwijdert dit bestaande geheime veld; geen andere naam.
    token: crypto.randomBytes(18).toString('hex'), at: nu()
  };
  (g.w.handelplannen || (g.w.handelplannen = {}))[plan.id] = plan;
  return uit(200, { ok: true,
    plan: { id: plan.id, handeling: plan.handeling, samenvatting: plan.samenvatting,
      raakt: plan.raakt, recht: plan.recht, bevestiging: plan.token, geldigMinuten: GELDIG_MS / 60000,
      ...(plan.handeling === 'regel.zet' ? { details: plan.velden } : {}) },
    let: 'Er is nog NIETS gebeurd. Dit is een voornemen; het gaat pas door als u het bevestigt met de meegegeven code.' });
};
