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
const { DEMO_WACHTWOORD, DEMO_TELEFOON, demoPersoneelswachtwoord } = require('../server/testomgeving');
const { adresVan } = require('../server/kern/staffseed-papieren');
const initdata = require('../server/kern/initdata');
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

/* Een demo op een lege kluis: de eigenaar, het personeel van de voorbeeldzaken en twee leden op dat rooster. */
function demo(omgeving = {}) {
  Object.assign(process.env, DEMO, omgeving);
  leeg();
  const zaken = kopie(VOORBEELDEN);
  require('../server/opzet/demopersoneel')({ accounts, DEMO: true, opslag: { leveranciers: () => zaken, netwerk: () => ({}) } });
  const baas = require('../server/opzet/demo-eigenaar')({ accounts, eigenaar, save() {}, rollenVoor: () => [], zaakVoor: () => null, demoLidInhoud: () => ({}) })();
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

test('het account uit de demo opent met niets van toen, en een echt lid ernaast merkt er niets van', async () => {
  const { db, baas } = demo(), lid = await accounts.createUser({ email: 'echt@voorbeeld.test', password: 'Goed-Wachtwoord-1', tier: 'rtg', realName: 'Echt Lid', phone: '+31611112222' });
  for (const id of [baas, lid.id]) zetIets(db, id);
  db.data.eigenaarHerstel = { paar: 'van een bezoeker' };
  const sessie = accounts.issueToken(baas), zijnSessie = accounts.issueToken(lid.id), zijnStand = kopie(accounts.getUserById(lid.id));
  assert.equal(accounts.verifyToken(sessie).id, baas);
  assert.equal(accounts.phoneOf(accounts.getUserById(baas)), DEMO_TELEFOON);
  await new Promise(r => setTimeout(r, 5));

  const gezegd = start(db);
  assert.match(gezegd, /wachtwoord vergeten/); assert.match(gezegd, /2 ledenaccounts/);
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
});

test('wie na de demo al een eigen wachtwoord zette, houdt dat; alleen wat een ander kan hebben achtergelaten gaat weg', async () => {
  const { db, baas } = demo();
  await accounts.setPassword(baas, EIGEN); accounts.setPhone(baas, EIGEN_TELEFOON, { vervangenMag: true }); zetIets(db, baas);
  const sessie = accounts.issueToken(baas);
  await new Promise(r => setTimeout(r, 5));
  assert.match(start(db), /houdt zijn eigen wachtwoord/);
  assert.equal(await opent(baas, EIGEN), true, 'anders staat hij voor zijn eigen deur');
  assert.equal(accounts.phoneOf(accounts.getUserById(baas)), EIGEN_TELEFOON);
  assert.equal(accounts.getMemberState(baas).tweefactor.aan, true, 'zijn tweede stap hoort bij zijn wachtwoord');
  assert.equal(accounts.verifyToken(sessie), null); assert.deepEqual(over(db, baas), []);
});

test('een demowachtwoord is te herkennen, ook een eigen en ook een van voor het merk in het zout', async () => {
  for (const [zet, omgeving] of [
    [() => {}, { DEMO_PASS: 'eigen-demo-1' }], // de demo liep met een eigen wachtwoord, en dat staat daarna nergens meer
    [id => accounts.setPasswordSync(id, DEMO_WACHTWOORD), {}]
  ]) {
    const { db, baas } = demo(omgeving); delete process.env.DEMO_PASS; zet(baas);
    start(db);
    assert.equal(accounts.getUserById(baas).password_hash, 'gesloten', JSON.stringify(omgeving));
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
  db.data.eigenaarHerstel = { paar: 'van de eigenaar' };
  const voor = accountstand(), bak = kopie(db.data);
  assert.doesNotMatch(start(db), /eigenaarsaccount/i);
  assert.deepEqual(accountstand(), voor);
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

test('heeft het echte huis een andere eigenaar, dan gaat de demo-eigenaar dicht en houdt de echte zijn wachtwoord', async t => {
  const { db, baas } = demo(), ander = 'baas@voorbeeld.test';
  const echt = await accounts.createUser({ email: ander, password: EIGEN, tier: 'business', realName: 'De Baas' });
  eigenaar.zetEigenaarEmail(ander); t.after(() => eigenaar.zetEigenaarEmail(eigenaar.OWNER_EMAIL));
  start(db);
  assert.equal(accounts.getUserById(baas).password_hash, 'gesloten');
  assert.equal(await opent(echt.id, EIGEN), true);
});

test('een adres wordt als adres opgezocht, nooit als iemands gebruikersnaam', async () => {
  demo();
  const ander = await accounts.createUser({ username: 'baas@voorbeeld.test', email: 'iemand@voorbeeld.test', password: 'Goed-Wachtwoord-1', tier: 'rtg', realName: 'Iemand' });
  assert.equal(accounts.findByLogin('baas@voorbeeld.test'), null);
  assert.equal(accounts.findByLogin('iemand@voorbeeld.test').id, ander.id);
  assert.equal(accounts.findByLogin('nora').id, accounts.findByLogin(LEDEN[0]).id, 'een gewone gebruikersnaam werkt nog');
});
