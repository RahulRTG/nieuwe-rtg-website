/* The existing account commit validates a read without publishing a write.
   PostgreSQL locks/rollback are covered by workspace-continuity-storage.pg. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const commit = require('../server/pgaccounts-commit')({ userCols: ['id', 'member_state', 'actief'],
  staffCols: ['id'], waarde: (r, c) => r[c], kanaal: 'test', bron: 'test' });
const basis = { id: 1, member_state: '{"epoch":1}', actief: 1 };
function client(row = basis) {
  const queries = [];
  return { queries, query: async sql => { queries.push(sql); return { rows: /FROM users/.test(sql) ? [row] : [] }; } };
}
const reading = (na = basis) => ({ tabel: 'users', id: 1, basis, na, alleenLezen: true });
test('current account read locks and validates without UPDATE or NOTIFY', async () => {
  const c = client(); const result = await commit(c, [reading()]);
  assert.equal(result.geschreven, 0);
  assert.equal(c.queries.length, 2);
  assert.match(c.queries[0], /pg_advisory_xact_lock/);
  assert.match(c.queries[1], /FOR UPDATE/);
});
test('stale read fails even when there is no account mutation', async () => {
  const c = client({ ...basis, member_state: '{"epoch":2}' });
  await assert.rejects(commit(c, [reading()]), { code: 'PG_REQUEST_CONFLICT' });
  assert.equal(c.queries.length, 2);
});
test('a read declaration cannot silently discard a proposed mutation', async () => {
  const c = client();
  await assert.rejects(commit(c, [reading({ ...basis, actief: 0 })]), /mag geen wijziging bevatten/);
  assert.equal(c.queries.length, 2);
});
