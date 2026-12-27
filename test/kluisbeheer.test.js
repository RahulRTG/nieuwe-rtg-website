/* HET COMMANDO VOOR DE KLUISSLEUTEL (scripts/kluisbeheer.js), zoals een mens het draait.

   De crypto van de rotatie staat in test/kluis-rotatie.test.js en de gedeelde accounts
   in test/kluis-rotatie.pg.test.js. Hier gaat het om de fouten eromheen, want dit
   commando wordt gedraaid tijdens een incident:
   - zonder de sleutel van de app doet het niets, en het zet er ook geen neer. Het
     maakte een verse vault.key en zette twee sleutels in de ring die niets openen;
   - in de container komen de sleutels uit een gemount bestand (RTG_ENV_FILE);
   - staat RTG_VAULT_RING in de omgeving, dan telt een nieuwe vault.ring niet, en dat
     moet er staan voordat de app weer start;
   - wat een app intussen schrijft, blijft staan.

   MUTATIES die zijn gedraaid (LAT.md regel 2) en die elk een toets laten zakken: zonder
   sleutel doorgaan, met een vreemde sleutel doorgaan, de eigenaar van de datamap niet
   controleren, het geheimenbestand niet lezen, zwijgen over RTG_VAULT_RING, de oude
   waarde uit de UPDATE.

   Draai los: node --test test/kluisbeheer.test.js */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const WORTEL = path.join(__dirname, '..');
const KLUIS = crypto.randomBytes(32).toString('hex');
const LID = { email: 'carla@voorbeeld.test', username: 'carla', password: 'geheim12', tier: 'rtg', realName: 'Carla Cohen' };

const draai = (map, args, env) => {
  const r = spawnSync(process.execPath, args, { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, RTG_DATA_DIR: map,
    RTG_SECRET_KEY: '7'.repeat(64), RTG_VAULT_KEY: KLUIS, RTG_VAULT_RING: '', RTG_ENV_FILE: '', DATABASE_URL: '', PG_URL: '', NODE_NO_WARNINGS: '1', ...env } });
  return { status: r.status, tekst: r.stdout + r.stderr, uit: r.stdout };
};
const beheer = (map, env, ...args) => draai(map, ['scripts/kluisbeheer.js', ...args], env);
const naam = (map, env) => draai(map, ['-e', "const a=require('./server/accounts');a.init();console.log(a.realNameOf(a.findByLogin('carla@voorbeeld.test')))"], env).uit.trim();

function metLid(t) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kluisbeheer-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const r = draai(map, ['-e', "const a=require('./server/accounts');a.init();a.createUser(" + JSON.stringify(LID) + ').then(()=>process.exit(0))']);
  assert.equal(r.status, 0, r.tekst);
  return map;
}
const kolommen = map => {
  const db = new DatabaseSync(path.join(map, 'rtg.db'), { readOnly: true });
  try { return db.prepare('SELECT * FROM users ORDER BY id').all(); } finally { db.close(); }
};

