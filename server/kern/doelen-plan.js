/* HET PAD NAAR EEN DOEL, UITGEREKEND (./doelen.js bewaart het doel, dit bestand rekent). Puur:
   het leest een doel en een datum en verandert niets. Waarom de mijlpalen nergens worden
   bewaard, staat in de kop van ./doelen.js. */
'use strict';
const klok = require('../lib/klok');

const DAG = 86400000;
const dagVan = d => new Date(d).toISOString().slice(0, 10);
const dagenTussen = (a, b) => Math.round((new Date(b) - new Date(a)) / DAG);

/* De stand: waar staat het lid nu. Zonder meting is dat NIET nul maar
   "nog niets gemeten" -- het verschil tussen geen gegevens en slecht is bij
   een doel geen detail (LAT regel 3). */
function standVan(doel) {
  const m = (doel.metingen || []);
  if (!m.length) return { gemeten: false, waarde: doel.nulmeting.waarde, op: doel.nulmeting.op };
  const laatste = m[m.length - 1];
  return { gemeten: true, waarde: laatste.waarde, op: laatste.op, bron: laatste.bron };
}

/* Hoe ver ben je, tussen nul en streef. Levert null als beide gelijk zijn --
   dan is er geen afstand om een breuk van te maken. */
function aandeel(doel, waarde) {
  const spanne = doel.streef.waarde - doel.nulmeting.waarde;
  if (!spanne) return null;
  const deel = (waarde - doel.nulmeting.waarde) / spanne;
  return Math.max(0, Math.min(1, deel));
}

/* De mijlpalen: van waar je NU staat naar de streefdatum, in stappen van een
   week. Ze worden afgeleid en niet bewaard, dus ze kloppen altijd met de dag
   waarop je kijkt. Is de streefdatum voorbij, dan komt er geen lege lijst maar
   een eerlijk antwoord (zie planVan). */
function mijlpalenVoor(doel, nu = klok.datum()) {
  const vandaag = dagVan(nu);
  const stand = standVan(doel);
  const vanaf = stand.op > vandaag ? stand.op : vandaag;
  const resterend = dagenTussen(vanaf, doel.streef.op);
  if (resterend <= 0) return [];
  const weken = Math.max(1, Math.ceil(resterend / 7));
  const teGaan = doel.streef.waarde - stand.waarde;
  const uit = [];
  for (let w = 1; w <= weken; w++) {
    const deel = w / weken;
    uit.push({
      op: dagVan(new Date(new Date(vanaf).getTime() + Math.round(resterend * deel) * DAG)),
      waarde: Math.round((stand.waarde + teGaan * deel) * 100) / 100
    });
  }
  return uit;
}

/* Het plan in gewone taal. Geen streak, geen score, geen opgeheven vinger: wat
   er staat is wat er is, en als het niet meer haalbaar is zegt hij dat gewoon
   in plaats van een pad te verzinnen dat niemand loopt. */
function planVan(doel, nu = klok.datum()) {
  const vandaag = dagVan(nu);
  const stand = standVan(doel);
  const gehaald = doel.streef.waarde >= doel.nulmeting.waarde
    ? stand.waarde >= doel.streef.waarde
    : stand.waarde <= doel.streef.waarde;
  const mijlpalen = mijlpalenVoor(doel, nu);
  const dagenOver = dagenTussen(vandaag, doel.streef.op);

  let bericht;
  if (gehaald) bericht = 'Gehaald. ' + doel.titel + '.';
  else if (!stand.gemeten) bericht = 'Nog niets gemeten. Zet uw eerste meting erin, dan rekent RTG het pad uit.';
  else if (dagenOver < 0) bericht = 'De streefdatum is voorbij. U staat op ' + stand.waarde + ' ' + doel.eenheid +
    '; zet een nieuwe datum en het pad wordt opnieuw uitgerekend vanaf hier.';
  else if (!mijlpalen.length) bericht = 'De streefdatum is vandaag.';
  else bericht = 'Volgende stap: ' + mijlpalen[0].waarde + ' ' + doel.eenheid + ' rond ' + mijlpalen[0].op + '.';

  return {
    ...doel,
    stand,
    gehaald,
    dagenOver,
    aandeel: stand.gemeten ? aandeel(doel, stand.waarde) : null,
    mijlpalen: mijlpalen.slice(0, 16),
    bericht
  };
}

module.exports = { dagVan, standVan, mijlpalenVoor, planVan };
