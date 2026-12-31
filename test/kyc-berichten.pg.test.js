/* Echte kantoorroute, accounts, PostgreSQL, mail-outbox en versleutelde push
   over loopback. Een uitgestelde PostgreSQL-trigger weigert pas op COMMIT.
   Alleen de push-subscription is een opslagfixture: de publieke SSRF-poort
   blijft terecht een loopback-endpoint weigeren. Geen echte ontvangers. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const crypto = require('node:crypto'), http = require('node:http');
const { startServer, stopNet } = require('./helper');
const { Pool } = require('../server/pgwire');
const webpush = require('../server/webpush');
const bron = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!bron, 'KYC-berichtgrens vereist echte PostgreSQL');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=';
const wacht = ms => new Promise(r => setTimeout(r, ms));

test('een geweigerd kantoorbesluit bereikt geen push-ontvanger of mail-outbox', { timeout: 180000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(bron);
  const pool = new Pool({ connectionString: iso.url, max: 2 });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kycbericht-'));
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  const auth = crypto.randomBytes(16), ontvangen = [];
  const push = http.createServer((req, res) => {
    const delen = [];
    req.on('data', b => delen.push(b));
    req.on('end', () => {
      try {
        const body = JSON.parse(webpush.decrypt(Buffer.concat(delen), ua.getPrivateKey(), auth).toString());
        ontvangen.push({ pad: req.url, body, encoding: req.headers['content-encoding'] });
        res.writeHead(201); res.end();
      } catch (e) { ontvangen.push({ fout: e.message }); res.writeHead(400); res.end(); }
    });
  });
  await new Promise(r => push.listen(0, '127.0.0.1', r));
  let srv;
  const env = { DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres',
    APP_URL: 'http://127.0.0.1',
    RTG_DATA_DIR: tmp, RTG_ENC_KEY: '', RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'),
    RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'), RTG_PUSH_UIT: '0', SMTP_URL: '', MAIL_DIRECT: '',
    RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1' };
  const start = async () => { srv = await startServer({ env,
    script: path.join(__dirname, 'fixtures/kyc-productiecommit.cjs') }); };
  const stop = async () => { if (srv) { await stopNet(srv.child); srv = null; } };
  const api = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'content-type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    return { status: r.status, body: await r.json() };
  };
  const rij = async id => (await pool.query('SELECT verified,id_doc,member_state FROM users WHERE id=$1', [id])).rows[0];
  const lees = async k => {
    const r = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [k]);
    return r.rows[0] ? JSON.parse(r.rows[0].val) : {};
  };
  const postbestanden = () => fs.existsSync(path.join(tmp, 'outbox')) ? fs.readdirSync(path.join(tmp, 'outbox')).sort() : [];
  const verwijderTrigger = () => pool.query('DROP TRIGGER IF EXISTS kyc_bericht_weigert ON users');
  let pk;
  const kantoor = async () => {
    const login = await api('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' });
    assert.ok(login.body.token, JSON.stringify(login));
    if (!pk) {
      pk = { sleutel: require('./webauthn-authenticator').maakAuthenticator('127.0.0.1'), teller: 0 };
      const opties = await api('/api/webauthn/registreer/opties', { huidig: 'Imran' }, login.body.token);
      assert.equal(opties.status, 200, JSON.stringify(opties));
      const registratie = await api('/api/webauthn/registreer', { naam: 'KYC-proeftoestel',
        antwoord: pk.sleutel.registratieAntwoord(opties.body.opties.challenge, env.APP_URL) }, login.body.token);
      assert.equal(registratie.status, 200, JSON.stringify(registratie));
    }
    const vraag = await api('/api/account/start', { rol: 'kantoor' }, login.body.token);
    assert.equal(vraag.status, 401, JSON.stringify(vraag));
    const b = vraag.body.bevestiging; assert.ok(b?.opties?.challenge);
    const binnen = await api('/api/account/start', { rol: 'kantoor', ceremonie: b.ceremonie,
      antwoord: pk.sleutel.loginAntwoord(b.opties.challenge, env.APP_URL, ++pk.teller) }, login.body.token);
    assert.equal(binnen.status, 200, JSON.stringify(binnen)); return binnen.body.token;
  };
  try {
    await start();
    await pool.query('CREATE SEQUENCE kyc_bericht_fouten MINVALUE 0 START 0');
    for (const decision of ['approve', 'reject']) {
      await t.test(decision + ': geen vals bericht bij COMMIT-fout; gewone herstart en retry bezorgen eenmaal', async () => {
        await stop(); await start();
        const email = decision + '-bericht@fixture.test';
        const reg = await api('/api/auth/register', { name: 'Berichtproef', email, password: 'geheim1234',
          geboortedatum: '1990-03-03', pasApp: 'rtg' });
        assert.equal(reg.status, 200, JSON.stringify(reg)); assert.ok(reg.body.token);
        const id = reg.body.state.user.id;
        for (const pad of ['/api/verify/upload', '/api/verify/selfie'])
          assert.equal((await api(pad, { image: PNG }, reg.body.token)).status, 200);
        await stop();
        // Fixture in de eigen testdatabase, alleen terwijl de server uit staat.
        const subs = await lees('pushSubsUser');
        subs[id] = [{ endpoint: 'http://127.0.0.1:' + push.address().port + '/' + id,
          keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } }];
        await pool.query("UPDATE kv SET val=$1,ver=nextval('kv_ver_seq') WHERE key='pushSubsUser'", [JSON.stringify(subs)]);
        await start();
        let office = await kantoor(); assert.ok(office);
        const voor = await rij(id), meldingen = (await lees('notifications'))['user-' + id] || [];
        const postVoor = postbestanden(), pushVoor = ontvangen.length;
        const foutVoor = Number((await pool.query("SELECT nextval('kyc_bericht_fouten') AS n")).rows[0].n);
        await pool.query(`CREATE OR REPLACE FUNCTION kyc_bericht_weigert() RETURNS trigger AS $$
          BEGIN PERFORM nextval('kyc_bericht_fouten'); PERFORM pg_sleep(0.1);
          RAISE EXCEPTION 'KYC-berichtproef weigert COMMIT'; END $$ LANGUAGE plpgsql`);
        await pool.query(`CREATE CONSTRAINT TRIGGER kyc_bericht_weigert AFTER UPDATE ON users
          DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.id = ${Number(id)}) EXECUTE FUNCTION kyc_bericht_weigert()`);
        try {
          const fout = await api('/api/office/verify', { userId: id, decision }, office);
          assert.equal(fout.status, 503, JSON.stringify(fout));
          assert.equal(Number((await pool.query('SELECT last_value AS n FROM kyc_bericht_fouten')).rows[0].n),
            foutVoor + 1, 'de uitgestelde database-trigger is werkelijk op COMMIT bereikt');
          await wacht(150); // voltooi ook reeds verstuurde lokale HTTP-push
          assert.deepEqual(await rij(id), voor, 'de echte accountrij is teruggerold');
          assert.deepEqual((await lees('notifications'))['user-' + id] || [], meldingen, 'geen onwaar besluit in de meldingenbak');
          assert.deepEqual(postbestanden(), postVoor, 'mail wacht al op COMMIT');
          assert.equal(ontvangen.length, pushVoor, 'een niet opgeslagen besluit mag geen push afleveren');
        } finally { await verwijderTrigger(); }
        await stop(); await start();
        office = await kantoor(); assert.ok(office);
        const goed = await api('/api/office/verify', { userId: id, decision }, office);
        assert.equal(goed.status, 200, JSON.stringify(goed));
        for (let i = 0; i < 100 && ontvangen.length === pushVoor; i++) await wacht(20);
        assert.equal((await rij(id)).verified, decision === 'approve' ? 'verified' : 'rejected');
        assert.equal(ontvangen.length, pushVoor + 1, 'exact één push na de geslaagde retry');
        assert.equal(ontvangen.at(-1).pad, '/' + id);
        assert.equal(ontvangen.at(-1).encoding, 'aes128gcm');
        assert.deepEqual(ontvangen.at(-1).body, { title: 'RTG', body: 'Er staat een nieuw bericht voor u klaar.', icon: '/icon.svg' });
        const intern = (await lees('notifications'))['user-' + id];
        assert.equal(intern.at(-1).title, decision === 'approve' ? 'Identiteit geverifieerd' : 'Verificatie afgewezen');
        assert.equal(postbestanden().length, postVoor.length + 1);
        assert.equal(((await lees('notifications'))['user-' + id] || []).length, meldingen.length + 1);
      });
    }
  } finally {
    await stop(); await pool.end(); await iso.close();
    await new Promise(r => { push.close(r); push.closeAllConnections(); });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