test('zonder de sleutel of de gebruiker van de app verandert er niets en komt er geen sleutel bij', t => {
  const map = metLid(t), voor = kolommen(map), lijst = fs.readdirSync(map).sort();
  for (const args of [[], ['--migreer'], ['--roteer']]) {
    const r = beheer(map, { RTG_VAULT_KEY: '' }, ...args);
    assert.equal(r.status, 1, args + ': ' + r.tekst);
    assert.match(r.tekst, /RTG_VAULT_KEY staat niet in deze omgeving en er is geen vault\.key/);
    assert.deepEqual(fs.readdirSync(map).sort(), lijst, args + ': er is een bestand bijgekomen');
  }
  // als root over de datamap van de app kan zij haar eigen database daarna niet meer lezen
  const root = process.getuid() === 0;
  if (root) fs.chownSync(map, 1000, 1000);
  const ander = beheer(map, root ? {} : { RTG_DATA_DIR: '/usr' }, '--roteer');
  if (root) fs.chownSync(map, 0, 0);
  assert.equal(ander.status, 1); assert.match(ander.tekst, /is van gebruiker \d+ en dit draait als \d+/);
  assert.deepEqual(fs.readdirSync(map).sort(), lijst);

  const vreemd = { RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex') };
  for (const args of [['--migreer'], ['--roteer']]) {
    const r = beheer(map, vreemd, ...args);
    assert.equal(r.status, 1); assert.match(r.tekst, /geen enkele rij gaat open.*er is niets veranderd/);
    assert.ok(!fs.existsSync(path.join(map, 'vault.ring')), args + ': de ring van de app heeft er een vreemde sleutel bij');
  }
  const tel = beheer(map, vreemd);
  assert.equal(tel.status, 1); assert.match(tel.uit, /1 onleesbaar/);
  assert.deepEqual(kolommen(map), voor);
  assert.equal(naam(map), 'Carla Cohen');
});

test('in de container komen de sleutels uit het gemounte bestand', t => {
  const map = metLid(t), geheim = path.join(map, 'geheim.env');
  fs.writeFileSync(geheim, '# productie\nRTG_VAULT_KEY="' + KLUIS + '"\n', { mode: 0o600 });
  const r = beheer(map, { RTG_VAULT_KEY: '', RTG_ENV_FILE: geheim }, '--roteer');
  assert.equal(r.status, 0, r.tekst); assert.match(r.uit, /Klaar: de kluis is rond/);
  assert.ok(!fs.existsSync(path.join(map, 'vault.key')), 'er is een eigen sleutel naast gezet');
  assert.equal(naam(map), 'Carla Cohen');
  assert.ok(!r.tekst.includes(KLUIS), 'de uitvoer draagt de sleutel');
});

test('staat RTG_VAULT_RING in de omgeving, dan zegt het commando wat daarin moet voordat de app start', t => {
  const map = metLid(t), ringpad = path.join(map, 'vault.ring');
  const eerste = beheer(map, {}, '--roteer');
  assert.equal(eerste.status, 0, eerste.tekst);
  assert.doesNotMatch(eerste.uit, /RTG_VAULT_RING/, 'zonder die variabele is er niets over te nemen');
  assert.match(eerste.uit, /Bewaar een kopie van .*vault\.ring[\s\S]*Laat RTG_VAULT_KEY zoals hij is/);

  const oudeRing = fs.readFileSync(ringpad, 'utf8').trim().split('\n').join(',');
  const tweede = beheer(map, { RTG_VAULT_RING: oudeRing }, '--roteer');
  assert.equal(tweede.status, 0, tweede.tekst);
  assert.match(tweede.uit, /RTG_VAULT_RING staat in de omgeving en gaat voor het bestand/);
  const opdracht = /^ +(paste -sd, \S+)$/m.exec(tweede.uit);
  assert.ok(opdracht, 'er staat geen opdracht om over te nemen: ' + tweede.uit);

  // wie dat overslaat ziet geen naam meer; met de uitkomst van de opdracht gaat alles open
  assert.notEqual(naam(map, { RTG_VAULT_RING: oudeRing }), 'Carla Cohen');
  const nieuweRing = spawnSync('sh', ['-c', opdracht[1]], { encoding: 'utf8' }).stdout.trim();
  assert.equal(nieuweRing.split(',').length, 3);
  assert.equal(naam(map, { RTG_VAULT_RING: nieuweRing }), 'Carla Cohen');
  for (const k of nieuweRing.split(',')) assert.ok(!tweede.tekst.includes(k), 'de uitvoer draagt een sleutel');
});

test('wat een app schrijft tussen het lezen en het herzegelen blijft staan', t => {
  const map = metLid(t);
  Object.assign(process.env, { RTG_DATA_DIR: map, RTG_VAULT_KEY: KLUIS, RTG_VAULT_RING: '', RTG_SECRET_KEY: '7'.repeat(64) });
  const accounts = require('../server/accounts'), S = require('../server/accounts/state');
  const gebonden = require('../server/accounts/gebonden'), onderhoud = require('../server/accounts/onderhoud');
  accounts.init();
  const id = accounts.findByLogin(LID.email).id;
  accounts.saveMemberState(id, { taal: 'nl' });
  S.RING = [crypto.randomBytes(32), S.VAULT];                // de rij ligt nu onder een oude sleutel

  // een tweede verbinding schrijft direct nadat het commando de rij gelezen heeft
  const app = new DatabaseSync(path.join(map, 'rtg.db')), vanApp = gebonden.zegel('member_state', id, '{"taal":"fr"}');
  t.after(() => app.close());
  let keren = 0;
  const kant = { prepare: sql => {
    const s = S.db.prepare(sql);
    return !/^SELECT \* FROM users WHERE id/.test(sql) ? s : { get: (...a) => {
      const rij = s.get(...a);
      if (!keren++) app.prepare('UPDATE users SET member_state=? WHERE id=?').run(vanApp, id);
      return rij;
    } };
  } };
  assert.deepEqual(onderhoud.migreer(kant), { rijen: 0, kolommen: 0 });
  assert.equal(keren, 1);
  assert.equal(S.db.prepare('SELECT member_state FROM users WHERE id=?').get(id).member_state, vanApp, 'de schrijfactie van de app is overschreven');
  assert.equal(onderhoud.stand(S.db).oudeSleutel, 1, 'de rij telt nog als werk');
  assert.equal(onderhoud.migreer(S.db).rijen, 1);
  assert.deepEqual([onderhoud.stand(S.db).oudeSleutel, accounts.getMemberState(id)], [0, { taal: 'fr' }]);
});
