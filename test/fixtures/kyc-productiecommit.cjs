/* Start de volledige app met haar lokale proefaccounts. Vóór de eerste echte
   kantoorbeslissing gaat de bestaande transactionele productie-accountpoort
   aan. Geen commit, route, mail of push is vervangen. Dit kwalificeert de
   runtimegrens; de productieconfiguratie en haar externe diensten niet. */
'use strict';
const { server } = require('../../server/server');
server.prependListener('request', req => {
  if (!['/api/account/start', '/api/office/verify'].includes(req.url)) return;
  process.env.NODE_ENV = 'production';
  require('node:assert/strict').equal(require('../../server/accounts/duurzaamheid').gesloten(), true);
});
