/* Unit-tests voor de accountlaag: pseudonimisering (identiteitskluis),
   wachtwoord-hashing en sessietokens. Geen externe libraries: Node's eigen
   testrunner (node --test) en een tijdelijke datamap via RTG_DATA_DIR, zodat de
   echte data nooit wordt aangeraakt.

   Draai los: node --test test/accounts.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Verse, geisoleerde datamap VOOR de module wordt geladen.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-accounts-'));
process.env.RTG_DATA_DIR = TMP;
process.env.NODE_ENV = 'test';
process.env.RTG_MAGNAAT_TEST = '1';

const accounts = require('../server/accounts');
accounts.init();

test.after(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

test('identiteitskluis: echte naam versleuteld, codenaam operationeel', async () => {
  const u = await accounts.createUser({ email: 'kluis@voorbeeld.test', password: 'geheim12', tier: 'rtg', realName: 'Echte Naam', phone: '+31611112222' });
  // De ruwe databaserij bevat GEEN leesbare naam of e-mail.
  const rij = accounts.getUserById(u.id);
  assert.ok(rij.enc_name && rij.enc_name !== 'Echte Naam', 'naam moet versleuteld staan');
  assert.ok(rij.enc_email && !String(rij.enc_email).includes('kluis@voorbeeld.test'), 'e-mail moet versleuteld staan');
  assert.equal(rij.email_hash && rij.email_hash.length, 64, 'e-mail alleen als sha256-HMAC-hash');
  assert.ok(rij.codename, 'operationele rij draait op codenaam');
  // Maar met de kluissleutel is de echte naam terug te halen.
  assert.equal(accounts.realNameOf(rij), 'Echte Naam');
  assert.equal(accounts.emailOf(rij), 'kluis@voorbeeld.test');
  // Het openbare profiel lekt de echte naam of wachtwoordhash niet.
  const pub = accounts.publicUser(rij);
  assert.equal(pub.password_hash, undefined);
  assert.equal(pub.enc_name, undefined);
});

test('AI-profiel leest geen kluisvelden en behoudt de eigen codenaam en lidmaatschapsdatum', () => {
  const gelezen = [];
  const profiel = require('../server/accounts/profiel')({
    realNameOf: () => { gelezen.push('naam'); return 'Afgeschermde Persoon'; },
    emailOf: () => { gelezen.push('email'); return 'afgeschermd@voorbeeld.test'; },
    phoneOf: () => { gelezen.push('telefoon'); return '+31612345678'; }
  });
  const u = { id: 42, codename: 'Zilveren Valk TEST', created_at: '2026-03-15T12:00:00Z' };
  const { aiSystemPrompt } = require('../server/kern/ai/prompt')({
    accounts: { ...profiel, getUserById: id => id === u.id ? u : null },
    db: { data: {} }, PERSONAS: { rtg: { codename: 'Demo Vos', since: 'demo' } }, AI_TONE: {},
    naamEn: () => 'Nederlands', dagContext: () => ({ zin: '' }),
    stemmingVoor: () => '', geloofRegel: () => '', ledenInhoudVan: () => ({})
  });
  const prompt = aiSystemPrompt('rtg', 'nl', 'user-42');
  assert.match(prompt, /Het lid: Zilveren Valk TEST .*lid sinds maart 2026/);
  assert.doesNotMatch(prompt, /Demo Vos|Afgeschermde Persoon|afgeschermd@|31612345678/);
  assert.deepEqual(gelezen, [], 'ook niet gebruiken en daarna wegfilteren: geen enkele kluislezing');
  assert.deepEqual(profiel.pseudoniemProfiel(u), { codename: u.codename, since: 'maart 2026' });
  assert.equal(profiel.pseudoniemProfiel(null), null);
  assert.equal(typeof accounts.pseudoniemProfiel, 'function', 'de echte accountmodule exporteert dezelfde projectie');
  const volledig = profiel.publicUser(u);
  assert.equal(volledig.full, 'Afgeschermde Persoon', 'het geautoriseerde eigen profiel blijft volledig');
  assert.equal(volledig.email, 'afgeschermd@voorbeeld.test');
  assert.equal(volledig.phone, '+31612345678');
  assert.equal(volledig.since, 'maart 2026');
  assert.equal(volledig.number, 'RTG · 2026 · 1042');
  assert.deepEqual(gelezen, ['naam', 'email', 'telefoon']);
});

test('codenaambotsing wordt vóór invoegen herkozen, ook hoofdletterongevoelig en via sync/seed', async t => {
  const kluis = require('../server/accounts/kluis');
  const namen = ['Botsing ABCD', 'botsing abcd', 'Vrij E001', 'VRIJ e001', 'Vrij E002', 'vrij e002', 'Vrij E003'];
  const getrokken = [];
  t.mock.method(kluis, 'makeCodename', () => { const naam = namen.shift(); assert.ok(naam, 'begrensde fixture uitgeput'); getrokken.push(naam); return naam; });
  const data = n => ({ email: 'codenaam-' + n + '@voorbeeld.test', password: 'geheim123', tier: 'lifestyle', realName: 'Testlid' });
  const a = await accounts.createUser(data(1));
  const b = await accounts.createUser(data(2));
  const c = accounts.createUserSync(data(3));
  const d = accounts.createUserZaai(data(4));
  assert.deepEqual([a, b, c, d].map(u => u.codename), ['Botsing ABCD', 'Vrij E001', 'Vrij E002', 'Vrij E003']);
  assert.equal(new Set([a, b, c, d].map(u => u.codename.toLowerCase())).size, 4);
  assert.equal(getrokken.length, 7, 'alle drie botsingen zijn echt aangeboden');
  for (const u of [a, b, c, d]) assert.equal(accounts.getUserById(u.id).codename, u.codename, 'bevestigde naam staat in de database');
});

test('blijvende codenaambotsing faalt begrensd zonder tweede account of verkeerde bestaande identiteit', async t => {
  const kluis = require('../server/accounts/kluis');
  t.mock.method(kluis, 'makeCodename', () => 'Bezet CAFE');
  const eerste = await accounts.createUser({ email: 'bezet-een@voorbeeld.test', password: 'geheim123', tier: 'rtg' });
  const voor = accounts.count();
  await assert.rejects(accounts.createUser({ email: 'bezet-twee@voorbeeld.test', password: 'geheim123', tier: 'rtg' }),
    e => e.code === 'RTG_CODENAAM_BEZET' && e.status === 503);
  assert.equal(accounts.count(), voor);
  assert.equal(accounts.findByLogin('bezet-twee@voorbeeld.test'), null);
  assert.equal(accounts.getUserById(eerste.id).codename, 'Bezet CAFE');
});

test('wachtwoord: scrypt-verificatie klopt en weigert fout wachtwoord', async () => {
  const u = await accounts.createUser({ email: 'pw@voorbeeld.test', password: 'JuistWachtwoord9', tier: 'rtg', realName: 'Piet' });
  const rij = accounts.getUserById(u.id);
  assert.equal(await accounts.verifyPassword('JuistWachtwoord9', rij.password_hash), true);
  assert.equal(await accounts.verifyPassword('foutwachtwoord', rij.password_hash), false);
  // De hash mag nooit het wachtwoord in leesbare vorm bevatten.
  assert.ok(!String(rij.password_hash).includes('JuistWachtwoord9'));
});

test('e-mail-login vindt het account via de hash, niet via leesbare tekst', async () => {
  const u = await accounts.createUser({ email: 'Zoek.Mij@Voorbeeld.test', password: 'geheim12', tier: 'business', realName: 'Zoeker' });
  // Hoofdletterongevoelig, want de hash normaliseert naar lowercase.
  const gevonden = accounts.findByLogin('zoek.mij@voorbeeld.test');
  assert.ok(gevonden && gevonden.id === u.id);
});

test('sessietoken: geldig token geeft de gebruiker terug, geknoeid token niet', async () => {
  const u = await accounts.createUser({ email: 'tok@voorbeeld.test', password: 'geheim12', tier: 'rtg', realName: 'Tokenlid' });
  const token = accounts.issueToken(u.id);
  const terug = accounts.verifyToken(token);
  assert.ok(terug && terug.id === u.id, 'geldig token geeft de juiste gebruiker');
  assert.equal(accounts.verifyToken(token + 'x'), null, 'geknoeid token wordt geweigerd');
  assert.equal(accounts.verifyToken('onzin'), null);
});

test('actietoken is gebonden aan zijn doel', async () => {
  const u = await accounts.createUser({ email: 'act@voorbeeld.test', password: 'geheim12', tier: 'rtg', realName: 'Actielid' });
  const tok = accounts.issueActionToken(u.id, 'verify-email', 60000);
  const ok = accounts.verifyActionToken(tok, 'verify-email');
  assert.ok(ok && ok.id === u.id);
  // Hetzelfde token voor een ander doel mag niet werken.
  assert.equal(accounts.verifyActionToken(tok, 'reset-password'), null);
});

test('twee gelijktijdig uitgegeven actietokens zijn afzonderlijk intrekbaar', async () => {
  const u = await accounts.createUser({ email: 'actie-uniek@voorbeeld.test', password: 'geheim12', tier: 'rtg', realName: 'Unieke Actie' });
  const echtNu = Date.now;
  let een, twee;
  try {
    Date.now = () => 1900000000000;
    een = accounts.issueActionToken(u.id, 'verify-email', 60000);
    twee = accounts.issueActionToken(u.id, 'verify-email', 60000);
  } finally { Date.now = echtNu; }
  assert.notEqual(een, twee, 'uitgiftes in dezelfde milliseconde mogen geen gedeelde geloofsbrief opleveren');
  /* id.doel.exp.nonce.uitgegeven: de nonce blijft deel vier, en sinds N12 staat
     het uitgiftemoment als vijfde deel erachter (de sessiegrens leest het). */
  const delen = Buffer.from(een.split('.')[0], 'base64url').toString().split('.');
  assert.equal(delen.length, 5);
  assert.ok(delen[3], 'de nonce staat er nog');
  assert.equal(delen[4], '1900000000000', 'het uitgiftemoment komt van dezelfde klok als de vervaltijd');
  assert.ok(accounts.verifyActionToken(een, 'verify-email'));
  assert.ok(accounts.verifyActionToken(twee, 'verify-email'));
  await accounts.trekInActie(een, 'verify-email');
  assert.equal(accounts.verifyActionToken(een, 'verify-email'), null);
  assert.ok(accounts.verifyActionToken(twee, 'verify-email'), 'intrekken van één bewijs mag het andere niet raken');
});

