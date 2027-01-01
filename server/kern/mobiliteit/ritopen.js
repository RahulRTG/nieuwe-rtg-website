/* Mobility OS (deelmodule): EEN NIEUWE RIT PAS NA BETALING. Staat er nog een bedrag open
   voor te laat annuleren of niet komen opdagen (./ritkosten.js), dan betaalt de reiziger
   dat eerst. Besluit van de eigenaar, 31 december 2026; het vervangt het stoppen na
   dertig dagen.

   ZORG EN SCHOOL GAAN DOOR, hooguit twee ritten per dag: heen en terug (besluit van
   1 januari 2027). Geteld wordt de dag waarop de rit rijdt, en een geannuleerde rit telt
   niet. Zo mist niemand een behandeling of een schooldag om een openstaand bedrag.

   WIE NIET. Een rit die een ander boekt (telefoon, pendel) heeft hier geen reiziger. Een
   rit uit de ledenapp is al gevraagd in ../lidacties/ritten.js, en een hele reis bij het
   boeken (./heelreis.js): die twee stranden niet halverwege. */
'use strict';
const A = require('./ritafspraak');
const { datumIn } = require('../tijdzone');
const huisklok = require('../../lib/klok');
const PER_DAG = 2;
const WAAROM = { annuleren: 'te laat annuleren', noshow: 'niet komen opdagen' };

module.exports = (ctx) => {
  const { opslag } = ctx;
  const dagVan = o => { const t = A.vertrekMs(o) ?? Date.parse(o.gemaakt || ''); return datumIn(new Date(Number.isFinite(t) ? t : huisklok.nu())); };

  /* Het oudste bedrag dat nog openstaat. Kwam het geld al binnen maar viel het antwoord
     weg, dan is het betaald en houdt het niets tegen. */
  function openBedrag(key) {
    if (!key) return null;
    const open = opslag.lees('mobOpdrachten').filter(o => o && o.reiziger === key && o.ritKosten && o.ritKosten.stand === 'open');
    for (const o of open.sort((a, b) => String(a.ritKosten.at).localeCompare(String(b.ritKosten.at)))) {
      const p = o.ritKosten.poging || { codenaam: o.reizigerCodenaam };
      if (ctx.ritKostenOntving(o, p)) { ctx.ritKostenBetaald(o, p.codenaam); continue; }
      return { ref: o.ref, centen: o.ritKosten.centen, soort: o.ritKosten.soort, vervoerder: (ctx.findSupplier(o.vervoerder) || {}).name || null };
    }
    return null;
  }

  /* null = de rit mag. Anders de weigering, met genoeg om meteen te kunnen betalen. */
  function ritKostenOpen(key, rit = {}) {
    const k = openBedrag(key);
    if (!k) return null;
    const zorg = A.zorgrit(rit.ritsoort);
    if (zorg) {
      const dag = dagVan({ vertrekWens: rit.vertrek });
      const al = opslag.lees('mobOpdrachten').filter(o => o && o.reiziger === key && A.zorgrit(o.ritsoort) && o.status !== 'geannuleerd' && dagVan(o) === dag).length;
      if (al < PER_DAG) return null;
    }
    const wat = A.euro(k.centen) + ' open voor ' + WAAROM[k.soort] + (k.vervoerder ? ' bij ' + k.vervoerder : '');
    return { status: 409, code: 'RITKOSTEN_OPEN', open: k, error: 'Er staat nog ' + wat + '. ' + (zorg
      ? 'Tot u betaalt kunt u hooguit ' + PER_DAG + ' zorg- of schoolritten per dag boeken, en die heeft u op deze dag al.'
      : 'Betaal dat eerst; daarna kunt u weer een rit boeken.') };
  }
  return { ritKostenOpen };
};
