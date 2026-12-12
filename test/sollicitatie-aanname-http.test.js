'use strict';
const test = require('node:test');
test('sollicitatiebesluit op SQLite: herstel en herstart', { timeout: 90000 },
  t => require('./lib/sollicitatie-aanname-http-proef')(t));
