/* HET BETAALDE PRIJSVERSCHIL OP EEN VERKOOP. Een plek waar staat wat een zaak via de
   ledenprijsgarantie al teruggaf: `prijsverschillen` op de bestelling of boeking, een
   rij per betaalde melding met zijn eigen moment. ./prijsverrekening.js schrijft hem;
   de commissie, de terugbetaling en de omzet lezen hem hier. */
'use strict';
const prijsverschillen = v => (v && Array.isArray(v.prijsverschillen) ? v.prijsverschillen : []);
const prijsverschilCenten = v => prijsverschillen(v).reduce((s, p) => s + p.centen, 0);

/* Het werk na de goedkeuring van een melding, gelezen uit de meldingen zelf. */
function naGoedkeuring(meldingen) {
  // goedgekeurd en nog niet betaald: ./prijsverrekening.js
  const teBetalen = () => meldingen().filter(m => m.status === 'RECHTGEZET' &&
    !m.boekingRef && !m.vervallenOp && m.rechtgezetCenten > 0);
  // wat er op een bon is betaald, per product: de rijen van `prijsverschillen`
  const betaaldOp = ref => meldingen().filter(m => m.ref === ref && m.verrekendOp)
    .map(m => ({ id: m.id, itemId: m.itemId, centen: m.rechtgezetCenten, op: new Date(m.verrekendOp).toISOString() }));
  // betaald, maar nog zonder creditnota: ./prijscredit.js
  const teCrediteren = () => meldingen().filter(m => m.verrekendOp && m.ref && !m.creditnota);
  return { teBetalen, betaaldOp, teCrediteren };
}

module.exports = { naGoedkeuring, prijsverschillen, prijsverschilCenten };
