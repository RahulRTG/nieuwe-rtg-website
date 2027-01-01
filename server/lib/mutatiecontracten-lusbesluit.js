/* MUTATIECONTRACTEN -- DE LUSBESLUITEN BIJ ELKAAR. De herhaalproef van 30 december
   2026 kwam bij 234 routes voor het eerst bij echt werk; elk deel hieronder draagt
   het besluit per route, geschreven na het lezen van de handler. */
/* De operationele domeinlussen staan vóór de latere routebesluiten, exact als
   in de hoofdindex. De deelbestanden behouden hun eigen herkomst en bewijs. */
'use strict';

module.exports = { CONTRACTEN: Object.assign({},
  require('./mutatiecontracten-werkgeld').CONTRACTEN,
  require('./mutatiecontracten-vervoerlus').CONTRACTEN,
  require('./mutatiecontracten-vooraf').CONTRACTEN,
  require('./mutatiecontracten-sociaallus').CONTRACTEN,
  require('./mutatiecontracten-aankoop').CONTRACTEN,
  require('./mutatiecontracten-tarieven').CONTRACTEN,
  require('./mutatiecontracten-prijsgarantie').CONTRACTEN,
  require('./mutatiecontracten-mallverblijf').CONTRACTEN,
  require('./mutatiecontracten-foundationlus').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-1').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-2a').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-3').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-4').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-5').CONTRACTEN) };
