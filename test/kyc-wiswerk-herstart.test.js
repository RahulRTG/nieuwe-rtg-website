/* Bewijs van herstel na een echte SIGKILL en twee mislukte bevestigingen.
   De gewone server hervat bij opstarten; nieuw bewijs en andere accounts blijven. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { fork } = require('node:child_process');
const { startServer, stopHard, bewaakKind } = require('./helper');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wiscrash-'));
Object.assign(process.env, { RTG_DATA_DIR: tmp, NODE_ENV: 'test', RTG_MAGNAAT_TEST: '1', RTG_AI_UIT: '1' });
delete process.env.DATABASE_URL; delete process.env.PG_URL;

test('wiswerk overleeft crash, twee geweigerde bevestigingen en een nieuwe upload', { timeout: 30000 }, async () => {
  let srv, S;
  try {
    const voorbereid = await new Promise((resolve, reject) => {
      const kind = fork(path.join(__dirname, 'fixtures/kyc-wiswerk-crash.cjs'), [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      bewaakKind(kind);
      let bericht;
      kind.on('message', data => { bericht = data; }); kind.on('error', reject);
      kind.on('exit', (code, signal) => {
        try { assert.equal(signal, 'SIGKILL'); assert.ok(bericht); resolve(bericht); } catch (e) { reject(e); }
      });
    });
    const accounts = require('../server/accounts'); accounts.init(); S = require('../server/accounts/state');
    const { id, taakId, oud, nieuw, ander } = voorbereid, map = path.join(tmp, 'uploads');
    const taak = () => accounts.getMemberState(id)?.verificatieWiswerk;
    assert.equal(taak().id, taakId);
    for (const naam of oud) assert.ok(fs.existsSync(path.join(map, naam)), 'commit alleen wist nog niets');
    for (let poging = 0; poging < 2; poging++) {
      srv = await startServer({ stderr: 'pipe', env: { RTG_DATA_DIR: tmp, RTG_STORE: 'json', SMTP_URL: '' } });
      bewaakKind(srv.child);
      await new Promise((resolve, reject) => {
        let regels = '';
        const timer = setTimeout(() => reject(new Error('geen mislukte wisbevestiging waargenomen')), 5000);
        srv.child.stderr.on('data', data => {
          regels += data;
          if (/\[KYC-wiswerk\] opdracht wacht op herstel:/.test(regels)) { clearTimeout(timer); resolve(); }
        });
      });
      assert.equal(taak().id, taakId, 'ook na mislukte retry blijft de duurzame opdracht staan');
      for (const naam of oud) assert.equal(fs.existsSync(path.join(map, naam)), false);
      assert.equal(fs.readFileSync(path.join(map, nieuw), 'utf8'), 'nieuw bewijs');
      assert.equal(fs.readFileSync(path.join(map, ander), 'utf8'), 'ander account');
      assert.equal(accounts.getUserById(id).id_doc, nieuw);
      assert.equal(accounts.getUserById(id).verified, 'pending');
      await stopHard(srv.child); srv = null;
    }
    S.db.exec('DROP TRIGGER wis_ack_weigert');
    srv = await startServer({ env: { RTG_DATA_DIR: tmp, RTG_STORE: 'json', SMTP_URL: '' } });
    const einde = Date.now() + 5000;
    while (taak() && Date.now() < einde) await new Promise(r => setTimeout(r, 20));
    assert.equal(taak(), undefined, 'na werkelijk herstel wordt de opdracht afgemeld');
    assert.equal(fs.readFileSync(path.join(map, nieuw), 'utf8'), 'nieuw bewijs');
    assert.equal(fs.readFileSync(path.join(map, ander), 'utf8'), 'ander account');
  } finally {
    if (srv) await stopHard(srv.child);
    if (S) S.db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
