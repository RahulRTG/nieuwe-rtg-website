/* Expliciete historische betaalrechten voor regressieproeven. Geen registratie-
   bypass in productie: deze helper gebruikt accounts in een test-tempdirectory.
   Gebruik gewone HTTP-registratie wanneer juist nieuwe inschrijving wordt getest. */
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
module.exports = function historischAccount(dir, invoer, { encKey = process.env.RTG_ENC_KEY || '' } = {}) {
  const echt = fs.realpathSync(dir), tijdelijk = fs.realpathSync(os.tmpdir());
  assert.ok(echt.startsWith(tijdelijk + path.sep) && path.basename(echt).startsWith('rtg-'),
    'alleen een expliciete RTG-testmap onder os.tmpdir');
  assert.equal(typeof encKey, 'string', 'de fixture en haar server gebruiken dezelfde expliciete encryptieconfiguratie');
  const code = `
    const fs = require('node:fs');
    const x = JSON.parse(fs.readFileSync(0, 'utf8'));
    const bron = require('./server/db/sqlite-bron');
    try {
      if (bron.onderzoek().vers) {
        // De normale eigenaar commit en herleest zijn seed, vóór accounts.init
        // de map gebruikt. Geen eigen seed of lege store als toelatingsbewijs.
        const opslag = require('./server/db');
        opslag.load();
        if (!opslag.checkpointSqlite()) throw new Error('De verse hoofdopslag is niet gecheckpoint.');
      } else {
        // Bestaande fixtures uitsluitend lezen: load kan een oud schema
        // migreren. Deze helper is geen herstel- of migratiegereedschap.
        const { DatabaseSync } = require('node:sqlite');
        const kluis = require('./server/kluis');
        const kv = new DatabaseSync(bron.bestand, { readOnly: true });
        try {
          kv.exec('BEGIN');
          const gezond = kv.prepare('PRAGMA quick_check').all();
          if (gezond.length !== 1 || gezond[0].quick_check !== 'ok') throw new Error('De hoofdopslag is beschadigd.');
          const schema = new Set(kv.prepare('SELECT name FROM sqlite_master').all().map(r => r.name));
          for (const naam of ['kv', 'meta', 'idx_kv_ver', 'audit_meta', 'audit_rij',
            'audit_geen_kv_insert', 'audit_geen_kv_update'])
            if (!schema.has(naam)) throw new Error('Onvolledige native hoofdopslag: ' + naam);
          const versie = kv.prepare("SELECT v FROM meta WHERE k='ver'").get();
          if (!Number.isSafeInteger(versie?.v) || versie.v < 0) throw new Error('Ongeldige opslagversie.');
          const rijen = kv.prepare('SELECT key,val,ver,deleted FROM kv').all();
          const audits = kv.prepare('SELECT naam,versie,epoch,kop,totaal,extra FROM audit_meta').all();
          if (!rijen.length && !audits.length) throw new Error('De hoofdopslag bevat geen bevestigde bron.');
          for (const r of rijen) {
            if (!Number.isSafeInteger(r.ver) || r.ver < 0 || ![0, 1].includes(r.deleted))
              throw new Error('Ongeldige collectieversie of grafsteen.');
            if (!r.deleted) JSON.parse(kluis.ontsleutel(r.val));
          }
          const namen = new Set(audits.map(r => r.naam));
          for (const r of audits) {
            require('./server/db/audit-vorm').eis(r.naam);
            if ([r.versie, r.epoch, r.kop, r.totaal].some(n => !Number.isSafeInteger(n) || n < 0))
              throw new Error('Ongeldige auditmetadata.');
            JSON.parse(kluis.ontsleutel(r.extra));
          }
          for (const r of kv.prepare('SELECT naam,nr,waarde FROM audit_rij').all()) {
            if (!namen.has(r.naam) || !Number.isSafeInteger(r.nr) || r.nr < 1)
              throw new Error('Onvolledige auditbron.');
            JSON.parse(kluis.ontsleutel(r.waarde));
          }
        } finally { kv.close(); }
      }
    } catch (e) { throw bron.fout(e); }
    const accounts = require('./server/accounts');
    accounts.init();
    const u = accounts.createUserSync({ email: x.email, realName: x.name || 'Historisch lid',
      tier: x.tier || 'rtg', password: x.password || 'geheim123', phone: x.phone || null });
    accounts.saveMemberState(u.id, { geboren: '1990-01-01', invoices: [], trip: null,
      creatorCredit: 0, creatorLikes: 0, ...(x.memberState || {}) });
    accounts.checkpoint();
    process.stdout.write('ACCOUNT=' + JSON.stringify({ id: u.id, tier: u.tier }) + '\\n');
  `;
  const r = spawnSync(process.execPath, ['-e', code], {
    cwd: path.join(__dirname, '../..'), input: JSON.stringify(invoer),
    encoding: 'utf8', timeout: 30000,
    env: { ...process.env, RTG_DATA_DIR: echt, NODE_ENV: 'test', RTG_STORE: 'sqlite',
      DATABASE_URL: '', PG_URL: '', RTG_MAGNAAT_TEST: '1', RTG_KLOK: '', RTG_ENC_KEY: encKey }
  });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const regel = r.stdout.split('\n').find(s => s.startsWith('ACCOUNT='));
  assert.ok(regel, r.stdout);
  return JSON.parse(regel.slice(8));
};
