/* Managed restore quarantine lives outside the restored database. Never cache
   absence: a running worker must observe a newly created restore marker. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR } = require('../../../db/opslag');
module.exports = function assertRestoreReady() {
  try {
    fs.lstatSync(path.join(DATA_DIR,'.eap-witness-required'));
    if(!process.env.RTG_EAP_WITNESS_CLIENT_FILE)
      throw Object.assign(new Error('Het onafhankelijke uitvoeringsregister is verplicht na herstel.'),{status:503,code:'EAP_WITNESS_REQUIRED'});
  } catch(e) { if(e.code!=='ENOENT')throw e; }
  try { fs.lstatSync(path.join(DATA_DIR, '.eap-restore-block')); }
  catch (e) {
    if (e.code === 'ENOENT') return;
    throw Object.assign(new Error('De EAP-herstelgrens is niet controleerbaar.'), { status: 503, code: 'EAP_RESTORE_UNREADABLE' });
  }
  throw Object.assign(new Error('EAP-uitvoering staat geblokkeerd na herstel. Controleer bestaande uitvoeringen; niet opnieuw uitvoeren.'),
    { status: 503, code: 'EAP_RESTORE_BLOCKED' });
};
