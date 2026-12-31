'use strict';
/* WAAR EEN TERUGGESTUURD ARTIKEL WEER IN DE SCHAPPEN GAAT: bij het domein dat hem
   er ook uit haalde. Het eigen merk van RTG telt geen voorraad; daar valt niets te
   boeken. Geeft alleen `true` als er werkelijk iets is teruggezet. */
module.exports = ({ findSupplier, kern }) => (r) => {
  const [soort, code, id] = String(r.koopbaarId || '').split(':');
  const s = findSupplier(code), aantal = r.aantal || 1;
  if (!s || code !== r.verkoper) return false;
  if (soort === 'artikel') return !!(r.vsku && kern.retailZaak && kern.retailZaak.pasVoorraad(s, r.vsku, aantal).ok);
  const lijst = soort === 'oogst' ? s.boerderij : soort === 'gh' ? s.groothandel : null;
  const p = ((lijst && lijst.producten) || []).find(x => x.id === id);
  if (!p || typeof p.voorraad !== 'number') return false;
  p.voorraad += aantal;
  return true;
};
