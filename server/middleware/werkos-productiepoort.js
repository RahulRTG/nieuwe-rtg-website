/* De productiepoort voor Werk OS (MARKETING.md par. 6.8, besluit van de
   eigenaar van 21 december 2026).

   WAAROM EEN EIGEN POORT. Werk OS heeft drie deuren: /api/bedrijf voor de
   leden van een werkruimte, /api/werk-gast voor gasten en /api/werk-leverancier
   voor leveranciers. Een controle in één router laat de andere open; daarom
   hangt deze poort, net als die van FoundationOS, vóór alle domeinroutes.

   HET CONTRACT. In productie staan die drie routefamilies open, tot de
   eigenaar RTG_WERKOS_DICHT=1 zet; dan zijn ze dicht tot
   ../config/werkos-vrijgave.js vrijgave geeft (vlag plus commit-gebonden,
   getekend extern dossier). Buiten productie staat de poort altijd open. De interne
   ingangen sluiten met hetzelfde besluit (opzet/routetoegang.js en de
   Experience-broker): een vlag vervangt nooit een beveiligingsgrens.

   VEILIGE UITGANGEN gaan voor op de sluiting: een sleutel intrekken, een
   uitgavegoedkeuring intrekken, een storing melden en een gast die de stand
   van zijn eigen betaling opvraagt. Een releasepoort mag niemand vasthouden. */
'use strict';

const vrijgave = require('../config/werkos-vrijgave');
const { ANTWOORD, STATUS, normaliseerPad, binnenRoutefamilie } = require('./foundation-productiepoort');

const ROUTEFAMILIES = Object.freeze(['/api/bedrijf', '/api/werk-gast', '/api/werk-leverancier']);
const VEILIGE_UITGANGEN = Object.freeze([
  'POST /api/bedrijf/sleutel/intrek',
  'POST /api/bedrijf/uitgave/goedkeuring/intrekken',
  'POST /api/bedrijf/storing/meld',
  'POST /api/werk-gast/betaling/status'
]);
const veilig = new Set(VEILIGE_UITGANGEN);

function isWerkosRoute(methode, waarde) {
  const pad = normaliseerPad(waarde);
  if (veilig.has(String(methode || '').toUpperCase() + ' ' + pad)) return false;
  return ROUTEFAMILIES.some(familie => binnenRoutefamilie(pad, familie));
}

module.exports = function werkosProductiepoort({ productie, env, root } = {}) {
  const besluit = vrijgave.status({ productie, env: env || process.env, root });
  return function werkosProductiepoortMiddleware(req, res, next) {
    if (besluit.open) return next();
    if (!isWerkosRoute(req.method, req.path || req.url)) return next();
    res.set('Cache-Control', 'no-store');
    return res.status(STATUS).json(ANTWOORD);
  };
};

module.exports.ROUTEFAMILIES = ROUTEFAMILIES;
module.exports.VEILIGE_UITGANGEN = VEILIGE_UITGANGEN;
module.exports.isWerkosRoute = isWerkosRoute;
