/* HET SUBJECT VAN EEN SSO-KOPPELING STAAT NERGENS LEESBAAR (server/sso/identiteiten.js).

   sso_identiteiten onthoudt welk RTG-account hoort bij wie iemand bij zijn provider
   is. Bij SAML is dat vaak het e-mailadres en bij SCIM altijd, dus naast user_id
   stond daar wie er achter een codenaam zit. Nu staat er een HMAC.

   WAT HIER NIET MAG SNEUVELEN
   1. een inlog of een SCIM-aanmaak laat het subject niet op schijf achter, en de
      volgende inlog komt op hetzelfde account uit;
   2. de zoekwaarde hoort bij een organisatie en bij deze kluis, en is zelf geen
      toegangsbewijs: wie hem als subject aanbiedt, komt niet als die persoon binnen;
   3. een rij van voor deze wijziging wordt gevonden, bij die inlog omgezet en blijft
      een rij;
   4. een vergeten account laat ook in de oude vorm geen verwijzing achter;
   5. een nieuwe kluissleutel verandert niets aan het herkennen;
   6. wie nooit meer inlogt: kluisbeheer telt die rijen, zet ze om en ruimt op.

   De inlog via een echte ondertekende SAML-assertie en een draaiende server staat in
   test/rust-naast.test.js.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
     de zoekwaarde is het subject zelf                       toets 1, 2, 3, 6
     een hash zonder sleutel                                 toets 2
     de organisatie niet in de sleutel                       toets 2
     een aangeboden zoekwaarde telt als subject              toets 2
     de sleutel uit de ring in plaats van S.VAULT            toets 2, 5
     een oude rij niet gevonden                              toets 3, 6
     een oude rij niet omgezet bij de inlog                  toets 3, 6
     de verwijzing naar een vergeten account blijft staan    toets 4
     kluisbeheer telt wel maar zet niet om                   toets 6
     bij twee vormen blijft de oude staan, of wint hij       toets 6
     tellen met LIKE, dat hoofdletters negeert               toets 6

   Draai: node --test test/sso-subject.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const WORTEL = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sso-subject-'));
const ENV = { ...process.env, NODE_ENV: 'test', SMTP_URL: '', DATABASE_URL: '', PG_URL: '',
  RTG_VAULT_KEY: '', RTG_SECRET_KEY: '', RTG_VAULT_RING: '', NODE_NO_WARNINGS: '1' };
const EIGEN = path.join(TMP, 'eigen');
Object.assign(process.env, ENV, { RTG_DATA_DIR: EIGEN });

const accounts = require('../server/accounts');
accounts.init();
const S = require('../server/accounts/state');
const sso = require('../server/sso');
const scim = require('../server/scim');
const koppelingen = require('../server/sso/koppelingen');
test.after(() => { S.db.close(); fs.rmSync(TMP, { recursive: true, force: true }); });

for (const org of ['noord', 'zuid'])
  koppelingen.zet({ org, issuer: 'https://idp.' + org + '.test', clientId: 'c', domeinen: org + '.test' });
const inlog = (org, sub, email) => sso.aanmelden(accounts, koppelingen.vind(org), { sub, email, email_verified: true });
const rijen = org => S.db.prepare('SELECT * FROM sso_identiteiten WHERE org = ? ORDER BY id').all(org);
const oudeRij = (org, subject, userId) => S.db.prepare(`INSERT INTO sso_identiteiten (org, subject, user_id, laatste_inlog, created_at)
  VALUES (?, ?, ?, 'toen', 'toen')`).run(org, subject, Number(userId));
function staatIn(dir, tekst) {
  return fs.readdirSync(dir).filter(f => fs.readFileSync(path.join(dir, f)).includes(tekst));
}
const lid = naam => accounts.createUser({ email: naam + '@elders.test', password: 'geheim12', tier: 'rtg', realName: 'Iemand' });

test('1. inlog en SCIM laten het subject niet op schijf achter, en de volgende inlog herkent het', async () => {
  const adres = 'zilvermeeuw@noord.test';
  const eerst = await inlog('noord', adres, adres);
  assert.equal(eerst.nieuw, true);
  const weer = await inlog('noord', adres, adres);
  assert.deepEqual([weer.nieuw, weer.gekoppeld, weer.user.id], [false, false, eerst.user.id], 'herkend aan het subject zelf');
  assert.equal(rijen('noord').length, 1);
  const via = await scim.maak(accounts, 'noord', { userName: 'scholekster@noord.test' });
  assert.equal(scim.accountsVan(accounts, 'noord').length, 2, 'SCIM ziet beide accounts van de organisatie');
  assert.equal((await inlog('noord', 'nummer-7', 'scholekster@noord.test')).user.id, via.user.id);
  for (const naald of [adres, 'scholekster', 'nummer-7']) assert.deepEqual(staatIn(EIGEN, naald), [], naald);
});

test('2. de zoekwaarde hoort bij organisatie en kluis, en is geen toegangsbewijs', async () => {
  const a = await inlog('noord', 'zelfde', 'een@noord.test'), b = await inlog('zuid', 'zelfde', 'een@zuid.test');
  const zoek = org => rijen(org).find(r => r.user_id === Number((org === 'noord' ? a : b).user.id)).subject;
  assert.notEqual(a.user.id, b.user.id);
  assert.notEqual(zoek('noord'), zoek('zuid'), 'wie beide klanten ziet, kan ze niet aan elkaar leggen');

  const boef = await inlog('noord', zoek('noord'), 'boef@noord.test');
  assert.notEqual(boef.user.id, a.user.id, 'een zoekwaarde uit een back-up opent het account niet');

  const kluis = S.VAULT;
  S.VAULT = crypto.randomBytes(32);
  try { assert.equal(sso.vindIdentiteit('noord', 'zelfde'), null, 'zonder deze kluissleutel is de waarde niet na te rekenen'); }
  finally { S.VAULT = kluis; }
});

test('3. een oude rij wordt gevonden en bij die inlog omgezet', async () => {
  const oud = await lid('oud'), ander = await lid('ander');
  oudeRij('noord', 'grutto@noord.test', oud.id);
  accounts.checkpoint();
  assert.deepEqual(staatIn(EIGEN, 'grutto@noord.test'), ['rtg.db'], 'zo lag het er');
  const r = await inlog('noord', 'grutto@noord.test', 'grutto@noord.test');
  assert.deepEqual([r.user.id, r.nieuw, r.gekoppeld], [oud.id, false, false]);
  const na = rijen('noord').filter(x => x.user_id === Number(oud.id));
  assert.deepEqual(na.map(x => x.created_at), ['toen'], 'dezelfde rij');
  accounts.checkpoint();
  assert.deepEqual(staatIn(EIGEN, 'grutto@noord.test'), [], 'en de oude waarde is uit het bestand');

  // Draaide er tussendoor een vorige versie, dan staan beide vormen er: de zoekwaarde geldt.
  oudeRij('noord', 'grutto@noord.test', ander.id);
  assert.equal((await inlog('noord', 'grutto@noord.test', 'grutto@noord.test')).user.id, oud.id);
});

test('4. een vergeten account laat ook in de oude vorm geen verwijzing achter', async () => {
  const weg = await lid('weg');
  oudeRij('noord', 'kluut@noord.test', weg.id);
  accounts.deleteUser(weg.id);
  const kapot = { ...accounts, createUser: async () => { throw new Error('opslag vol'); } };
  await assert.rejects(sso.aanmelden(kapot, koppelingen.vind('noord'),
    { sub: 'kluut@noord.test', email: 'kluut@noord.test', email_verified: true }), /opslag vol/);
  assert.equal(sso.vindIdentiteit('noord', 'kluut@noord.test'), null);
});

test('5. een nieuwe kluissleutel verandert niets aan het herkennen', async () => {
  const voor = await inlog('zuid', 'tureluur', 'tureluur@zuid.test');
  require('../server/accounts/onderhoud').roteer(S.db, { schrijfRing: accounts.schrijfKluisRing });
  const na = await inlog('zuid', 'tureluur', 'tureluur@zuid.test');
  assert.deepEqual([na.user.id, na.nieuw, na.gekoppeld], [voor.user.id, false, false]);
});

test('6. kluisbeheer telt de oude rijen, zet ze om en ruimt de resten op', () => {
  const dir = path.join(TMP, 'beheer');
  const node = args => { const r = spawnSync(process.execPath, args, { cwd: WORTEL, encoding: 'utf8', timeout: 60000,
    env: { ...ENV, RTG_DATA_DIR: dir } }); return { status: r.status, uit: r.stdout + r.stderr }; };
  const maak = node(['-e', `const a = require('./server/accounts'); a.init();
    const S = require('./server/accounts/state');
    const zet = S.db.prepare("INSERT INTO sso_identiteiten (org, subject, user_id, laatste_inlog, created_at) VALUES ('noord', ?, ?, 'toen', 'toen')");
    S.db.exec('BEGIN'); for (let i = 1; i <= 300; i++) zet.run('rtgsub1:zilvermeeuw' + i + '@noord.test', i); S.db.exec('COMMIT');
    require('./server/sso').legVast('noord', 'rtgsub1:zilvermeeuw300@noord.test', 300);
    zet.run('rtgsub1:zilvermeeuw300@noord.test', 299); a.checkpoint();`]);
  assert.equal(maak.status, 0, maak.uit);
  assert.match(node(['scripts/kluisbeheer.js']).uit, /300 koppeling\(en\) met een provider dragen het subject nog leesbaar/);
  assert.notDeepEqual(staatIn(dir, 'zilvermeeuw'), []);
  const r = node(['scripts/kluisbeheer.js', '--migreer']);
  assert.equal(r.status, 0, r.uit);
  assert.match(r.uit, /300 koppeling\(en\) met een provider op een zoekwaarde gezet/);
  assert.deepEqual(staatIn(dir, 'zilvermeeuw'), []);
  const na = node(['-e', `const a = require('./server/accounts'); a.init(); const sso = require('./server/sso');
    console.log(sso.identiteitenVan('noord').length, [1, 150, 300].map(i => sso.vindIdentiteit('noord', 'rtgsub1:zilvermeeuw' + i + '@noord.test').user_id).join())`]);
  assert.equal(na.uit.trim(), '300 1,150,300');
  assert.doesNotMatch(node(['scripts/kluisbeheer.js']).uit, /provider/, 'een tweede keer is er niets te doen');
});
