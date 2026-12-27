/* Operator-only recovery primitive. No HTTP route and no release operation.
   All writers must be stopped before managed restore/review. A seal prevents
   old claims from reviving; it is NOT evidence of absence of business effects. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { DATA_DIR } = require('../../../db/opslag');
const { canonical, intact } = require('./contract');
const fail = message => { throw Object.assign(new Error(message), { status: 409 }); };
function marker() {
  const dir = path.join(DATA_DIR, '.eap-restore-block');
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail('Ongeldige herstelblokkade.');
  const fd = fs.openSync(path.join(dir, 'restore-id'), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const file = fs.fstatSync(fd);
    if (!file.isFile() || file.size < 1 || file.size > 256) fail('Ongeldig herstelkenmerk.');
    const id = fs.readFileSync(fd, 'utf8').trim();
    if (!id) fail('Herstelkenmerk ontbreekt.');
    return { id, device: stat.dev, inode: stat.ino, createdAt: stat.birthtimeMs };
  } finally { fs.closeSync(fd); }
}
const hash = value => crypto.createHash('sha256').update(canonical(value)).digest('hex');
module.exports = ({ bewerkCollectie, now = Date.now }) => {
  const tx = work => bewerkCollectie({ edgeExecutions: 'kaart' }, all => work(all.edgeExecutions), { duurzaam: true });
  function report(records, restore) {
    const entries = Object.entries(records).sort(([a],[b]) => a.localeCompare(b));
    for (const [id,r] of entries) { intact(r); if (id !== r.id) fail('Uitvoeringsidentiteit wijkt af.'); }
    return {
      restoreId: restore.id, fingerprint: hash({ restore, entries }), releaseAllowed: false,
      operations: entries.map(([id,r]) => ({ id, binding:r.binding, action: r.action, version: r.version,
        state: r.state, resultDigest:r.result?hash(r.result):null, held: !!r.executionHold, sealed: r.restoreReview?.restoreId === restore.id,
        outcome: 'requires-domain-review' }))
    };
  }
  async function inspect() {
    const restore = marker();
    return tx(records => {
      if (canonical(marker()) !== canonical(restore)) fail('Herstelblokkade gewijzigd.');
      return report(records, restore);
    });
  }
  async function seal(fingerprint, operator) {
    if (typeof operator !== 'string' || !operator.trim() || operator.length > 120)
      fail('Een gecontroleerde operatorreferentie is vereist.');
    const restore = marker();
    return tx(records => {
      if (canonical(marker()) !== canonical(restore)) fail('Herstelblokkade gewijzigd.');
      const before = report(records, restore);
      if (typeof fingerprint !== 'string' || before.fingerprint !== fingerprint)
        fail('Hersteloverzicht is gewijzigd; beoordeel de actuele stand.');
      const at = now();
      if (!Number.isSafeInteger(at) || Object.values(records).some(r => at < r.updatedAt))
        fail('Herstelklok is niet consistent.');
      for (const r of Object.values(records)) {
        if (!r.executionHold) r.executionHold = { at, reason: 'restored-snapshot' };
        if (!r.restoreReview || r.restoreReview.restoreId !== restore.id)
          r.restoreReview = { restoreId: restore.id, at, operator, reviewedFingerprint: fingerprint };
      }
      // Re-read before commit; operational writer exclusion remains mandatory.
      if (canonical(marker()) !== canonical(restore)) fail('Herstelblokkade gewijzigd.');
      return report(records, restore);
    });
  }
  return Object.freeze({ inspect, seal });
};
