#!/usr/bin/env node
/* Trusted offline operator tool. Stop all writers; use the restored store's
   normal credentials. Activation requires independently approved recovery; never reauthorizes old work. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
(async () => {
  const [mode, fingerprint, operator, ...extra] = process.argv.slice(2);
  if (!['inspect','seal','activate'].includes(mode) || extra.length ||
      (mode === 'inspect' && (fingerprint || operator)) ||
      (mode === 'activate' && (!/^[1-9][0-9]*$/.test(fingerprint||'') || operator)) ||
      (mode === 'seal' && (!/^[a-f0-9]{64}$/.test(fingerprint || '') || !operator)))
    throw Error('Gebruik: node scripts/eap-herstelcontrole.js inspect | seal <fingerprint> <operatorreferentie> | activate <epoch>');
  if (!process.env.RTG_DATA_DIR || !path.isAbsolute(process.env.RTG_DATA_DIR))
    throw Error('Stel RTG_DATA_DIR expliciet in op de absolute herstelde datamap.');
  // Refuse to initialize an unrelated empty store when the target is wrong.
  const dir = process.env.RTG_DATA_DIR;
  if (!fs.lstatSync(path.join(dir, '.eap-restore-block')).isDirectory()) throw Error('Herstelblokkade ontbreekt.');
  if (!(process.env.DATABASE_URL || process.env.PG_URL) &&
      !fs.existsSync(path.join(dir,'db.json')) && !fs.existsSync(path.join(dir,'rtg.db')))
    throw Error('Geen bestaande herstelde opslag gevonden.');
  const d = require('../server/db'); d.load();
  if (d.STORE === 'postgres') await d.startPostgres();
  const review = require('../server/kern/stuur/eap/restore-review')({ bewerkCollectie: d.bewerkCollectie });
  const result = mode === 'inspect' ? await review.inspect() : mode === 'seal' ? await review.seal(fingerprint, operator) :
    await require('../server/kern/stuur/eap/restore-activate')({review,witness:require('../server/kern/stuur/eap/witness')(),epoch:Number(fingerprint)});
  process.stdout.write(JSON.stringify(result, null, 2) + '\n', () => process.exit(0));
})().catch(e => { console.error(e.message); process.exit(1); });
