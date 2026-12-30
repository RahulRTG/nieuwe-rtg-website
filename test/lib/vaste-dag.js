'use strict';
/* EEN TOETSSERVER OP EEN VASTE DAG. De klok begint op RTG_TOETS_DAG en loopt daarna
   gewoon door. Alleen voor een toets die over een jaargang gaat: zo hangt de uitslag
   niet af van de dag waarop hij draait. Dit bestand staat bij de toetsen en wordt
   uitsluitend met --require geladen; de server zelf kent deze vlag niet.

   Gebruik: startServer({ env: { ...vasteDag('2026-06-15') } }) */
const DAG = /^\d{4}-\d{2}-\d{2}$/;

function vasteDag(dag, omgeving = process.env) {
  if (!DAG.test(String(dag))) throw new Error('vaste dag verwacht jjjj-mm-dd, kreeg ' + dag);
  const eerder = omgeving.NODE_OPTIONS ? omgeving.NODE_OPTIONS + ' ' : '';
  return { RTG_TOETS_DAG: dag, NODE_OPTIONS: eerder + '--require ' + JSON.stringify(__filename) };
}

function zetKlok(dag) {
  const Echt = Date;
  const verschil = Echt.parse(dag + 'T12:00:00Z') - Echt.now();
  globalThis.Date = class Date extends Echt {
    constructor(...a) { if (a.length) super(...a); else super(Echt.now() + verschil); }
    static now() { return Echt.now() + verschil; }
  };
}

// Alleen het kindproces van vasteDag() heeft deze vlag; de toets zelf houdt de echte klok.
if (process.env.RTG_TOETS_DAG) zetKlok(process.env.RTG_TOETS_DAG);
module.exports = { vasteDag };
