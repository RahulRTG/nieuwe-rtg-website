/* KLOPT HET BERICHT NOG (MARKETING.md par. 1.2).

   Tussen voorstellen en goedkeuren zit tijd: een uur, of een week. Een klant betaalt
   een deel, een klus wordt verzet, een collega herinnert intussen via Werk OS. De
   balie keurt de TEKST; hier wordt vlak voor het klaarzetten gekeken of wat er in
   die tekst staat nog waar is. Klopt het niet, dan gaat het niet de deur uit en staat
   op het voorstel wat er anders is. De manager past het aan of wijst het af.

   Elke functie geeft een reden terug, of null als het bericht mag. `nog` is de stand
   van nu (opzet/kanalentoegang.js), `v` het goedgekeurde voorstel. De aanroeper is
   routes/supplier/marketing-uitgangen.js. */
'use strict';
const tijdzone = require('../tijdzone');
const { vervallen } = require('./finance');
const { LOPEND } = require('./delivery');
const { euro, dag } = require('./woorden');

/* Een betalingsherinnering: er is nog iets vervallen, het bedrag is hetzelfde, en er
   ging sinds het voorstel geen herinnering van een ander uit. */
function herinnering(nog, v, nu) {
  const f = v.factuur || {}, naam = 'factuur ' + (f.nummer || '');
  const rijp = vervallen(nog, tijdzone.datumIn(nu));
  if (!rijp) return 'van ' + naam + ' is niets meer vervallen; er is niets klaargezet';
  if (nog.laatsteHerinnering && nog.laatsteHerinnering >= tijdzone.datumIn(new Date(v.op))) {
    return 'voor ' + naam + ' ging op ' + dag(nog.laatsteHerinnering) + ' al een herinnering uit via Werk OS; er is niets klaargezet';
  }
  if (f.bedrag && euro(f.bedrag) !== euro(rijp.bedrag) && v.concept.includes(euro(f.bedrag))) {
    return 'van ' + naam + ' staat nu ' + euro(rijp.bedrag) + ' vervallen open en niet ' + euro(f.bedrag) + '; pas het bedrag in het bericht aan';
  }
  return null;
}

/* Een bericht over een klus: hij loopt nog, en de dag in het bericht is die van de
   agenda. Een voorstel van voor 22 december 2026 onthield geen dag; dan moet de dag
   van nu in de tekst staan. */
function klus(nog, v) {
  if (!nog || !LOPEND.includes(nog.stadium)) return 'deze klus loopt niet meer; er is niets klaargezet';
  const toen = (v.klus || {}).wanneer || null, nu = nog.wanneer || null;
  if (toen === nu) return null;
  if (toen && v.concept.includes(dag(toen))) return 'de klus staat niet meer op ' + dag(toen) + (nu ? ' maar op ' + dag(nu) : ' in de agenda') + '; pas de dag in het bericht aan';
  if (!toen && !v.concept.includes(dag(nu))) return 'de klus staat intussen in de agenda op ' + dag(nu) + '; zet die dag in het bericht';
  return null;
}

module.exports = { herinnering, klus };
