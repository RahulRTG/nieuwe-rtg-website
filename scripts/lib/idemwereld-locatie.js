/* Locatieproeven gebruiken een bestaande zaak en een verse toestemming van
   de gemeten actor. Ook het opruimen van de ijking loopt via de domeinroute. */
'use strict';

module.exports = (versSleutel) => {
  const goed = r => r && r.status === 200 && r.data && !r.data.error;
  const fout = (pad, r) => ({ fout: pad + ' gaf geen bruikbaar antwoord (' +
    (r && r.status) + '): ' + ((r && r.data && r.data.error) || 'ontbrekende locatiedeling of zaak') });

  async function voorbereid({ post, tokenVoor, rol }) {
    const token = tokenVoor(rol || 'member');
    if (!token) return { fout: 'geen locatiesessie voor de gemeten actor' };
    const catalogus = await post('/api/suppliers', {}, token);
    const zaak = goed(catalogus) && Array.isArray(catalogus.data.suppliers) &&
      catalogus.data.suppliers.find(s => s && typeof s.code === 'string' && s.code.trim());
    if (!zaak) return fout('/api/suppliers', catalogus);
    const mijn = await post('/api/locatie/mijn', {}, token);
    if (!goed(mijn) || !Array.isArray(mijn.data.actief)) return fout('/api/locatie/mijn', mijn);
    const oudeIds = [];
    for (const deel of mijn.data.actief.filter(d => d && d.supplierCode === zaak.code)) {
      if (typeof deel.id !== 'string' || !deel.id) return fout('/api/locatie/mijn', mijn);
      const r = await post('/api/locatie/stop', { id: deel.id, idem: versSleutel('locatie-opruim') }, token);
      if (!goed(r) || r.data.ok !== true || r.data.deel?.id !== deel.id || r.data.deel.status !== 'gestopt')
        return fout('/api/locatie/stop', r);
      oudeIds.push(deel.id);
    }
    return { token, supplierCode: zaak.code, oudeIds };
  }

  return {
    '/api/locatie/deel': async ctx => {
      const v = await voorbereid(ctx);
      return v.fout ? v : { strikt: true, supplierCode: v.supplierCode };
    },
    '/api/locatie/stop': async ctx => {
      const v = await voorbereid(ctx);
      if (v.fout) return v;
      const r = await ctx.post('/api/locatie/deel',
        { supplierCode: v.supplierCode, idem: versSleutel('locatie-deel') }, v.token);
      const deel = goed(r) && r.data.ok === true && r.data.deel;
      if (!deel || typeof deel.id !== 'string' || !deel.id || v.oudeIds.includes(deel.id) ||
          deel.status !== 'actief' || deel.supplierCode !== v.supplierCode) return fout('/api/locatie/deel', r);
      return { strikt: true, id: deel.id };
    }
  };
};
