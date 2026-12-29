/* Hercontrole uit echte supplierAuth en staff-sessie-eigenaar, met gecontroleerde
   account-/staffbronnen. Geen HTTP-, database- of betaalbewijs. Bewaakt intrekking,
   wisseling van zaak/mens, managerdegradatie en bestaande expliciete legacygrens. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), maak = require('../server/opzet/leverancierpoort');
const staffSessie = require('../server/accounts/staff-sessie');
function fixture(legacy = false, zonderLidKey = false) {
  const user = { id: 7, actief: 1, sessies_vanaf: 0 };
  const staff = { id: 4, supplier_code: 'AAA', member_id: 7, active: 1, role: 'manager', name: 'Vier' };
  const sess = legacy ? { role: 'supplier', code: 'AAA', manager: true } :
    { role: 'supplier', code: 'AAA', staffId: 4, lid: 7, lidKey: 'user-7', lidInlogOp: 100 };
  if (zonderLidKey) delete sess.lidKey;
  const db = { data: { suppliers: [{ code: 'AAA', type: 'hotel' }, { code: 'BBB', type: 'hotel' }], supplierNotifications: {}, supplierActivity: {} } };
  let current = sess, legacyAan = legacy, magWerken = true, pas = 'business';
  const accounts = {
    legacyStaffPinToegestaan: () => legacyAan,
    getStaffById: id => id === staff.id && staff.active === 1 ? staff : null,
    getUserById: id => id === user.id ? user : null,
    isActief: u => u.actief === 1
  };
  accounts.controleerStaffSessie = s => staffSessie.controleer(accounts, s);
  const kern = { persoonseis: { isGedeeldeInlog: () => false, persoonVanActor: a => a,
    magWerkenHier: () => ({ ok: magWerken }) }, zaakAbonnement: { van: () => ({ pas }) } };
  const poort = maak({ db, save() {}, crypto, rtgKlok: { datum: () => new Date() },
    sessionFor: token => { assert.equal(token, 'proef'); return current; }, DEMO: false, accounts,
    grootSupplierSync: () => null, busGeef: () => ({ publish() {} }), kernGeef: () => kern });
  // Een bestaande capability met een daadwerkelijk beperkter pakket; niet een
  // verzonnen boekingspas. Dezelfde authcallback hercontroleert zijn eigen route.
  const req = { get: () => 'Bearer proef', path: '/api/supplier/command/beleid', method: 'POST' };
  let door = 0;
  poort.supplierAuth(req, { status() { return this; }, json() {} }, () => { door++; });
  assert.equal(door, 1);
  return { req, user, staff, sess, db, accounts, zet: v => { current = v; },
    legacyUit: () => { legacyAan = false; }, werkUit: () => { magWerken = false; },
    pasUit: () => { pas = 'business-lite'; } };
}
test('actuele manager blijft bevoegd en degradatie sluit alleen managerhandeling', () => {
  const f = fixture(); assert.equal(f.req.zaakAuthority({ manager: true }), true);
  f.staff.role = 'staff'; assert.equal(f.req.zaakAuthority({ manager: true }), false);
  assert.equal(f.req.zaakAuthority(), true);
});
test('intrekking van token, werkplek en account sluit een al begonnen handeling', () => {
  for (const wijzig of [f => f.zet(null), f => { f.staff.active = 0; },
    f => { f.user.actief = 0; }, f => { f.user.sessies_vanaf = 101; }]) {
    const f = fixture(); assert.equal(f.req.zaakAuthority(), true); wijzig(f);
    assert.equal(f.req.zaakAuthority(), false);
  }
});
test('zelfde tokenobject mag tijdens wachten niet naar een andere zaak of personeelsplek wisselen', () => {
  const a = fixture(); a.sess.code = 'BBB'; a.staff.supplier_code = 'BBB';
  assert.equal(a.req.zaakAuthority(), false);
  const b = fixture(); b.staff.id = 5; b.sess.staffId = 5;
  assert.equal(b.req.zaakAuthority(), false);
});
test('zonder lidKey blijft het oorspronkelijke lid gebonden bij hergebruik van dezelfde personeelsplek', () => {
  const f = fixture(false, true);
  assert.equal(f.req.zaakAuthority(), true);
  f.user.id = 8; f.staff.member_id = 8; f.sess.lid = 8;
  assert.equal(f.accounts.controleerStaffSessie(f.sess).ok, true, 'de nieuwe binding is op zichzelf geldig');
  assert.equal(f.req.zaakAuthority(), false, 'zij mag de al begonnen opdracht van lid 7 niet overnemen');
});
test('partnerstand, persoonseis en bestaande abonnementspoort worden opnieuw gelezen', () => {
  for (const wijzig of [f => { f.db.data.suppliers[0].partnerStatus = 'geschorst'; },
    f => f.werkUit(), f => f.pasUit()]) {
    const f = fixture(); assert.equal(f.req.zaakAuthority(), true); wijzig(f);
    assert.equal(f.req.zaakAuthority(), false);
  }
});
test('legacy is alleen geldig zolang dezelfde bestaande expliciete uitzondering actief is', () => {
  const f = fixture(true); assert.equal(f.req.zaakAuthority({ manager: true }), true);
  f.legacyUit(); assert.equal(f.req.zaakAuthority({ manager: true }), false);
});
test('gecontroleerde verse kopie met dezelfde identiteit werkt, bodymanager verleent niets', () => {
  const f = fixture(); f.zet(structuredClone(f.sess)); f.req.body = { manager: true, code: 'BBB' };
  assert.equal(f.req.zaakAuthority(), true); f.staff.role = 'staff';
  assert.equal(f.req.zaakAuthority({ manager: true }), false);
});
