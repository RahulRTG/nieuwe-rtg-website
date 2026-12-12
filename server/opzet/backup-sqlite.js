'use strict';
const fs = require('node:fs');
const { DatabaseSync, backup } = require('node:sqlite');

// SQLite leest database en WAL via zijn eigen consistente backup-API. Een losse
// bestandskopie kan bij een gelijktijdig checkpoint verschillende generaties
// combineren, zelfs wanneer integrity_check daarna nog slaagt.
module.exports = async function sqliteSnapshot(from, to) {
  const source = new DatabaseSync(from, { readOnly: true, timeout: 5000 });
  try {
    // Geen eigen BEGIN over await: dat houdt de WAL vast terwijl een synchrone
    // duurzame checkpoint op deze eventloop op diezelfde lezer kan wachten.
    // De backup-API bewaakt zelf de samenhang en herstart bij andere writes.
    const fd = fs.openSync(to, 'wx', 0o600); fs.closeSync(fd);
    await backup(source, to);
  } finally { source.close(); }
  const snapshot = new DatabaseSync(to, { timeout: 5000 });
  try {
    const checks = snapshot.prepare('PRAGMA quick_check').all();
    if (checks.length !== 1 || checks[0].quick_check !== 'ok') throw Error('SQLite-back-up is niet integer.');
    // Het resultaat staat volledig in één bestand; geen afhankelijkheid van
    // de levende WAL en geen rowid-wijziging zoals bij VACUUM INTO.
    snapshot.exec('PRAGMA journal_mode=DELETE');
  } finally { snapshot.close(); }
  const fd = fs.openSync(to, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
};
