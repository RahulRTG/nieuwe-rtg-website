/* RTG Service bezit de contracten voor zijn publieke, kantoor-, zaak- en
   belingangen. Samenvoegen behoudt hun expliciete overschrijfvolgorde. */
'use strict';
const CONTRACTEN = Object.assign({},
  require('./mutatiecontracten-service').CONTRACTEN,
  require('./mutatiecontracten-service-kantoor').CONTRACTEN,
  require('./mutatiecontracten-service-zaak').CONTRACTEN,
  require('./mutatiecontracten-service-bel').CONTRACTEN,
  require('./mutatiecontracten-service-klacht').CONTRACTEN);
module.exports = { CONTRACTEN };
