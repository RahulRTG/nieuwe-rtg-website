/* Echte PostgreSQL-aanname via HTTP: SQL-weigering, herstart, meerprocesherstel
   en gelijktijdige intrekking. De accountspiegel draait hier in testmodus. */
'use strict';
const test = require('node:test');
const { geduld } = require('./helper');
const source = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!source, 'Aannameherstel vraagt echte PostgreSQL');
test('sollicitatiebesluit op PostgreSQL: herstel op een andere worker', { skip, timeout: geduld(150000) }, async t => {
  const iso = await require('./lib/living-world-pg-database')(source);
  try { await require('./lib/sollicitatie-aanname-http-proef')(t, iso.url); }
  finally { await iso.close(); }
});
