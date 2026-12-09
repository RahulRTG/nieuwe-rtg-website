/* Echte procesuitval nadat het besluit met zijn wisopdracht is gecommit.
   De ouder herstart de gewone server op dezelfde eigen datamap. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const accounts = require('../../server/accounts');
accounts.init();
const S = require('../../server/accounts/state');
const map = path.join(process.env.RTG_DATA_DIR, 'uploads');
fs.mkdirSync(map, { recursive: true });
const wiswerk = require('../../server/verificatie-wiswerk')({ accounts,
  identiteitsmap: require('../../server/identiteitsmap').maakIdentiteitsmap(map) });
(async () => {
  const u = await accounts.createUser({ email: 'wiscrash@voorbeeld.test', password: 'geheim1234', realName: 'Herstelproef', tier: 'rtg' });
  const oud = [u.id + '-100.png', u.id + '-selfie-100.png'];
  for (const naam of oud) fs.writeFileSync(path.join(map, naam), 'oud bewijs ' + naam);
  const md = { geboren: '1990-03-03' };
  const taakId = wiswerk.plan(u.id, md);
  accounts.wijzigVerificatie(u.id, { status: 'rejected', docFilename: null, memberState: md });
  // Een latere upload verandert de status maar niet de reeds vastgelegde wisopdracht.
  const nieuw = u.id + '-200.png', ander = (u.id + 1000) + '-100.png';
  fs.writeFileSync(path.join(map, nieuw), 'nieuw bewijs');
  fs.writeFileSync(path.join(map, ander), 'ander account');
  accounts.setVerification(u.id, 'pending', nieuw);
  S.db.exec('CREATE TRIGGER wis_ack_weigert BEFORE UPDATE OF member_state ON users WHEN NEW.id=' + Number(u.id) +
    " BEGIN SELECT RAISE(ABORT,'wisbevestiging onschrijfbaar'); END");
  process.send({ id: u.id, taakId, oud, nieuw, ander }, () => process.kill(process.pid, 'SIGKILL'));
})().catch(e => { console.error(e); process.exitCode = 1; process.disconnect(); });
