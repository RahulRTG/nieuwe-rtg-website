/* DE ACCOUNTS VAN EEN DEMO DIE ECHT WORDT, met de echte accountlaag (server/kern/initdata/demo-accounts.js).

   De demo wordt gezet door dezelfde modules die dat bij het starten doen. Daarna gebeurt wat er in zo'n demo en
   erna kan gebeuren, en dan start het huis voor het echt. De proef met twee hele servers staat in
   test/demo-naar-productie.test.js; hier zijn de gevallen los te zien. */
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-demoaccounts-'));
const DEMO = { NODE_ENV: 'test', RTG_MAGNAAT_TEST: '1' }, ECHT = { NODE_ENV: 'production', RTG_MAGNAAT_TEST: '', RTG_DEMO: '' };
Object.assign(process.env, { RTG_DATA_DIR: TMP, DATABASE_URL: '', PG_URL: '', ...DEMO });
const accounts = require('../server/accounts');
const staat = require('../server/accounts/state');
const eigenaar = require('../server/eigenaar');
const { DEMO_WACHTWOORD, DEMO_TELEFOON, DEMO_EIGENAAR, demoPersoneelswachtwoord } = require('../server/testomgeving');
const { adresVan } = require('../server/kern/staffseed-papieren');
const initdata = require('../server/kern/initdata');
const koppelingen = require('../server/sso/koppelingen'), identiteiten = require('../server/sso/identiteiten');
const scimsleutels = require('../server/scim/sleutels');
const PLOEG = { ...require('../server/kern/staffseed').STAFF_SEED, ...require('../server/kern/staffseed2').STAFF_SEED };
accounts.init();
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const LEDEN = ['nora@rtg.example', adresVan('CONSULTA', PLOEG.CONSULTA[0][0])];
const EIGEN = 'Van-De-Eigenaar-Zelf-1', EIGEN_TELEFOON = '+31687654321';
const kopie = x => JSON.parse(JSON.stringify(x));
const TABELLEN = ['users', 'supplier_staff'];
const leeg = () => { for (const t of TABELLEN) staat.zin('DELETE FROM ' + t).run(); };
const accountstand = () => kopie(TABELLEN.map(t => staat.zin('SELECT * FROM ' + t + ' ORDER BY rowid').all()));
const EIGENZAAK = { code: 'EIGENZAAK', name: 'Eigen Zaak', type: 'restaurant', city: 'Utrecht' };
const nietsZeggen = doe => { const { warn, log } = console, gezegd = []; console.warn = console.log = r => gezegd.push(String(r));
  try { doe(); } finally { Object.assign(console, { warn, log }); } return gezegd.join('\n'); };
/* De voorbeeldwereld zoals elke start haar zaait. */
function zaai() {
  const db = { data: { suppliers: [] } };
  nietsZeggen(() => initdata({ db, save() {}, crypto: require('node:crypto'), sessions: new Map(), tokenHash: x => x, DEMO: true, PERSONAS: {}, GIDS_SEED_TIERS: [],
    webpush: { generateVAPIDKeys: () => ({}), setVapidDetails() {} }, ensureSupplierDefaults() {}, accounts }));
  // de luchthaven, de gemeente en nog vier zet hun eigen wereld neer, met hetzelfde merkteken
  const er = new Set(db.data.suppliers.map(s => s.code));
  return [...db.data.suppliers, ...Object.keys(PLOEG).filter(code => !er.has(code)).map(code => ({ code, geseed: true }))];
}
const VOORBEELDEN = zaai();

/* Een demo op een lege kluis: de eigenaar, het personeel van de voorbeeldzaken en twee leden op dat rooster.
   `adres` is dat van de demo-eigenaar; het echte huis heeft eigenaar.OWNER_EMAIL. */
