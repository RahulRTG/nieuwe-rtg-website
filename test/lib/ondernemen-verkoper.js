'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
module.exports = async f => {
  const login = 'workos-' + crypto.randomUUID() + '@example.test', password = 'Test-werkgever-123!';
  const reg = await f.api('/api/auth/register', { name: 'Test ondernemer', email: login, password,
    phone: '0612345678', geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(reg.status, 200, JSON.stringify(reg.body)); const token = reg.body.token;
  const supplier = (await f.api('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  assert.ok(supplier);
  const uitnodiging = await f.api('/api/supplier/staff/invite', { name: 'Test ondernemer', role: 'manager', func: 'Directie' }, supplier);
  assert.equal(uitnodiging.status, 200, JSON.stringify(uitnodiging.body));
  const join = await f.api('/api/supplier/staff/join', { bedrijf: uitnodiging.body.bedrijf,
    kassacode: uitnodiging.body.invite.kassacode, login, password });
  assert.equal(join.status, 200, JSON.stringify(join.body));
  const nieuw = await f.api('/api/onderneming/nieuw', { naam: 'Testbedrijf' }, token);
  const onderneming = nieuw.body.onderneming.id;
  assert.equal((await f.api('/api/onderneming/koppel', { id: onderneming, code: join.body.code }, token)).status, 200);
  const gemaakt = await f.api('/api/concern/entiteit/nieuw', { naam: 'Testbedrijf BV', land: 'NL', rechtsvorm: 'bv' }, token);
  assert.equal(gemaakt.status, 200, JSON.stringify(gemaakt.body)); const entiteit = gemaakt.body.entiteit.id;
  assert.equal((await f.api('/api/concern/entiteit/onderneming', { entiteit, onderneming }, token)).status, 200);
  assert.equal((await f.api('/api/bedrijf/lid/koppel', f.eigenaar.context, token)).status, 200);
  assert.equal((await f.api('/api/bedrijf/werkruimte/entiteit', { ...f.eigenaar.context, entiteitId: entiteit }, token)).status, 200);
  return { token, supplier, entiteit, onderneming, login };
};
