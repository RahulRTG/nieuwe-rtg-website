'use strict';
/* Een sleutelmap zoals de sleutelceremonie hem achterlaat, met nep-inhoud: genoeg
   voor de hostkeuring (scripts/lib/backup-hostkeuring.js), die naar plek, rechten
   en ID's kijkt en niet naar de cryptografie. De echte ceremonie en de echte
   sleutels bewijst scripts/backupcontainerproef.js in het image. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

function maakBackupsleutels(uit, { nodig = 2, aantal = 3, volgnummer = 1 } = {}) {
  const sleutelmap = path.join(uit, 'sleutelmap'), teken = path.join(uit, 'teken');
  const pakket = path.join(sleutelmap, 'pakketten', 'c'.repeat(64));
  fs.mkdirSync(pakket, { recursive: true });
  fs.mkdirSync(teken, { mode: 0o700 });
  const ids = ['ed25519', 'slhdsa256s'].map(naam => {
    const der = crypto.randomBytes(76);
    fs.writeFileSync(path.join(sleutelmap, 'wortel.' + naam + '.pub'), '-----BEGIN PUBLIC KEY-----\n' + der.toString('base64').replace(/.{64}/g, '$&\n') + '\n-----END PUBLIC KEY-----\n');
    fs.writeFileSync(path.join(sleutelmap, 'sleutelregister.sig.' + naam), 'x');
    return crypto.createHash('sha256').update(der).digest('hex');
  });
  fs.writeFileSync(path.join(sleutelmap, 'sleutelregister'), 'RTG-SLEUTELREGISTER 1\nvolgnummer=' + volgnummer + '\n');
  fs.writeFileSync(path.join(pakket, 'pakket'), 'RTG-SLEUTELPAKKET 1\nnodig=' + nodig + '\naantal=' + aantal + '\n');
  for (const naam of ['ed25519', 'mldsa87']) fs.writeFileSync(path.join(teken, 'teken.' + naam + '.prive.pem'), 'nep\n', { mode: 0o400 });
  return { sleutelmap, teken, live: { RTG_BACKUP_KEYS_HOST_DIR: sleutelmap, RTG_BACKUP_SIGN_HOST_DIR: teken, RTG_BACKUP_ROOT_IDS: ids.join(':') } };
}

module.exports = { maakBackupsleutels };
