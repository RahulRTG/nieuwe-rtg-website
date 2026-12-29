/* Explicit mutual contact through the existing social HTTP owner, synthetic accounts only. */
'use strict';
const assert = require('node:assert/strict');
module.exports = async (base, sender, recipient) => {
  const post = async (path, body, token) => {
    const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
    const data = await r.json(); assert.equal(r.status, 200, JSON.stringify(data)); return data;
  };
  const a = await post('/api/member/connections', {}, sender), b = await post('/api/member/connections', {}, recipient);
  await post('/api/member/connect', { key: b.me }, sender);
  await post('/api/member/connect/respond', { key: a.me, action: 'accept' }, recipient);
};