function demo(omgeving = {}, adres = eigenaar.OWNER_EMAIL) {
  Object.assign(process.env, DEMO, omgeving);
  leeg();
  const zaken = kopie(VOORBEELDEN);
  require('../server/opzet/demopersoneel')({ accounts, DEMO: true, opslag: { leveranciers: () => zaken, netwerk: () => ({}) } });
  const baas = require('../server/opzet/demo-eigenaar')({ accounts, eigenaar: { OWNER_EMAIL: adres }, save() {}, rollenVoor: () => [], zaakVoor: () => null, demoLidInhoud: () => ({}) })();
  const arts = accounts.createUserZaai({ username: 'arts', email: LEDEN[1], password: demoPersoneelswachtwoord(), tier: 'rtg', realName: PLOEG.CONSULTA[0][0], phone: null });
  accounts.setStaffMember(accounts.listStaff('CONSULTA')[0].id, arts.id, arts.tier);
  return { db: { data: { suppliers: [...zaken, EIGENZAAK] } }, baas: baas.id };
}
/* Wat een bezoeker op een account kan achterlaten: passkey, sleutelwoorden, melding op zijn telefoon, herstelcode
   en een tweede factor op zijn eigen toestel. */
function zetIets(db, id) {
  for (const bak of ['webauthn', 'sleutelwoorden', 'herstel2fa', 'pushSubsUser'])
    (db.data[bak] = db.data[bak] || {})[id] = bak === 'pushSubsUser' ? [{ endpoint: 'https://toestel/' + id }] : { van: id };
  accounts.saveMemberState(id, { ...accounts.getMemberState(id), tweefactor: { aan: true, geheim: 'g' + id } });
}
const over = (db, id) => ['webauthn', 'sleutelwoorden', 'herstel2fa', 'pushSubsUser'].filter(b => db.data[b] && db.data[b][id]);
/* Het huis start voor het echt. Geeft terug of er iets te melden viel. */
function start(db, laag = accounts, omgeving = {}) {
  Object.assign(process.env, ECHT, omgeving);
  return nietsZeggen(() => initdata.ruimDemozakenOp({ db, save() {}, accounts: laag, DEMO: false }));
}
const opent = (id, wachtwoord) => accounts.verifyPassword(wachtwoord, accounts.getUserById(id).password_hash);
// een sessie van voor de start hoort ook op de klok ervoor te liggen
const volgendeTel = async () => { for (const toen = Date.now(); Date.now() === toen;) await new Promise(r => setImmediate(r)); };

test('het account uit de demo opent met niets van toen, en een echt lid ernaast merkt er niets van', async () => {
  const { db, baas } = demo(), lid = await accounts.createUser({ email: 'echt@voorbeeld.test', password: 'Goed-Wachtwoord-1', tier: 'rtg', realName: 'Echt Lid', phone: '+31611112222' });
  for (const id of [baas, lid.id]) zetIets(db, id);
  db.data.eigenaarHerstel = { paar: 'van een bezoeker' };
  const sessie = accounts.issueToken(baas), zijnSessie = accounts.issueToken(lid.id), zijnStand = kopie(accounts.getUserById(lid.id));
  assert.equal(accounts.verifyToken(sessie).id, baas);
  assert.equal(accounts.phoneOf(accounts.getUserById(baas)), DEMO_TELEFOON);
  await volgendeTel();

  const gezegd = start(db);
  assert.match(gezegd, /wachtwoord vergeten/); assert.match(gezegd, /deel ze opnieuw uit/); assert.match(gezegd, /2 ledenaccounts/);
  assert.equal(accounts.verifyToken(sessie), null, 'de sessies van toen zijn voorbij');
  assert.equal(await opent(baas, DEMO_WACHTWOORD), false);
  assert.equal(accounts.phoneOf(accounts.getUserById(baas)), null, 'een herstelcode gaat nooit naar een verzonnen nummer');
  assert.deepEqual(over(db, baas), []); assert.equal(accounts.getMemberState(baas).tweefactor, undefined);
  assert.deepEqual(db.data.eigenaarHerstel, {});
  assert.deepEqual(LEDEN.map(a => accounts.findByLogin(a)), [null, null], 'het personeel dat met een ledenaccount op het rooster stond');
  assert.equal(staat.zin('SELECT count(*) n FROM supplier_staff WHERE active = 1').get().n, 0);

  assert.equal(accounts.verifyToken(zijnSessie).id, lid.id);
  assert.deepEqual(kopie(accounts.getUserById(lid.id)), zijnStand);
  assert.equal(over(db, lid.id).length, 4); assert.equal(accounts.getMemberState(lid.id).tweefactor.aan, true);
  assert.deepEqual(db.data.suppliers.map(s => s.code), ['EIGENZAAK']);

  // de eigenaar zet daarna gewoon een eigen wachtwoord, en een volgende start laat alles staan
  await accounts.consumeReset(accounts.createReset(baas), EIGEN); zetIets(db, baas);
  const daarna = accountstand(), bak = kopie(db.data);
  assert.equal(start(db), ''); assert.deepEqual(accountstand(), daarna); assert.deepEqual(kopie(db.data), bak);
  assert.equal(await opent(baas, EIGEN), true);
  assert.equal(accounts.getUserById(baas).tier, 'business', 'de eigenaar van het huis houdt zijn pas');
});