test('pending personeel is onzichtbaar voor iedere login tot expliciete activatie', async () => {
  const pending = await accounts.createStaff({ supplierCode: 'PENDING', name: 'Nog niet actief',
    role: 'manager', func: 'Test', pin: '8642', memberId: 991, memberTier: 'rtg', active: false });
  assert.equal(Number(pending.active), 0);
  assert.equal(accounts.getStaffById(pending.id), null);
  assert.equal(accounts.staffByMember('PENDING', 991), null);
  assert.equal(await accounts.verifyStaffPin(pending.id, '8642'), null);
  assert.equal(accounts.staffPositions(991).length, 0);

  const actief = accounts.activateStaff(pending.id);
  assert.equal(Number(actief.active), 1);
  assert.equal((await accounts.verifyStaffPin(pending.id, '8642')).id, pending.id);
  accounts.deactivateStaff(pending.id);
});

test('productie kan personeelspin niet uitgeven, resetten, verifiëren of koppelen', async () => {
  const lid = await accounts.createUser({ email: 'werk@voorbeeld.test', password: 'werkgeheim',
    tier: 'rtg', realName: 'Werkmens' });
  const oudeStaff = await accounts.createStaff({ supplierCode: 'OUD', name: 'Oude PIN',
    role: 'staff', pin: '8642' });
  const oud = { node: process.env.NODE_ENV, magnaat: process.env.RTG_MAGNAAT_TEST };
  process.env.NODE_ENV = 'production';
  delete process.env.RTG_MAGNAAT_TEST;
  try {
    assert.throws(() => accounts.makePin(), e => e && e.code === 'RTG_STAFF_PIN_GESLOTEN');
    assert.throws(() => accounts.createStaffSync({ supplierCode: 'ECHT', name: 'Fout',
      role: 'staff', pin: '1234' }), e => e && e.code === 'RTG_STAFF_PIN_GESLOTEN');
    await assert.rejects(accounts.createStaff({ supplierCode: 'ECHT', name: 'Fout',
      role: 'staff', pin: '1234' }), e => e && e.code === 'RTG_STAFF_PIN_GESLOTEN');
    assert.equal(await accounts.verifyStaffPin(oudeStaff.id, '8642'), null,
      'zelfs een vroeger geldige rij is in productie geen bearer');
    await assert.rejects(accounts.setStaffPin(oudeStaff.id, '9999'),
      e => e && e.code === 'RTG_STAFF_PIN_GESLOTEN');

    const gebonden = accounts.createAccountStaff({ supplierCode: 'ECHT', name: 'Werkmens',
      role: 'manager', func: 'Eigenaar', memberId: lid.id, memberTier: lid.tier });
    assert.equal(gebonden.member_id, lid.id);
    assert.equal(gebonden.pin_hash, accounts.ACCOUNT_ONLY_HASH);
    assert.equal(await accounts.verifyStaffPin(gebonden.id, '1234'), null);
    assert.throws(() => accounts.createAccountStaff({ supplierCode: 'ECHT', name: 'Niemand',
      role: 'staff' }), e => e && e.code === 'RTG_STAFF_ACCOUNT_REQUIRED');
    assert.throws(() => accounts.createAccountStaff({ supplierCode: 'ECHT', name: 'Spookaccount',
      role: 'staff', memberId: 99999999 }), e => e && e.code === 'RTG_STAFF_ACCOUNT_REQUIRED');
  } finally {
    process.env.NODE_ENV = oud.node;
    process.env.RTG_MAGNAAT_TEST = oud.magnaat;
  }
});
