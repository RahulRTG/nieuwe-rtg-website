'use strict';
const INTENT = 'workos.command.execute';
const { HANDELINGEN } = require('../../bedrijf/handeling-lijst');

/* Alleen interne ingangen binnen de door WorkOS gecontroleerde commit.
   De algemene broker blijft eigenaar van preview, bevestiging en ontvangst. */
module.exports = ({ crypto, kern, opslag, contexten, contextVoor, bevoegd }) => {
  const fout = () => ({ error: 'Een actuele zakelijke brokercontext is vereist.', status: 403, code: 'WORK_CONTEXT_REQUIRED' });
  const huidig = () => contexten.huidigeWerkruimte?.();
  const handler = require('./action-workos')({ crypto, bedrijfVoor: () => (require('../../config/werkos-vrijgave').open() ? kern.bedrijf : null), werkContext: huidig });
  function voorReplay(key, ontvangst) {
    if (ontvangst.result.intent !== INTENT) return null;
    const g = huidig(), r = ontvangst.result, bon = r.actiebon;
    if (!g || g.l.rtgKey !== key || !r.contextId || !bon || bon.lidId !== g.l.id ||
        !Object.hasOwn(HANDELINGEN, bon.handeling) ||
        !g.rechten.includes(HANDELINGEN[bon.handeling].recht)) return fout();
    const context = contextVoor(key, 'work', r.contextId);
    return context.error ? context : bevoegd(context, { authority: [INTENT] });
  }
  function binnen(key, werk) {
    const g = huidig();
    if (!g || g.l.rtgKey !== key) return fout();
    const uit = werk();
    if (uit && typeof uit.then === 'function') {
      Promise.resolve(uit).catch(() => {});
      throw new Error('Zakelijke brokeruitvoering moet binnen de synchrone commit blijven.');
    }
    return uit;
  }
  return {
    INTENT, handler, voorReplay,
    gezag: key => {
      const g = huidig();
      return g && g.w && g.l && g.l.rtgKey === key && !g.directie ? null : fout();
    },
    commit: fn => { if (!huidig()) throw new Error('Zakelijke broker mist zijn commitcontext.'); return fn(); },
    preview: (key, b, doe) => binnen(key, () => b?.intent === INTENT ? doe(key, b) : fout()),
    execute: (key, b, doe) => binnen(key, () => {
      const oud = opslag.idemLees(key, b?.idempotencyKey), p = opslag.previewLees(key, b?.previewId);
      if ((oud ? oud.result.intent : p?.intent) !== INTENT) return fout();
      return doe(key, b);
    })
  };
};
