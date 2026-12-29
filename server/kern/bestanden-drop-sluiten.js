/* One bounded owner command in the existing documentOperations store.
   Reserve durably before effects; retries never select new grants. */
'use strict';
const C = require('./bestanden-drop-contract');
const CAPABILITY = 'documents.drop.relationship.revoke@1';
const allowed = authority => { try { return authority() === true; } catch (_) { return false; } };
module.exports = async function close({ transact, key, input, authority, now }) {
  const { operationId, recipient } = input;
  const id = 'drop-close:' + C.hash([key, operationId]);
  const fingerprint = C.hash([CAPABILITY, key, recipient]);
  const denied = () => C.error(401, 'drop_session', 'Uw sessie is ingetrokken.');
  const conflict = () => C.error(409, 'drop_close_conflict', 'Deze opdrachtcode hoort bij andere inhoud.');
  const locate = all => {
    const board = all['lid:' + key], operation = board?.documentOperations?.[id];
    return { board, operation };
  };
  const valid = operation => operation && operation.fingerprint === fingerprint &&
    operation.dropClose?.actor === key && operation.dropClose.recipient === recipient &&
    operation.dropClose.capability === CAPABILITY && operation.dropClose.policy === C.POLICY &&
    ['RESERVED', 'PAUSED', 'COMPLETED'].includes(operation.dropClose.state) &&
    Array.isArray(operation.dropClose.results) && Array.isArray(operation.dropClose.selected) &&
    (operation.dropClose.state !== 'COMPLETED' || operation.receipt?.ok === true) &&
    operation.dropClose.snapshotDigest === C.hash(operation.dropClose.selected);
  const reserved = await transact(all => {
    if (!allowed(authority)) return denied();
    const { board, operation } = locate(all);
    if (!board) return C.missing();
    if (operation) return valid(operation) ? { ok: true } : conflict();
    const operations = board.documentOperations || {};
    if (Object.keys(operations).length >= 10000)
      return C.error(503, 'receipt_capacity', 'De opslag van operatiebewijzen vraagt onderhoud.');
    const time = now();
    const selected = Object.values(board.dropIntents || {}).filter(r => r.owner === key &&
      r.recipient === recipient && C.supported(r) && C.revocable(r) &&
      ['DRAFT', 'OFFERED', 'COMPLETED'].includes(C.state(r, time, C.source(all, r))))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(r => ({ id: r.id, version: r.version, epoch: r.epoch, digest: r.digest }));
    operations[id] = { fingerprint, receipt: null, dropClose: { actor: key, recipient,
      capability: CAPABILITY, policy: C.POLICY, createdAt: new Date(time).toISOString(),
      selected, snapshotDigest: C.hash(selected), results: [], state: 'RESERVED' } };
    board.documentOperations = operations;
    return { ok: true };
  });
  if (!reserved.ok) return reserved;
  return transact(all => {
    if (!allowed(authority)) return denied();
    const { board, operation } = locate(all);
    if (!valid(operation)) return conflict();
    const command = operation.dropClose;
    if (command.state === 'COMPLETED') return { ...operation.receipt, herhaald: true };
    let paused = false;
    for (const selected of command.selected) {
      if (command.results.some(r => r.id === selected.id)) continue;
      if (!allowed(authority)) { paused = true; break; }
      const grant = board.dropIntents?.[selected.id];
      const matching = grant && grant.owner === key && grant.recipient === recipient && grant.digest === selected.digest;
      const result = { id: selected.id, laag: 'rtg-drop', beforeVersion: selected.version, beforeEpoch: selected.epoch };
      if (!matching) Object.assign(result, { gelukt: false, code: 'SOURCE_CHANGED' });
      else if (grant.revokedAt) Object.assign(result, { gelukt: true, code: 'ALREADY_REVOKED', afterEpoch: grant.epoch });
      else if (grant.version !== selected.version || grant.epoch !== selected.epoch)
        Object.assign(result, { gelukt: false, code: 'REVISION_CHANGED' });
      else {
        grant.revokedAt = new Date(now()).toISOString(); grant.epoch += 1; grant.version += 1;
        Object.assign(result, { gelukt: true, code: 'REVOKED', afterEpoch: grant.epoch });
      }
      command.results.push(result);
    }
    paused = paused || !allowed(authority);
    command.state = paused ? 'PAUSED' : 'COMPLETED';
    const gedaan = structuredClone(command.results), gesloten = gedaan.filter(r => r.gelukt).length;
    operation.receipt = { ok: !paused, ...(paused ? denied() : {}),
      capability: CAPABILITY, commitId: id, partij: 'drop-lid:' + recipient,
      snapshotDigest: command.snapshotDigest, gedaan, gesloten,
      mislukt: gedaan.length - gesloten, resterend: command.selected.length - gedaan.length,
      nietGeraakt: ['Latere aanbiedingen en toestemmingen buiten RTG Drop.'] };
    return structuredClone(operation.receipt);
  });
};