test('wat er later op dat account kwam, kan van een bezoeker zijn: ook dat opent niets', async () => {
  for (const [wat, omgeving, zet] of [
    ['een demo met een eigen wachtwoord, dat daarna nergens meer staat', { DEMO_PASS: 'eigen-demo-1' }, async () => 'eigen-demo-1'],
    ['een wachtwoord en een nummer die iemand er zelf op zette', {}, async id => {
      await accounts.setPassword(id, EIGEN); accounts.setPhone(id, EIGEN_TELEFOON, { vervangenMag: true }); return EIGEN; }]
  ]) {
    const { db, baas } = demo(omgeving); delete process.env.DEMO_PASS;
    const wachtwoord = await zet(baas); zetIets(db, baas);
    const sessie = accounts.issueToken(baas), herstel = accounts.createReset(baas);
    await volgendeTel();
    start(db);
    assert.equal(await opent(baas, wachtwoord), false, wat); assert.equal(accounts.verifyToken(sessie), null, wat);
    assert.equal(accounts.phoneOf(accounts.getUserById(baas)), null, wat + ': de herstelcode gaat naar niemand');
    assert.equal(accounts.getMemberState(baas).tweefactor, undefined, wat); assert.deepEqual(over(db, baas), [], wat);
    assert.ok(!await accounts.consumeReset(herstel, EIGEN), wat + ': ook een herstellink van toen niet');
  }
});

test('een adres uit de demo zegt niets: zonder plek bij een voorbeeldzaak verandert er aan niemand iets', async () => {
  const { db } = demo(); leeg(); // de zaken van de demo staan er nog, maar niemand van toen
  Object.assign(process.env, ECHT);
  const zelf = await accounts.createUser({ username: 'Baas', email: eigenaar.OWNER_EMAIL, password: EIGEN, tier: 'business', realName: 'De Eigenaar', phone: EIGEN_TELEFOON });
  const vreemden = [];
  for (const email of LEDEN) vreemden.push(await accounts.createUser({ email, password: 'Goed-Wachtwoord-1', tier: 'guest', realName: 'Iemand Anders' }));
  accounts.createAccountStaff({ supplierCode: 'EIGENZAAK', name: 'Iemand', role: 'medewerker', func: 'Bar', memberId: vreemden[0].id });
  for (const u of [zelf, ...vreemden]) zetIets(db, u.id);
  db.data.eigenaarHerstel = { paar: 'van de eigenaar' }; db.data.techniek = { eigenaarEmail: 'opvolger@voorbeeld.test', toegang: [vreemden[0].id] };
  koppelingen.zet({ org: 'klant', naam: 'Klant BV', issuer: 'https://idp.klant.test', clientId: 'rtg', domeinen: 'klant.test' });
  const voor = accountstand(), bak = kopie(db.data);
  assert.doesNotMatch(start(db), /eigenaarsaccount/i);
  assert.deepEqual(accountstand(), voor);
  assert.equal(koppelingen.weg('klant').actief, true, 'een bedrijfslogin blijft gewoon aan');
  for (const k of Object.keys(bak)) assert.deepEqual(kopie(db.data[k]), k === 'suppliers' ? [EIGENZAAK] : bak[k], k);
});

