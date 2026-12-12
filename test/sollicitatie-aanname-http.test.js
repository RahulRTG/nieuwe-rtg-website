/* Echte SQLite-aanname via HTTP: onderbreking, herhaling, koude herstart en
   intrekking vóór de dienstverbandcommit. */
'use strict';
const test = require('node:test');
const { geduld } = require('./helper');
test('sollicitatiebesluit op SQLite: herstel en herstart', { timeout: geduld(90000) },
  t => require('./lib/sollicitatie-aanname-http-proef')(t));
