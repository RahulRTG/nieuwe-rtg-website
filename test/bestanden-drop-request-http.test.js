/* Real SQLite HTTP proof; the same scenario also runs against PostgreSQL. */
'use strict';
const test = require('node:test');
test('REQUEST HTTP keeps acknowledgement, inspection and content delivery separate', { timeout: 120000 }, () =>
  require('./lib/bestanden-drop-request-http')({ RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '' }));