test('valt de server halverwege om, dan maakt de volgende start het af', async () => {
  const { db, baas } = demo(), begin = kopie(db.data);
  assert.throws(() => start(db, { ...accounts, deleteUser() { throw new Error('de stroom viel uit'); } }), /stroom/);
  assert.equal(accounts.getUserById(baas).password_hash, 'gesloten', 'de eigenaar gaat altijd als eerste dicht');
  assert.equal(accounts.listStaff('KIKUNOI').length, 0); assert.ok(accounts.findByLogin(LEDEN[0]), 'dit lid staat er nog');
  db.data = begin; // er was nog niets bewaard
  const gezegd = start(db); assert.match(gezegd, /2 ledenaccounts/); assert.match(gezegd, /wachtwoord vergeten/, 'en hij zegt nog steeds wat de eigenaar moet doen');
  assert.deepEqual(LEDEN.map(a => accounts.findByLogin(a)), [null, null]);
});

test('heeft het echte huis een andere eigenaar, dan gaan allebei de accounts dicht en is dat van de demo niets bijzonders meer', async () => {
  const { db, baas } = demo({}, 'demo-eigenaar@voorbeeld.test');
  // in de demo kon iedereen zich met het adres van de latere eigenaar aanmelden, en het adres van de demo-eigenaar verzetten
  const echt = await accounts.createUser({ email: eigenaar.OWNER_EMAIL, password: EIGEN, tier: 'rtg', realName: 'Een Bezoeker', phone: EIGEN_TELEFOON });
  accounts.setEmail(baas, 'bezoeker@voorbeeld.test', { vervangenMag: true });
  db.data.techniek = { eigenaarId: baas, toegang: [] };
  start(db);
  for (const id of [baas, echt.id]) for (const w of [DEMO_WACHTWOORD, EIGEN]) assert.equal(await opent(id, w), false);
  assert.equal(accounts.phoneOf(accounts.getUserById(echt.id)), null);
  const na = accounts.getUserById(baas);
  assert.deepEqual([na.tier, na.verified, db.data.techniek.eigenaarId], ['guest', 'unverified', undefined]);
  assert.equal(accounts.getUserById(echt.id).tier, 'rtg');
});

test('een account met alleen dezelfde naam als de demo-eigenaar blijft zoals het is', async () => {
  const { db, baas } = demo();
  staat.zin('UPDATE users SET username = NULL WHERE id = ?').run(baas);
  const naamgenoot = await accounts.createUser({ username: DEMO_EIGENAAR.username, email: 'naamgenoot@voorbeeld.test', password: EIGEN, tier: 'lifestyle', realName: 'Rahul de Vries' });
  start(db);
  assert.equal(await opent(naamgenoot.id, EIGEN), true); assert.equal(accounts.getUserById(naamgenoot.id).tier, 'lifestyle');
  assert.equal(accounts.getUserById(baas).password_hash, 'gesloten');
});

