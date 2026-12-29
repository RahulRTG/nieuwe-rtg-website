/* CONNECTION OS -- een blokkade geldt over productgrenzen heen.

   Vonk en Rendez-vous houden hun bestaande opslag voorlopig aan: die hoort bij
   de baseline en oude gegevens moeten blijven werken. Deze kleine gedeelde laag
   voegt daar een productoverschrijdende waarheid aan toe. Lezen maakt geen
   opslag; pas blokkeren schrijft. De productspecifieke blokkades blijven tijdens
   de migratie eveneens geschreven en gelezen. */
'use strict';

const { eigenVeld } = require('./util');

module.exports = ({ db, save, nu }) => {
  const listeners = new Set();
  const klok = typeof nu === 'function' ? nu : () => new Date().toISOString();
  const eigen = require('./eigencollectie')({ db, domein: 'kern/connection-blocking',
    bezit: { connectionBlocks: 'kaart' } });
  const lees = () => eigen.kijk('connectionBlocks');
  const pak = () => eigen.bak('connectionBlocks');
  const richting = (a, b) => {
    return !!eigenVeld(eigenVeld(lees(), a), b);
  };
  function isGeblokkeerd(a, b) {
    const x = String(a || ''), y = String(b || '');
    return !!(x && y && (richting(x, y) || richting(y, x)));
  }
  function connectionBlokkeer(van, naar, product) {
    const a = String(van || ''), b = String(naar || '');
    if (!a || !b || a === b) return { ok: false, error: 'Ongeldige blokkade.' };
    const r = pak();
    if (!r[a] || typeof r[a] !== 'object') r[a] = {};
    if (!r[a][b]) r[a][b] = { at: klok(), product: String(product || 'connection') };
    save();
    for (const fn of listeners) { try { fn(a, b, product); } catch (e) {} }
    return { ok: true };
  }
  return { isGeblokkeerd, blokkeer: connectionBlokkeer,
    onBlock(fn) { if (typeof fn === 'function') listeners.add(fn); return () => listeners.delete(fn); } };
};
