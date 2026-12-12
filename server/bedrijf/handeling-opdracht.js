'use strict';
const { controleer } = require('./handeling-bevestiging');

/* De bestaande commandobediening en de zakelijke adapter gebruiken dezelfde
   domeiningang. De aanroeper haalt de werkcontext vers op en commit alle
   wijzigingen; deze ingang opent geen transactie of tweede planregister. */
module.exports = ({ rondAf }) => (g, invoer) => {
  const b = invoer || {}, id = b.planId;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(id))
    return { status: 400, body: { error: 'Een geldig voornemen is vereist.' } };
  const plannen = g && g.w && g.w.handelplannen;
  const plan = plannen && Object.hasOwn(plannen, id) ? plannen[id] : null;
  const controle = controleer(g, plan, b.bevestiging);
  if (!controle.ok) {
    if (controle.verbruiken) delete plannen[id];
    return { status: controle.status, body: controle.body };
  }
  const { uit, bon } = rondAf(g, plan);
  if (!uit.ok) return { status: uit.status || 400, body: { error: uit.reden, actiebon: bon } };
  return { status: 200, body: { ok: true, actiebon: bon, resultaat: uit.resultaat,
    let: 'Uitgevoerd, en vastgelegd in een actiebon. Die staat ook in het journaal van deze werkruimte.' } };
};
