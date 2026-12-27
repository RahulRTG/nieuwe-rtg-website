/* Mensen die bij een zaak komen en weer gaan, langs de gewone routes van een draaiende
   server: een lid met een eigen account, een uitnodiging van de zaak, en weggehaald
   worden uit het personeelsregister. `f` is de server uit ./ondernemen.js. */
'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const WACHTWOORD = 'Test-werkgever-123!';

async function account(f, naam) {
  const login = 'oud-' + crypto.randomUUID() + '@example.test';
  const r = await f.api('/api/auth/register', { name: naam, email: login, password: WACHTWOORD,
    phone: '0612345678', geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { naam, login, token: r.body.token };
}
/* Uitgenodigd en aangenomen: `rol` is manager of staff. */
async function wordBeheerder(f, zaakToken, a, rol = 'manager') {
  /* Een eigen functienaam per keer: dezelfde uitnodiging twee keer kort na elkaar geeft de server niet uit. */
  const u = await f.api('/api/supplier/staff/invite', { name: a.naam, role: rol, func: 'Directie ' + crypto.randomUUID().slice(0, 8) }, zaakToken);
  assert.equal(u.status, 200, JSON.stringify(u.body));
  const j = await f.api('/api/supplier/staff/join', { bedrijf: u.body.bedrijf, kassacode: u.body.invite.kassacode, login: a.login, password: WACHTWOORD });
  assert.equal(j.status, 200, JSON.stringify(j.body));
}
async function haalWeg(f, code, zaakToken, naam) {
  const rij = (await f.api('/api/supplier/roster', { code })).body.staff.find(x => x.name === naam);
  assert.ok(rij, naam + ' staat in het personeelsregister');
  assert.equal((await f.api('/api/supplier/staff/remove', { staffId: rij.id }, zaakToken)).status, 200);
}
module.exports = { WACHTWOORD, account, wordBeheerder, haalWeg };
