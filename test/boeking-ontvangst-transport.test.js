/* Echte HTTP, drie transportcaches en bestaande leden-/staffpoort. Sessies en
   eindhandler zijn gecontroleerde bronnen; dit bewijst geen geld- of opslagstap. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), web = require('../server/web');
const paden = ['/api/booking/pay', '/api/annuleer', '/api/supplier/booking/status'];
async function fixture(pad, header, doe) {
  let actief = true, versie = 1, bezoeken = 0;
  const app = web(); app.use(web.json());
  app.use(require('../server/lib/idem-poort')());
  app.use(require('../server/lib/dubbeltik').maakDubbeltik({}).middleware());
  app.use(require('../server/middleware/idempotentie')());
  const sess = { key: 'user-7', tier: 'rtg', account: { id: 7, codename: 'Zeven' } };
  const auth = require('../server/opzet/lid-auth')({ DEMO: false, PERSONAS: {},
    resolveSession: token => actief && token === 'proef' ? sess : null,
    lidBoardUit: () => false, lidPadFunctie: p => p, contractStandVoor: () => null,
    bezitsbewijs: { zwaarPad: () => false }, dirTouch() {} });
  const user = { id: 7, actief: 1, sessies_vanaf: 0 };
  const staff = { id: 4, supplier_code: 'AAA', member_id: 7, active: 1, role: 'manager', name: 'Vier' };
  const staffSess = { role: 'supplier', code: 'AAA', staffId: 4, lid: 7, lidKey: 'user-7', lidInlogOp: 100 };
  const accounts = { getStaffById: id => id === 4 ? staff : null,
    getUserById: id => id === 7 ? user : null, isActief: u => u.actief === 1 };
  accounts.controleerStaffSessie = s => require('../server/accounts/staff-sessie').controleer(accounts, s);
  const kern = { persoonseis: { isGedeeldeInlog: () => false, persoonVanActor: a => a,
    magWerkenHier: () => ({ ok: true }) }, zaakAbonnement: { van: () => ({ pas: 'business' }) } };
  const { supplierAuth } = require('../server/opzet/leverancierpoort')({
    db: { data: { suppliers: [{ code: 'AAA', type: 'hotel' }], supplierNotifications: {}, supplierActivity: {} } },
    save() {}, crypto, rtgKlok: { datum: () => new Date() }, DEMO: false, accounts,
    sessionFor: token => actief && token === 'proef' ? staffSess : null,
    grootSupplierSync: () => null, busGeef: () => ({ publish() {} }), kernGeef: () => kern });
  app.post(pad, pad.startsWith('/api/supplier/') ? supplierAuth : auth, (req, res) => {
    bezoeken++;
    const mag = req.zaakAuthority ? req.zaakAuthority() : req.lidAuthority(pad);
    if (!mag) return res.status(403).json({ error: 'Geen actueel gezag' });
    if (req.body.ref !== 'eigen') return res.status(409).json({ error: 'Andere referentie' });
    return res.json({ ok: true, versie });
  });
  const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
  const post = async (ref = 'eigen') => {
    const r = await fetch('http://127.0.0.1:' + server.address().port + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer proef',
        ...(header ? { 'Idempotency-Key': 'boek-proef-001' } : {}) },
      body: JSON.stringify({ ref, idem: 'boek-proef-001' }) });
    return { status: r.status, data: await r.json() };
  };
  try { await doe({ post, bezoeken: () => bezoeken, wijzig: () => { versie++; }, intrek: () => { actief = false; } }); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
for (const pad of paden) for (const header of [false, true]) {
  test(pad + ': actuele herhaling en ingetrokken toegang, header=' + header, () => fixture(pad, header, async f => {
    assert.deepEqual(await f.post(), { status: 200, data: { ok: true, versie: 1 } });
    f.wijzig();
    assert.deepEqual(await f.post(), { status: 200, data: { ok: true, versie: 2 } });
    assert.equal((await f.post('ander')).status, 409);
    f.intrek(); assert.equal((await f.post()).status, 401);
    assert.equal(f.bezoeken(), 3, 'laatste verzoek geweigerd door echte auth, niet oud succes uit de cache');
  }));
}
test('naastgelegen paden behouden de generieke transportbescherming', async () => {
  for (const pad of paden) {
    const match = require('../server/lib/ontvangst-operatiepad');
    assert.equal(match(pad.toUpperCase() + '/'), true);
    assert.equal(match(pad + '-extra'), false); assert.equal(match(pad + '/extra'), false);
    await fixture(pad + '-extra', true, async f => {
      assert.equal((await f.post()).data.versie, 1);
      f.wijzig(); assert.equal((await f.post()).data.versie, 1);
      assert.equal(f.bezoeken(), 1);
    });
  }
});
