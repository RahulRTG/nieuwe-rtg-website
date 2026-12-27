/* De personeelsuitnodiging (workos.personeelsuitnodiging) belooft een
   atomaire claim, en die bestaat alleen in een collectietransactie. Werving en
   supplier maakten elk een eigen instantie met alleen `kern`, en kern draagt
   bewerkCollectie niet: de claim nam stil de niet-transactionele weg. Deze
   toets houdt twee dingen vast:

   1. de instantie die opzet/kernlaag6b.js op de kern zet, loopt door
      bewerkCollectie('staffInvites', ...);
   2. zonder bewerkCollectie weigert de module in productie, in plaats van
      terug te vallen op db.data plus save().

   De race over twee echte instances staat in
   test/personeelsuitnodiging.pg.test.js.

   Draai los: node --test test/personeelsuitnodiging-montage.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

// een los onderdeel dat alles slikt: kernlaag6b bouwt meer dan deze toets nodig heeft
const stub = () => new Proxy(function () {}, { get: (t, k) => k === 'data' ? {} : stub(), apply: () => undefined });

test('de gemonteerde personeelsuitnodiging claimt in de collectietransactie', () => {
  const namen = [];
  const kern = {};
  const hulp = new Proxy({
    bewerkCollectie: (naam, werk) => { namen.push(naam); return werk({}); },
    db: { data: { suppliers: [] } }
  }, { get: (t, k) => k in t ? t[k] : stub() });
  const k = new Proxy(kern, {
    get: (t, p) => p in t ? t[p] : stub(),
    set: (t, p, v) => { t[p] = v; return true; }
  });
  require('../server/opzet/kernlaag6b')(k, hulp);
  const u = kern.personeelsUitnodiging;
  assert.equal(typeof u.verbindCode, 'function');
  assert.deepEqual(u.lijstInvites('ZAAK'), { ok: true, invites: [] });
  assert.deepEqual(namen, ['staffInvites'], 'de lezing liep niet door de collectietransactie');
});

test('zonder collectietransactie weigert de module in productie', () => {
  const kern = {
    accounts: {}, crypto, db: { data: { suppliers: [{ code: 'ZAAK', name: 'De Zaak' }] } },
    save: () => { throw new Error('mag niet: dit is de niet-atomaire weg'); },
    logActivity: () => {}, notifySupplier: () => {}
  };
  const oud = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const u = require('../server/routes/supplier/werving/uitnodiging')({ kern });
    assert.throws(() => u.maakInvite({ code: 'ZAAK' }, { name: 'M' }, { role: 'staff' }),
      /staffInvites vereist bewerkCollectie/);
    assert.equal(kern.db.data.staffInvites, undefined, 'er is toch in db.data geschreven');
  } finally {
    if (oud === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oud;
  }
});

test('registratie claimt bij de gemonteerde eigenaar zonder wervingsrouter of losse kernalias', async () => {
  // Echte kernmontage, uitnodiging en registratiehandler; accounts en de
  // collectietransactie zijn geheugenfixtures, geen PG- of crashbewijs.
  const zaak = { code: 'ZAAK', name: 'De Zaak' };
  const db = { data: { suppliers: [zaak] } };
  const uitnodigingen = {}, toestanden = {}, leden = [], staff = [], transacties = [];
  const accounts = {
    registratieWeigering: () => null,
    findByLogin: email => leden.find(lid => lid.email === email),
    createUser: async velden => {
      const lid = { ...velden, id: leden.length + 1, codename: 'Lid-' + (leden.length + 1) };
      leden.push(lid); return lid;
    },
    issueActionToken: () => 'bevestiging-fixture',
    hashActiebewijs: () => 'bevestigingsbewijs-fixture',
    issueToken: id => 'sessie-' + id,
    realNameOf: lid => lid.realName,
    getMemberState: id => toestanden[id],
    saveMemberState: (id, staat) => { toestanden[id] = staat; },
    legacyStaffPinToegestaan: () => false,
    staffByMember: (code, id) => staff.find(r => r.active && r.supplier_code === code && r.member_id === id),
    createAccountStaff: velden => {
      const rij = { id: staff.length + 1, supplier_code: velden.supplierCode,
        member_id: velden.memberId, name: velden.name, role: velden.role, active: 0 };
      staff.push(rij); return rij;
    },
    getStaffByIdAny: id => staff.find(r => r.id === Number(id)),
    activateStaff: id => { const rij = accounts.getStaffByIdAny(id); rij.active = 1; return rij; },
    deactivateStaff: id => { accounts.getStaffByIdAny(id).active = 0; }
  };
  const kern = { accounts, crypto, db, logActivity() {}, notifySupplier() {} };
  const hulp = new Proxy({ ...kern,
    bewerkCollectie(naam, werk, opties) {
      assert.equal(naam, 'staffInvites');
      assert.deepEqual(opties, { duurzaam: true, verzoekdeelnemers: true });
      transacties.push(naam);
      return werk(uitnodigingen);
    }
  }, { get: (t, p) => p in t ? t[p] : stub() });
  require('../server/opzet/kernlaag6b')(new Proxy(kern, {
    get: (t, p) => p in t ? t[p] : stub(),
    set: (t, p, v, ontvanger) => Reflect.set(t, p, v, ontvanger)
  }), hulp);
  const uitnodiging = kern.personeelsUitnodiging;
  const geldig = await uitnodiging.maakInvite(zaak, { name: 'Manager' },
    { naam: 'Sam', role: 'staff', func: 'Bediening', idem: 'geldig' });
  const verlopen = await uitnodiging.maakInvite(zaak, { name: 'Manager' },
    { naam: 'Robin', role: 'staff', func: 'Keuken', idem: 'verlopen' });
  assert.equal(geldig.ok, true);
  assert.equal(verlopen.ok, true);
  uitnodigingen.ZAAK.find(r => r.id === verlopen.id).toegang.expires_at = '2000-01-01T00:00:00.000Z';

  const routes = {};
  Object.defineProperty(kern, 'wisselCodeIn', {
    get() { throw new Error('registratie mag geen losse routerexport gebruiken'); }
  });
  require('../server/routes/auth/account')({
    app: { post(pad, ...lagen) { routes[pad] = lagen.at(-1); } },
    kern, accounts, crypto, db, auth() {},
    appUrl: () => 'https://rtg.example',
    schoon: waarde => String(waarde || '').trim(), leeftijdVan: () => 30,
    pasAppOk: () => true, memberTemplate: () => ({}),
    mail: { send() {} }, stateFor: sess => ({ key: sess.key }),
    pasAppVan: () => 'rtg', DEV_VELDEN: () => false
  });
  assert.equal(routes['/api/werving/kijk'], undefined);
  assert.equal(routes['/api/werving/verbind'], undefined);
  const voorClaim = transacties.length;
  for (const [label, code, heeftWerk] of [
    ['geldig', '  ' + geldig.kassacode.toLowerCase() + '  ', true],
    ['gebruikt', geldig.kassacode, false],
    ['verlopen', verlopen.kassacode, false],
    ['ongeldig', 'ONBEKEND', false],
    ['ontbrekend', undefined, false]
  ]) {
    const res = { statusCode: 200,
      status(n) { this.statusCode = n; return this; },
      json(body) { this.body = body; return this; } };
    await routes['/api/auth/register']({ body: {
      name: 'Sam', email: label + '@example.test', password: 'montage-fixture',
      geboortedatum: '1996-05-05', ...(code === undefined ? {} : { wervingscode: code })
    } }, res);
    assert.equal(res.statusCode, 200, label + ': ' + JSON.stringify(res.body));
    assert.ok(res.body.token, label + ': account ontbreekt');
    assert.equal(Object.hasOwn(res.body, 'werk'), heeftWerk, label);
    if (heeftWerk) assert.deepEqual(res.body.werk,
      { code: 'ZAAK', bedrijf: 'De Zaak', staffId: 1, role: 'staff' });
  }
  assert.equal(kern.personeelsUitnodiging, uitnodiging, 'de eigenaar is vervangen');
  assert.ok(transacties.length > voorClaim, 'registratie gebruikte de collectietransactie niet');
  assert.equal(db.data.staffInvites, undefined, 'de claim nam de db.data-fallback');
  assert.equal(leden.length, 5);
  assert.equal(staff.length, 1);
  assert.equal(staff[0].active, 1);
  assert.equal(staff[0].member_id, leden[0].id);
  const vast = uitnodigingen.ZAAK.find(r => r.id === geldig.id);
  assert.equal(vast.claim.status, 'voltooid');
  assert.equal(vast.claim.staffId, staff[0].id);
});
