/* Collectie-double met copy-on-write, seriële callbacks en bewaarbare snapshots.
   Geen bewijs voor echte database-, proces- of multiworkerherstart. */
'use strict';
const crypto = require('node:crypto');
module.exports = () => {
  const zaak = { code: 'BOUW', name: 'Vakman', type: 'bouw', city: 'Haarlem', country: 'NL',
    settings: { ordersOpen: true }, services: [],
    vakUren: { dagen: Array(7).fill(true), van: '09:00', tot: '18:00', capaciteit: 1 } };
  const db = { data: { suppliers: [zaak], boekingen: [], vakOffertes: [], mallAanvragen: [] } };
  let geldig = true, stuk = false, opgeslagen = structuredClone(db.data);
  function bewerkCollectie(typen, werk) {
    const w = Object.fromEntries(Object.entries(typen).map(([k, t]) => [k, structuredClone(db.data[k] ?? (t === 'lijst' ? [] : {}))]));
    const r = werk(w);
    if (r?.then) throw Error('Async collectiecallback');
    if (r.error) return r;
    if (stuk) return { status: 503, error: 'Opslagproef' };
    Object.assign(db.data, w); opgeslagen = structuredClone(db.data); return r;
  }
  const ctx = { db, crypto, bewerkCollectie, bijeen: async werk => werk(), save() {}, findSupplier: code => db.data.suppliers.find(s => s.code === code),
    boekingenVanZaak: code => db.data.boekingen.filter(b => b.supplierCode === code), ordersVanZaak: () => [],
    notify() {}, notifySupplier() {}, sseToCustomer() {}, sseToSupplier() {},
    plek: { plekVan: x => ({ stad: x.stad }), bereikVan: () => ({}), bedient: (s, p) => s.plek.stad === p.stad } };
  const vak = require('../../server/kern/vakwerk').maakVakwerk(ctx).vakwerk;
  ctx.haalVakwerk = () => vak;
  const mall = require('../../server/kern/mall/aanvragen')(ctx).mallAanvragen;
  const opties = { actueel: () => geldig };
  return { db, zaak, mall, vak, opties, bewerkCollectie,
    recht: v => { geldig = v; }, fout: v => { stuk = v; },
    herstart() { db.data = structuredClone(opgeslagen); } };
};
