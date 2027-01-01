/* Verblijf (deelmodule): UITCHECKEN ZONDER KASSA. Een huis zonder kassa in zijn
   abonnement kan de logies nergens afrekenen. De receptie zegt dan bij het uitchecken zelf dat de gast heeft betaald; dat wordt de bon. Staat er meer op de
   kamer dan de logies, dan is er een kassa en gaat het langs die weg. */
'use strict';
module.exports = ({ crypto, nu, kamerlade }) =>
  function zonderKassa(supplier, v, open, { kassa = true, betaald = false, wie } = {}) {
    if (kassa || open.length !== 1 || !String(open[0].desc).includes('(' + v.ref + ')')) return null;
    const bedrag = open[0].total;
    if (!betaald) return { status: 409, code: 'GAST_BETAALD', bedrag,
      error: 'Heeft de gast ' + bedrag.toFixed(2).replace('.', ',') + ' euro voor ' + v.roomName + ' aan u betaald?' };
    const bon = { ...open[0], id: crypto.randomBytes(4).toString('hex'), bon: 'V' + crypto.randomBytes(2).toString('hex').toUpperCase(),
      actor: wie || 'Receptie', desc: 'Check-out ' + v.roomName + ' (' + v.ref + ')', method: 'contant', at: nu() };
    Object.assign(open[0], { settled: true, afgerekendMet: bon.id });
    kamerlade.erbij(supplier.code, bon);
    return { ok: true };
  };
