/* Async source projection for HTTP consent views. No copied grant store.
   Legacy synchronous readers retain an explicit coverage boundary. */
'use strict';
module.exports = ({ kern, leesBestaand, LAGEN }) => {
  const verrijk = require('./consent-termijn')(LAGEN);
  function consentVan(key, context) {
    const base = leesBestaand(key);
    if (!context) return base;
    return leesDrop(key, context, base);
  }
  async function leesDrop(key, context, base) {
    try {
      const drop = kern.bestanden && kern.bestanden.drop;
      if (!drop) throw Error('missing source');
      const result = await drop.execute(key, 'consent', {}, context.authority, context.sessionBinding);
      if (result.status === 401) return result;
      if (!result.ok) throw Error('unavailable source');
      return { ...base, toestemmingen: [...base.toestemmingen, ...result.items.map(verrijk)],
        nietGedekt: base.nietGedekt.filter(x => x.id !== 'drop-sync') };
    } catch (e) {
      return { ...base, storingen: [...base.storingen, 'RTG Drop kon niet actueel worden gelezen. Dit overzicht is onvolledig.'] };
    }
  }
  function intrekDrop(key, id, context) {
    if (!context || !kern.bestanden || !kern.bestanden.drop)
      return { status: 503, error: 'RTG Drop kan hier niet actueel worden ingetrokken.' };
    return kern.bestanden.drop.execute(key, 'revoke', { intentId: id }, context.authority, context.sessionBinding);
  }
  return { consentVan, intrekDrop };
};
