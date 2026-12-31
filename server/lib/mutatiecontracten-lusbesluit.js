/* MUTATIECONTRACTEN -- DE LUSBESLUITEN BIJ ELKAAR. De herhaalproef van 30 december
   2026 kwam bij 234 routes voor het eerst bij echt werk; elk deel hieronder draagt
   het besluit per route, geschreven na het lezen van de handler. */
'use strict';

module.exports = { CONTRACTEN: Object.assign({},
  require('./mutatiecontracten-lusbesluit-1').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-2a').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-3').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-4').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-5').CONTRACTEN) };
