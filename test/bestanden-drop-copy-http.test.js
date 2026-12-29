'use strict';
const test = require('node:test');
test('COPY HTTP uses Link inspection and creates one independently owned Bestanden object', { timeout: 120000 }, t =>
  require('./lib/bestanden-drop-copy-http')(t, { RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '' }));
