'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const { kantoorAlsPersoon } = require('../helper');
// Alleen geïsoleerde testdata: de bestaande bank- en concernpoorten openen de
// rekening; geen afstemmingen, facturen of bankboekingen rechtstreeks seeden.
module.exports = async (f, v) => {
  const kantoor = await kantoorAlsPersoon(f.base, 'RTG-OFFICE'); assert.ok(kantoor);
  const me = (await f.api('/api/auth/me', {}, v.token)).body;
  assert.equal((await f.api('/api/concern/entiteit/registratie', { entiteit: v.entiteit, nummer: '12345678', register: 'KvK', bronSoort: 'mens' }, v.token)).status, 200);
  assert.equal((await f.api('/api/concern/feit/zet', { entiteit: v.entiteit, soort: 'bestuurder', waarde: 'directeur', sleutel: me.user.codename,
    bronSoort: 'mens', extra: { bevoegd: 'alleen' } }, v.token)).status, 200);
  assert.equal((await f.api('/api/office/bank/entiteitrekening/zet', { open: true }, kantoor)).status, 200);
  const open = await f.api('/api/concern/rekening/open', { entiteit: v.entiteit }, v.token);
  assert.equal(open.status, 200, JSON.stringify(open.body)); const rekening = open.body.rekening;
  f.betaaldTestaccount(v.login);
  assert.equal((await f.api('/api/office/bank/leden', { aan: true, naam: 'boardroom' }, kantoor)).status, 200);
  assert.equal((await f.api('/api/bank/akkoord', {}, v.token)).status, 200);
  const prive = await f.api('/api/bank/rekening/open', { soort: 'betaal', idem: crypto.randomUUID() }, v.token);
  assert.equal(prive.status, 200, JSON.stringify(prive.body));
  const stort = await f.api('/api/bank/storten', { iban: prive.body.rekening.iban, centen: 100000, idem: crypto.randomUUID() }, v.token);
  assert.equal(stort.status, 200, JSON.stringify(stort.body));
  const ontvangst = async centen => {
    const r = await f.api('/api/bank/overboek', { vanIban: prive.body.rekening.iban, naarIban: rekening.iban, centen, oms: 'Klantontvangst', idem: crypto.randomUUID() }, v.token);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return r.body;
  };
  return { rekening, ontvangst, prive: prive.body.rekening };
};