test('elk recht op het platform dat in de demo is uitgedeeld vervalt, en wat van iemand zelf is blijft', async () => {
  const { db } = demo(), bezoeker = await accounts.createUser({ email: 'bezoeker@voorbeeld.test', password: EIGEN, tier: 'rtg', realName: 'Bezoeker' });
  const sleutel = 'user-' + bezoeker.id, eigenZaak = { rol: 'zaak', code: 'EIGENZAAK' }, sessions = new Map([['h', { role: 'office' }]]);
  Object.assign(db.data, { techniek: { eigenaarEmail: 'bezoeker@voorbeeld.test', eigenaarId: bezoeker.id, toegang: [bezoeker.id], functies: { iets: 'uit' } },
    boardroomToegang: [{ key: sleutel }], balieZetels: [{ key: sleutel }], kantoorUitnodigingen: [{ voorKey: sleutel }], rtgAfdelingen: { 9: { kamers: ['sales'] } },
    accountRollen: { [sleutel]: [{ rol: 'kantoor' }, eigenZaak], 'user-99': [eigenZaak] }, sessions: { h: { role: 'office' } } });
  db.data.suppliers.push({ code: 'RTGHUIS', type: 'rtg' });
  accounts.createAccountStaff({ supplierCode: 'RTGHUIS', name: 'Bezoeker', role: 'manager', func: 'Leiding', memberId: bezoeker.id });
  accounts.createAccountStaff({ supplierCode: 'EIGENZAAK', name: 'Bezoeker', role: 'manager', func: 'Leiding', memberId: bezoeker.id });
  koppelingen.zet({ org: 'bezoek', naam: 'Bezoek BV', issuer: 'https://idp.voorbeeld.test', clientId: 'rtg', domeinen: 'voorbeeld.test' });
  identiteiten.legVast('bezoek', 'iemand', bezoeker.id);
  const { sleutel: provisioning } = scimsleutels.draai('bezoek');
  assert.ok(koppelingen.vindVoorEmail('directie@voorbeeld.test')); assert.equal(scimsleutels.vanSleutel(provisioning), 'bezoek');
  eigenaar.volg(() => db.data.techniek.eigenaarEmail);
  try {
    const eigen = () => eigenaar.isEigenaar(accounts, accounts.getUserById(bezoeker.id));
    assert.equal(eigen(), true, 'in de demo was dit de eigenaar');
    Object.assign(process.env, ECHT); nietsZeggen(() => initdata.ruimDemozakenOp({ db, save() {}, accounts, sessions, DEMO: false }));
    assert.equal(eigen(), false);
  } finally { eigenaar.volg(() => null); }
  const { techniek, boardroomToegang, balieZetels, kantoorUitnodigingen, rtgAfdelingen, accountRollen } = db.data;
  assert.deepEqual(kopie({ techniek, boardroomToegang, balieZetels, kantoorUitnodigingen, rtgAfdelingen, accountRollen, sessies: [db.data.sessions, sessions.size] }),
    { techniek: { toegang: [], functies: { iets: 'uit' } }, boardroomToegang: [], balieZetels: [], kantoorUitnodigingen: [], rtgAfdelingen: {},
      accountRollen: { [sleutel]: [eigenZaak], 'user-99': [eigenZaak] }, sessies: [{}, 0] });
  assert.deepEqual(db.data.suppliers.map(s => s.code), ['EIGENZAAK']);
  assert.equal(koppelingen.vindVoorEmail('directie@voorbeeld.test'), null, 'een bedrijfslogin van toen laat niemand binnen');
  assert.equal(koppelingen.vind('bezoek').actief, false, 'maar hij is na te kijken');
  assert.deepEqual([scimsleutels.vanSleutel(provisioning), identiteiten.identiteitenVan('bezoek').length], [null, 0]);
  assert.deepEqual([accounts.listStaff('RTGHUIS').length, accounts.listStaff('EIGENZAAK').length], [0, 1]);
  assert.equal(await opent(bezoeker.id, EIGEN), true, 'zijn eigen account is gewoon van hem');
});

test('een adres wordt als adres opgezocht, nooit als iemands gebruikersnaam', async () => {
  demo();
  const ander = await accounts.createUser({ username: 'baas@voorbeeld.test', email: 'iemand@voorbeeld.test', password: 'Goed-Wachtwoord-1', tier: 'rtg', realName: 'Iemand' });
  assert.equal(accounts.findByLogin('baas@voorbeeld.test'), null);
  assert.equal(accounts.findByLogin('iemand@voorbeeld.test').id, ander.id);
  assert.equal(accounts.findByLogin('nora').id, accounts.findByLogin(LEDEN[0]).id, 'een gewone gebruikersnaam werkt nog');
});
