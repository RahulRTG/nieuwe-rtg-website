/* Closed client projection for the account-owned CONTINUITY pilot.
   Validation is not authorization; every action still goes to its owner. */
(function (w) {
  'use strict';
  var ID = /^[a-f0-9]{64}$/, SID = /^[A-Za-z0-9_-]{12}$/;
  function copy(x) { return x == null ? null : JSON.parse(JSON.stringify(x)); }
  function fields(x, keys) { return x && typeof x === 'object' && !Array.isArray(x) &&
    Object.keys(x).length === keys.length && keys.every(function (k) { return Object.hasOwn(x, k); }); }
  function checkpoint(x, intent) {
    if (!fields(x, ['schemaVersion', 'routeId', 'sourceRevision', 'composition']) || x.schemaVersion !== 1 ||
      x.routeId !== 'workspace.default' || x.sourceRevision !== intent.object.revision) return false;
    var c = x.composition;
    if (!fields(c, ['order', 'hidden', 'active', 'density']) || !['comfortable', 'compact'].includes(c.density)) return false;
    function ids(a) { return Array.isArray(a) && a.length <= 40 && new Set(a).size === a.length &&
      a.every(function (id) { return typeof id === 'string' && id.length <= 80 && /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(id); }); }
    return ids(c.order) && ids(c.hidden) && c.hidden.every(function (id) { return c.order.includes(id); }) &&
      (c.active === null || (c.order.includes(c.active) && !c.hidden.includes(c.active)));
  }
  function intentValid(x) {
    var versions = { DRAFT: 1, OFFERED: 2, ACCEPTED: 3 };
    var state = x && (x.status === 'REVOKED' ? x.epoch === 1 && [2, 3, 4].includes(x.version) :
      x.epoch === 0 && (x.status === 'EXPIRED' ? [1, 2, 3].includes(x.version) : versions[x.status] === x.version));
    return x && x.ok === true && x.protocol === 'rxp/pilot-1' && x.verb === 'CONTINUITY' &&
      x.policy === 'workspace.continuity.pilot@1' && typeof x.intentId === 'string' && ID.test(x.intentId) &&
      typeof x.confirmationDigest === 'string' && ID.test(x.confirmationDigest) &&
      typeof x.sourceSession === 'string' && typeof x.targetSession === 'string' &&
      SID.test(x.sourceSession) && SID.test(x.targetSession) && x.sourceSession !== x.targetSession && state &&
      (!x.receipt || (x.receipt.effect === 'CHECKPOINT_AVAILABLE' && x.receipt.appliedOnDevice === false)) &&
      ['sender', 'recipient'].includes(x.role) && ['DRAFT', 'OFFERED', 'ACCEPTED', 'REVOKED', 'EXPIRED'].includes(x.status) &&
      Number.isSafeInteger(x.version) && x.version > 0 && Number.isSafeInteger(x.epoch) && x.epoch >= 0 &&
      x.object && x.object.type === 'workspace-composition' && Number.isSafeInteger(x.object.revision) &&
      x.object.revision >= 0 && x.routeId === 'workspace.default' && Number.isFinite(Date.parse(x.expiresAt));
  }
  function same(a, b) {
    function meaning(x) { return [x.protocol, x.verb, x.policy, x.intentId, x.confirmationDigest,
      x.sourceSession, x.targetSession, x.object.type, x.object.revision, x.routeId, x.expiresAt]; }
    return JSON.stringify(meaning(a)) === JSON.stringify(meaning(b));
  }
  w.RTGWorkspaceDropSchema = Object.freeze({ ID: ID, copy: copy, fields: fields,
    checkpoint: checkpoint, intentValid: intentValid, same: same });
})(window);
