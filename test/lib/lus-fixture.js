/* Een draaiende server met een lid, een tweede lid en twee medewerkers op naam die
   allebei een baliezetel hebben. Voor de toetsen van de dwarslussen (lus-*.js). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('../helper');

module.exports = async function lusFixture(naam, env) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lus-' + naam + '-'));
  const ENV = { SMTP_URL: '', RTG_DATA_DIR: map, OFFICE_CODE: 'RTG-OFFICE', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', ...env };
  let srv = await h.startServer({ env: ENV });
  const klaar = async () => { await h.stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); };
  // dezelfde datamap, met bijvoorbeeld de klok verder (RTG_KLOK)
  const herstart = async extra => { await h.stopNet(srv.child); srv = await h.startServer({ env: { ...ENV, ...extra } }); };
  const post = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const ok = async (pad, body, token) => {
    const r = await post(pad, body, token);
    assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body).slice(0, 250));
    return r.body;
  };
  // de manager van een zaak uit de seed
  const manager = async code => {
    const m = (await ok('/api/supplier/roster', { code })).staff.find(x => x.role === 'manager');
    return (await ok('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token;
  };
  let n = 0;
  async function lid(naamLid) {
    const u = String(Date.now() + 7919 * ++n).slice(-8);
    const token = (await ok('/api/auth/register', { name: naamLid, email: 'lus' + u + '@x.nl', phone: '06' + u,
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    const user = (await ok('/api/state', {}, token)).state.user;
    return { token, codenaam: user.codename, email: 'lus' + u + '@x.nl' };
  }
  try {
    const een = await h.kantoorAlsPersoon(srv.base);
    /* De tweede medewerker: eigen account, de kantoorrol, en een zetel van de eigenaar. */
    const mens = await lid('Tweede Medewerker');
    await ok('/api/account/koppel', await h.kantoorKoppelBody(srv.base, mens.token), mens.token);
    const twee = (await ok('/api/account/start', { rol: 'kantoor' }, mens.token)).token;
    const id = (await ok('/api/office/balie/zoek', { codenaam: mens.codenaam }, een)).treffers[0].id;
    await ok('/api/office/balie/zetel', { key: 'user-' + id }, een);
    return { get srv() { return srv; }, get base() { return srv.base; }, map, herstart, post, ok, lid, manager, een, twee, klaar };
  } catch (e) { await klaar(); throw e; }
};
