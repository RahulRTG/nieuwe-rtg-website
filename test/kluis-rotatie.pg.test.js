/* DE KLUISSLEUTEL ROTEREN OP GEDEELDE ACCOUNTS IN POSTGRESQL.

   Met DATABASE_URL is rtg.db een kopie en wint PostgreSQL bij elke start. Het commando
   herzegelde alleen de kopie en zei "Klaar: de kluis is rond", terwijl na de volgende
   start alles weer op de sleutel lag die juist weg moest (gemeten in december 2026).

   Dit proces is de app in productiestand. Het commando draait ernaast als eigen proces
   met een eigen datamap, zoals op een andere server.

   MUTATIES die zijn gedraaid (LAT.md regel 2) en die elk een toets laten zakken: de
   gedeelde accounts overslaan, na een bladzijde stoppen, de oude waarde uit de UPDATE,
   geen melding aan de andere servers.

   Draait alleen met DATABASE_URL en vraagt een database voor zichzelf: npm run
   test:pg. */
'use strict';
const { test } = require('node:test');
const { verplicht } = require('./infra');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { kind, wachtOp } = require('./lib/opslagsleutel-proef');

const URL = process.env.DATABASE_URL || process.env.PG_URL;
verplicht('pg', !!URL, 'DATABASE_URL ontbreekt; deze proef vereist een echte PostgreSQL');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kluisrotatie-pg-'));
const KLUIS = crypto.randomBytes(32).toString('hex');
Object.assign(process.env, { NODE_ENV: 'production', RTG_DATA_DIR: path.join(TMP, 'app'), RTG_VAULT_RING: '',
  RTG_VAULT_KEY: KLUIS, RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'), RTG_ENV_FILE: '', NODE_NO_WARNINGS: '1' });

const accounts = require('../server/accounts'), S = require('../server/accounts/state');
const gebonden = require('../server/accounts/gebonden'), onderhoud = require('../server/accounts/onderhoud');
const gedeeld = require('../server/accounts/onderhoud-gedeeld');
const { maakPgAccounts } = require('../server/pgaccounts');
const pg = maakPgAccounts({ url: URL });
test.after(async () => { await accounts.flushBijAfsluiten(); await pg.sluit(); fs.rmSync(TMP, { recursive: true, force: true }); });

const beheer = (map, ...args) => kind({ ...process.env, RTG_DATA_DIR: map }, ['scripts/kluisbeheer.js', ...args]).klaar;
const inPg = async id => (await pg.pool.query('SELECT * FROM users WHERE id=$1', [id])).rows[0];
const lidMet = realName => accounts.achtergrondWerk(() => accounts.createUserSync({ email: realName.split(' ')[0].toLowerCase() + '@voorbeeld.test',
  password: 'test-geheim-42', tier: 'rtg', realName, phone: '+31622221234' }));
async function herstart(ring) {
  await accounts.flushBijAfsluiten();
  if (ring) fs.writeFileSync(accounts.RING_FILE, ring);
  accounts.init();
  await accounts.startPostgres();
}

let lid;
test('na --roteer ligt ook PostgreSQL onder de nieuwe sleutel, en dat blijft zo na een start', async () => {
  accounts.init(); await accounts.startPostgres();
  lid = Number((await lidMet('Carla Cohen')).id);
  await accounts.achtergrondWerk(() => accounts.saveMemberState(lid, { taal: 'nl' }));
  // meer dan een bladzijde, met echt verzegelde namen
  const vol = Array.from({ length: 700 }, (_, n) => ({ id: 5000 + n, enc_name: gebonden.zegel('enc_name', 5000 + n, 'Lid ' + (5000 + n)) }));
  await pg.pool.query("INSERT INTO users (id,password_hash,created_at,enc_name) SELECT id,'x','x',enc_name FROM jsonb_to_recordset($1::jsonb) AS t(id bigint, enc_name text)",
    [JSON.stringify(vol)]);

  const elders = path.join(TMP, 'server2');
  const tel = await beheer(elders);
  assert.equal(tel.status, 0, tel.uit + tel.fout);
  assert.match(tel.uit, /nu: +PostgreSQL +701 rijen \| 701 gebonden/);
  const r = await beheer(elders, '--roteer');
  assert.equal(r.status, 0, r.uit + r.fout);
  assert.match(r.uit, /PostgreSQL: 701 rij\(en\) herzegeld/); assert.match(r.uit, /Klaar: de kluis is rond/);
  assert.match(r.uit, /Zet dezelfde ring op elke andere server/);

  // de oorspronkelijke sleutel alleen opent er niets meer
  const alle = (await pg.pool.query('SELECT id, ' + gebonden.KOLOMMEN.join(', ') + ' FROM users')).rows;
  assert.deepEqual(alle.filter(rij => gebonden.lees('enc_name', rij) !== null).map(rij => rij.id), []);
  await herstart(fs.readFileSync(path.join(elders, 'vault.ring')));
  assert.deepEqual((({ rijen, gebonden: g, onleesbaar, oudeSleutel }) => [rijen, g, onleesbaar, oudeSleutel])(onderhoud.stand(S.db)), [701, 701, 0, 0]);
  const u = accounts.findByLogin('carla@voorbeeld.test');
  assert.equal(accounts.realNameOf(u), 'Carla Cohen', 'inloggen op e-mail werkt nog en de naam gaat open');
  assert.deepEqual(accounts.getMemberState(lid), { taal: 'nl' });
  assert.equal(accounts.realNameOf(accounts.getUserById(5699)), 'Lid 5699');
});

test('--migreer naast een draaiende app: die krijgt de nieuwe rij en kan het lid nog wijzigen', async () => {
  // een ring met een nieuwere sleutel, nog zonder dat er iets onder ligt
  const ring = crypto.randomBytes(32).toString('hex') + '\n' + fs.readFileSync(accounts.RING_FILE, 'utf8');
  await herstart(ring);
  assert.equal(onderhoud.stand(S.db).oudeSleutel, 701);
  const elders = path.join(TMP, 'server3');
  fs.mkdirSync(elders); fs.writeFileSync(path.join(elders, 'vault.ring'), ring);
  const r = await beheer(elders, '--migreer');
  assert.equal(r.status, 0, r.uit + r.fout); assert.match(r.uit, /PostgreSQL: 701 rij\(en\) herzegeld/);

  await wachtOp(() => onderhoud.stand(S.db).oudeSleutel === 0);
  await accounts.achtergrondWerk(() => accounts.wijzigMemberState(lid, md => { md.land = 'NL'; return { bewaar: true }; }));
  assert.equal(gebonden.lees('member_state', await inPg(lid)), '{"taal":"nl","land":"NL"}');
});

test('wat een app schrijft tussen het lezen en het herzegelen blijft staan', async () => {
  S.RING = [crypto.randomBytes(32), ...S.RING];
  const vanApp = gebonden.zegel('member_state', lid, '{"taal":"fr"}'), voor = await inPg(lid);
  let keren = 0;
  const kant = { vervangKluis: pg.vervangKluis, pool: { query: async (sql, p) => {
    const uit = await pg.pool.query(sql, p);
    if (/^SELECT id, enc_name/.test(sql) && uit.rows.some(rij => Number(rij.id) === lid) && !keren++)
      await pg.pool.query('UPDATE users SET member_state=$1 WHERE id=$2', [vanApp, lid]);
    return uit;
  } } };
  assert.equal((await gedeeld.migreer(kant)).rijen, 700);
  assert.equal(keren, 1);
  assert.deepEqual(await inPg(lid), { ...voor, member_state: vanApp }, 'de schrijfactie van de app is overschreven');
  assert.equal((await gedeeld.stand(pg)).oudeSleutel, 1, 'de rij telt nog als werk');
  assert.deepEqual([await gedeeld.migreer(pg), (await gedeeld.stand(pg)).oudeSleutel], [{ rijen: 1, kolommen: 3 }, 0]);
  assert.equal(gebonden.lees('member_state', await inPg(lid)), '{"taal":"fr"}');
});

test('is PostgreSQL er niet, dan komt er geen sleutel bij', async () => {
  const map = path.join(TMP, 'server4');
  const r = await kind({ ...process.env, RTG_DATA_DIR: map, DATABASE_URL: 'postgres://rtg@127.0.0.1:1/x' }, ['scripts/kluisbeheer.js', '--roteer']).klaar;
  assert.equal(r.status, 1); assert.match(r.fout, /GESTOPT/);
  assert.ok(!fs.existsSync(path.join(map, 'vault.ring')));
});
