/* ACCOUNTS EN COLLECTIES IN EEN POSTGRESQL-TRANSACTIE -- tegen een echte
   PostgreSQL.

   test/accounts-transactie.test.js beproeft de orkestratie met een nagemaakte
   client. Deze proef beproeft wat daar vervangen was: dat de accountrijen
   ECHT in dezelfde PostgreSQL-transactie landen als de kv-collecties, dat een
   verouderde basis en een unieke botsing als 409 terugkomen, en dat een gedode
   backend vóór COMMIT niets achterlaat -- niet in PostgreSQL, niet in de
   collecties en niet in de lokale accountcache.

   Draai via `npm run test:pg` (eigen database per bestand). */
'use strict';
const test = require('node:test');
const { verplicht } = require('./infra');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const URL = process.env.DATABASE_URL || process.env.PG_URL;
verplicht('pg', !!URL, 'DATABASE_URL ontbreekt; deze proef vereist een echte PostgreSQL');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-accountpg-'));
process.env.RTG_DATA_DIR = TMP;
process.env.NODE_ENV = 'test';
process.env.RTG_MAGNAAT_TEST = '1';

test('accountmutatie en collectie landen samen of niet, tegen echte PostgreSQL',
  { timeout: 120000 }, async (t) => {
    const { maakPg } = require('../server/pg');
    const { merge3 } = require('../server/db/merge');
    const kluis = require('../server/kluis');
    const store = maakPg({ merge3, kluis, log: { warn() {} }, url: URL });
    for (const zin of ['DROP TABLE IF EXISTS kv', 'DROP SEQUENCE IF EXISTS kv_ver_seq',
      'DROP TABLE IF EXISTS supplier_staff', 'DROP TABLE IF EXISTS users', 'DROP SEQUENCE IF EXISTS rtg_id_seq'])
      await store.pool.query(zin);
    await store.schema();

    const accounts = require('../server/accounts');
    accounts.init();
    const uploads = path.join(TMP, 'uploads'); fs.mkdirSync(uploads);
    const wiswerk = require('../server/verificatie-wiswerk')({ accounts,
      identiteitsmap: require('../server/identiteitsmap').maakIdentiteitsmap(uploads) });
    const S = require('../server/accounts/state');
    const mirror = require('../server/accounts/mirror');
    const transactie = require('../server/accounts/transactie');
    await accounts.startPostgres();

    const context = require('../server/db/verzoekcontext');
    const maakGrens = require('../server/db/postgres-verzoeken');
    const web = require('../server/web');
    let raw = {};
    const db = {};
    Object.defineProperty(db, 'data', { get: () => context.dataVoor(raw), set: v => { if (!context.zetWortel(v)) raw = v; } });
    const state = { db, getRuweData: () => raw, setRuweData: v => { raw = v; } };
    let keten = Promise.resolve();
    const slot = fn => { const r = keten.then(fn, fn); keten = r.catch(() => {}); return r; };
    const grens = maakGrens({ store: 'postgres', db, state, motor: () => store, slot, basisKlaar: () => true });
    grens.gestart();
    const app = web(); app.use(grens.middleware()); app.use(web.json());
    let tussendoor = null;
    app.post('/registreer', async (req, res) => {
      const u = await accounts.createUser({ email: req.body.email, password: 'geheim1234', tier: 'rtg', realName: 'Proef' });
      db.data.bewijs = (db.data.bewijs || []).concat([{ id: 'reg-' + u.id }]); context.noteerSave();
      if (tussendoor) await tussendoor(u);
      res.json({ id: u.id });
    });
    app.post('/reset', async (req, res) => {
      S.zin('UPDATE users SET reset_hash = ? WHERE id = ?').run(String(req.body.h), Number(req.body.id));
      if (tussendoor) await tussendoor({ id: Number(req.body.id) });
      res.json({ ok: true });
    });
    app.post('/verificatie', async (req, res) => {
      const id = Number(req.body.id);
      const md = req.body.memberState;
      const wisId = req.body.status === 'rejected' ? wiswerk.plan(id, md) : null;
      accounts.wijzigVerificatie(id, { status: req.body.status, docFilename: req.body.docFilename,
        memberState: md });
      if (wisId) await wiswerk.naBesluit(id, wisId);
      db.data.kycBesluit = { id, status: req.body.status }; context.noteerSave();
      res.json({ ok: true });
    });
    // De echte uploadroutes, met alleen de sessie-invoer van deze HTTP-proef.
    require('../server/routes/auth/verificatie')({ app, express: web, accounts,
      UPLOAD_DIR: uploads, fs, path, crypto: require('node:crypto'),
      auth(req, res, next) {
        req.session = { account: accounts.getUserById(Number(req.body.id)) }; next();
      } });
    const srv = await new Promise((ja, nee) => { const s = app.listen(0, '127.0.0.1', () => ja(s)); s.on('error', nee); });
    const basis = `http://127.0.0.1:${srv.address().port}`;
    const post = (p, body) => fetch(basis + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const pgRij = async id => (await store.pool.query('SELECT * FROM users WHERE id = $1', [id])).rows[0] || null;
    const lokaal = id => S.db.prepare('SELECT * FROM users WHERE id = ?').get(id) || null;
    const echteCommit = mirror.commitAccountWijzigingen;

    const oudNode = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await t.test('1. registratie: gebruiker en collectie in dezelfde commit, daarna lokaal', async () => {
        const r = await post('/registreer', { email: 'een@proef.test' });
        assert.equal(r.status, 200);
        const { id } = await r.json();
        const rij = await pgRij(id);
        assert.ok(rij, 'de gebruiker staat in PostgreSQL');
        assert.ok(lokaal(id), 'en in de lokale cache');
        const kv = await store.pool.query("SELECT val FROM kv WHERE key = 'bewijs'");
        assert.ok(kv.rows.length, 'de collectie landde in dezelfde commit');
        assert.equal(transactie.bezet(), false);
      });

      await t.test('2. verouderde basis: 409, en de lokale cache blijft op de bevestigde stand', async () => {
        const { id } = await (await post('/registreer', { email: 'twee@proef.test' })).json();
        tussendoor = async () => { await store.pool.query("UPDATE users SET reset_hash = 'ander' WHERE id = $1", [id]); };
        const r = await post('/reset', { id, h: 'mijn' });
        tussendoor = null;
        assert.equal(r.status, 409);
        assert.equal((await pgRij(id)).reset_hash, 'ander', 'de andere schrijver wint en blijft staan');
        assert.notEqual(lokaal(id).reset_hash, 'mijn', 'onze verworpen werkkopie staat nergens');
      });

      await t.test('3. unieke botsing met een rij die alleen PostgreSQL kent: 409 en niets lokaal', async () => {
        const email = 'drie@proef.test';
        const { id } = await (await post('/registreer', { email })).json();
        const hash = (await pgRij(id)).email_hash;
        /* De lokale cache vergeet de rij; PostgreSQL niet. Een tweede registratie
           op hetzelfde adres komt lokaal dus langs de unieke index en moet in
           PostgreSQL stranden -- de waarheid, niet de cache, beslist. */
        S.db.prepare('DELETE FROM users WHERE id = ?').run(id);
        const r = await post('/registreer', { email });
        assert.equal(r.status, 409);
        assert.equal(S.db.prepare('SELECT COUNT(*) AS n FROM users WHERE email_hash = ?').get(hash).n, 0);
        assert.equal((await store.pool.query('SELECT COUNT(*)::int AS n FROM users WHERE email_hash = $1', [hash])).rows[0].n, 1);
      });

      await t.test('4. backend gedood tijdens de accountstap: 503, en noch PostgreSQL noch de cache noch de collectie', async () => {
        const kvVoor = (await store.pool.query("SELECT val FROM kv WHERE key = 'bewijs'")).rows[0].val;
        mirror.commitAccountWijzigingen = async (client) => {
          await client.query('SELECT pg_terminate_backend(pg_backend_pid())').catch(() => {});
          throw Object.assign(new Error('backend weg'), { code: 'ECONNRESET' });
        };
        const pgVoor = (await store.pool.query('SELECT COUNT(*)::int AS n FROM users')).rows[0].n;
        const lokaalVoor = S.db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
        const r = await post('/registreer', { email: 'vier@proef.test' });
        mirror.commitAccountWijzigingen = echteCommit;
        assert.equal(r.status, 503);
        assert.equal((await store.pool.query('SELECT COUNT(*)::int AS n FROM users')).rows[0].n, pgVoor, 'geen rij in PostgreSQL');
        assert.equal(S.db.prepare('SELECT COUNT(*) AS n FROM users').get().n, lokaalVoor, 'geen rij in de cache');
        const kvNa = (await store.pool.query("SELECT val FROM kv WHERE key = 'bewijs'")).rows[0].val;
        assert.equal(kvNa, kvVoor, 'ook de collectie van dit verzoek landde niet');
        assert.equal(transactie.bezet(), false);
      });

      await t.test('5. KYC-status, scan en dossier committen samen met de besluitcollectie', async () => {
        // De vorige crash sloot de schrijfpoort. Herlees de echte database
        // voordat een volgend besluit wordt geprobeerd; geen test-reset.
        await accounts.startPostgres();
        await grens.herstelNu();
        const reg = await post('/registreer', { email: 'kyc@proef.test' });
        assert.equal(reg.status, 200);
        const { id } = await reg.json();
        const scan = id + '-100.png', selfie = id + '-selfie-100.png';
        for (const naam of [scan, selfie]) fs.writeFileSync(path.join(uploads, naam), 'bewijs ' + naam);
        const md = { geboren: '2000-02-29', geborenBron: 'paspoort', selfie };
        const r = await post('/verificatie', { id, status: 'verified', docFilename: scan, memberState: md });
        assert.equal(r.status, 200);
        const pg = await pgRij(id), cache = lokaal(id);
        assert.equal(pg.verified, 'verified'); assert.equal(pg.id_doc, scan);
        assert.equal(cache.verified, pg.verified); assert.equal(cache.id_doc, pg.id_doc);
        assert.equal(cache.member_state, pg.member_state);
        assert.deepEqual(accounts.getMemberState(id), md);
        assert.deepEqual(raw.kycBesluit, { id, status: 'verified' });
        const kv = (await store.pool.query("SELECT val FROM kv WHERE key = 'kycBesluit'")).rows[0];
        assert.ok(kv, 'het besluit is ook in PostgreSQL bewaard');
        assert.equal(transactie.bezet(), false);
      });

      await t.test('6. crash na KYC-schrijfzinnen en voor COMMIT laat alles staan; retry kan afwijzen', async () => {
        const id = raw.kycBesluit.id;
        const voor = await pgRij(id);
        const bestanden = Object.fromEntries(fs.readdirSync(uploads).map(naam => [naam, fs.readFileSync(path.join(uploads, naam))]));
        assert.equal(Object.keys(bestanden).length, 2);
        const besluitVoor = structuredClone(raw.kycBesluit);
        const kvVoor = (await store.pool.query("SELECT val FROM kv WHERE key = 'kycBesluit'")).rows[0].val;
        let naSchrijfzinGedood = false;
        mirror.commitAccountWijzigingen = async (client, wijzigingen) => {
          await echteCommit(client, wijzigingen);
          const geschreven = (await client.query('SELECT verified, id_doc FROM users WHERE id = $1', [id])).rows[0];
          assert.equal(geschreven.verified, 'rejected', 'de echte PostgreSQL-schrijfzin heeft gedraaid');
          assert.equal(geschreven.id_doc, null);
          for (const [naam, bytes] of Object.entries(bestanden))
            assert.deepEqual(fs.readFileSync(path.join(uploads, naam)), bytes, 'nog niet wissen voor COMMIT');
          await client.query('SELECT pg_terminate_backend(pg_backend_pid())').catch(() => {});
          naSchrijfzinGedood = true;
          throw Object.assign(new Error('backend weg na KYC-schrijfzin'), { code: 'ECONNRESET' });
        };
        const md = { geboren: '2000-02-29', geborenBron: 'paspoort' };
        const invoer = { id, status: 'rejected', docFilename: null, memberState: md };
        try {
          const r = await post('/verificatie', invoer);
          assert.equal(r.status, 503);
          assert.equal(naSchrijfzinGedood, true, 'de fout kwam na de echte KYC-schrijfzinnen');
          const na = await pgRij(id), cache = lokaal(id);
          for (const veld of ['verified', 'id_doc', 'member_state']) {
            assert.equal(na[veld], voor[veld], 'PostgreSQL: ' + veld);
            assert.equal(cache[veld], voor[veld], 'lokale cache: ' + veld);
          }
          assert.deepEqual(raw.kycBesluit, besluitVoor);
          assert.equal((await store.pool.query("SELECT val FROM kv WHERE key = 'kycBesluit'")).rows[0].val, kvVoor);
          assert.equal(transactie.bezet(), false);
          assert.equal(accounts.getMemberState(id).verificatieWiswerk, undefined, 'ook de wisopdracht is teruggerold');
          for (const [naam, bytes] of Object.entries(bestanden))
            assert.deepEqual(fs.readFileSync(path.join(uploads, naam)), bytes, 'een mislukte COMMIT wist geen bewijs');
        } finally { mirror.commitAccountWijzigingen = echteCommit; }
        await accounts.startPostgres();
        await grens.herstelNu();
        assert.equal((await post('/verificatie', invoer)).status, 200);
        assert.equal((await pgRij(id)).verified, 'rejected');
        assert.equal((await pgRij(id)).id_doc, null);
        assert.equal(lokaal(id).id_doc, null);
        // De na-commithaak ruimt op via een eigen accounttransactie. Wacht op
        // die echte bevestiging, niet alleen op de al verstuurde HTTP-respons.
        const einde = Date.now() + 5000;
        while (accounts.getMemberState(id).verificatieWiswerk && Date.now() < einde) {
          await new Promise(r => setTimeout(r, 20));
        }
        assert.deepEqual(accounts.getMemberState(id), md);
        assert.equal((await pgRij(id)).member_state, lokaal(id).member_state, 'wisbevestiging staat ook echt in PostgreSQL');
        for (const naam of Object.keys(bestanden)) assert.equal(fs.existsSync(path.join(uploads, naam)), false);
      });
      for (const [soort, route] of [['scan', '/api/verify/upload'], ['selfie', '/api/verify/selfie']]) {
        await t.test('vervangen van ' + soort + ': uitval na schrijfzin bewaart oud bewijs, retry ruimt exact op', async () => {
          await accounts.startPostgres(); await grens.herstelNu();
          const { id } = await (await post('/registreer', { email: soort + '-vervangen@proef.test' })).json();
          const scan = id + '-200.png', selfie = id + '-selfie-200.png';
          for (const naam of [scan, selfie]) fs.writeFileSync(path.join(uploads, naam), 'oorspronkelijk ' + naam);
          assert.equal((await post('/verificatie', { id, status: 'pending', docFilename: scan,
            memberState: { selfie, behouden: 'dossierinhoud' } })).status, 200);
          const voor = await pgRij(id);
          const bestanden = Object.fromEntries([scan, selfie].map(n => [n, fs.readFileSync(path.join(uploads, n))]));
          let bewaardVoorCommit = false, nieuwBestand;
          mirror.commitAccountWijzigingen = async (client, wijzigingen) => {
            await echteCommit(client, wijzigingen);
            const geschreven = (await client.query('SELECT * FROM users WHERE id = $1', [id])).rows[0];
            nieuwBestand = soort === 'scan' ? geschreven.id_doc :
              JSON.parse(require('../server/accounts/gebonden').lees('member_state', geschreven)).selfie;
            assert.ok(fs.existsSync(path.join(uploads, nieuwBestand)), 'de nieuwe bytes bestaan vóór hun verwijzing commit');
            bewaardVoorCommit = Object.entries(bestanden).every(([n, bytes]) =>
              fs.existsSync(path.join(uploads, n)) && fs.readFileSync(path.join(uploads, n)).equals(bytes));
            await client.query('SELECT pg_terminate_backend(pg_backend_pid())').catch(() => {});
            throw Object.assign(new Error('backend weg na upload-schrijfzin'), { code: 'ECONNRESET' });
          };
          const invoer = { id, image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=' };
          try {
            assert.equal((await post(route, invoer)).status, 503);
            assert.equal(bewaardVoorCommit, true, 'geen oud bestand wissen vóór de echte PostgreSQL-commit');
            for (const veld of ['verified', 'id_doc', 'member_state']) {
              assert.equal((await pgRij(id))[veld], voor[veld]);
              assert.equal(lokaal(id)[veld], voor[veld]);
            }
            for (const [n, bytes] of Object.entries(bestanden)) assert.deepEqual(fs.readFileSync(path.join(uploads, n)), bytes);
          } finally { mirror.commitAccountWijzigingen = echteCommit; }
          await accounts.startPostgres(); await grens.herstelNu();
          assert.equal((await post(route, invoer)).status, 200);
          const einde = Date.now() + 5000;
          while (accounts.getMemberState(id).verificatieWiswerk && Date.now() < einde) {
            await new Promise(r => setTimeout(r, 20));
          }
          const md = accounts.getMemberState(id), user = accounts.getUserById(id);
          assert.equal(md.verificatieWiswerk, undefined); assert.equal(md.behouden, 'dossierinhoud');
          assert.notEqual(soort === 'scan' ? user.id_doc : md.selfie, nieuwBestand, 'retry schrijft een nieuw, zelfstandig bestand');
          assert.deepEqual(fs.readdirSync(uploads).filter(n => n.startsWith(id + '-')).sort(), [user.id_doc, md.selfie].sort());
          const ongewijzigd = soort === 'scan' ? selfie : scan;
          assert.deepEqual(fs.readFileSync(path.join(uploads, ongewijzigd)), bestanden[ongewijzigd]);
          assert.equal((await pgRij(id)).member_state, lokaal(id).member_state);
        });
      }
      await t.test('bewaartermijn: echte achtergrondcommit faalt veilig en een latere ronde herstelt', async () => {
        const { id } = await (await post('/registreer', { email: 'bewaartermijn@proef.test' })).json();
        const scan = id + '-400.png', selfie = id + '-selfie-400.png';
        for (const n of [scan, selfie]) fs.writeFileSync(path.join(uploads, n), 'bewaarbewijs ' + n);
        assert.equal((await post('/verificatie', { id, status: 'verified', docFilename: scan,
          memberState: { selfie, geverifieerdOp: '2020-01-01T00:00:00Z' } })).status, 200);
        const voor = await pgRij(id), waarschuwingen = [];
        const bestanden = Object.fromEntries([scan, selfie].map(n => [n, fs.readFileSync(path.join(uploads, n))]));
        const veger = require('../server/bewaarveger').maakBewaarveger({ accounts,
          identiteitsmap: require('../server/identiteitsmap').maakIdentiteitsmap(uploads),
          verificatieWiswerk: wiswerk.hervat, db: { data: { live: {} } }, save() {},
          nu: () => Date.parse('2026-12-09T00:00:00Z'),
          log: { schrijf(niveau, wat, data) { waarschuwingen.push({ niveau, wat, data }); } } });
        let geschreven = false;
        mirror.commitAccountWijzigingen = async (client, wijzigingen) => {
          await echteCommit(client, wijzigingen);
          assert.equal((await client.query('SELECT id_doc FROM users WHERE id=$1', [id])).rows[0].id_doc, null);
          for (const [n, b] of Object.entries(bestanden)) assert.deepEqual(fs.readFileSync(path.join(uploads, n)), b);
          geschreven = true;
          await client.query('SELECT pg_terminate_backend(pg_backend_pid())').catch(() => {});
          throw Object.assign(new Error('backend weg na bewaarbesluit'), { code: 'ECONNRESET' });
        };
        try {
          const eerste = veger.veeg(), tegelijk = veger.veeg();
          assert.equal(eerste, tegelijk, 'dezelfde instantie draait geen twee overlappende wisronden');
          assert.equal((await eerste).dossiers, 0); assert.equal(geschreven, true);
          assert.ok(waarschuwingen.some(r => r.wat === 'bewaarveger-account'));
          for (const veld of ['verified', 'id_doc', 'member_state']) {
            assert.equal((await pgRij(id))[veld], voor[veld]); assert.equal(lokaal(id)[veld], voor[veld]);
          }
          for (const [n, b] of Object.entries(bestanden)) assert.deepEqual(fs.readFileSync(path.join(uploads, n)), b);
        } finally { mirror.commitAccountWijzigingen = echteCommit; }
        await accounts.startPostgres();
        assert.equal((await veger.veeg()).dossiers, 1);
        assert.equal((await pgRij(id)).verified, 'verified'); assert.equal((await pgRij(id)).id_doc, null);
        assert.deepEqual(accounts.getMemberState(id), { geverifieerdOp: '2020-01-01T00:00:00Z' });
        assert.equal((await pgRij(id)).member_state, lokaal(id).member_state);
        for (const n of Object.keys(bestanden)) assert.equal(fs.existsSync(path.join(uploads, n)), false);
        assert.equal((await veger.veeg()).dossiers, 0);
      });
      await t.test('restanten: backenduitval na het wisplan bewaart alle bytes; herstel vereist geen uploadretry', async () => {
        await accounts.startPostgres(); await grens.herstelNu();
        const reg = await post('/registreer', { email: 'restanten@proef.test' });
        assert.equal(reg.status, 200); const { id } = await reg.json();
        const scan = id + '-500.png', selfie = id + '-selfie-500.png', rest = id + '-600.png';
        const md = { selfie, behouden: 'actueel dossier' };
        for (const n of [scan, selfie, rest]) fs.writeFileSync(path.join(uploads, n), 'bewijs ' + n);
        assert.equal((await post('/verificatie', { id, status: 'pending', docFilename: scan, memberState: md })).status, 200);
        const voor = await pgRij(id), bestanden = Object.fromEntries([scan, selfie, rest]
          .map(n => [n, fs.readFileSync(path.join(uploads, n))]));
        let geschreven = false;
        mirror.commitAccountWijzigingen = async (client, wijzigingen) => {
          await echteCommit(client, wijzigingen);
          const rij = (await client.query('SELECT * FROM users WHERE id=$1', [id])).rows[0];
          const taak = JSON.parse(require('../server/accounts/gebonden').lees('member_state', rij)).verificatieWiswerk;
          assert.deepEqual(taak.bestanden.map(b => b.naam), [rest]);
          assert.equal(rij.id_doc, scan); assert.equal(rij.verified, voor.verified);
          for (const [n, b] of Object.entries(bestanden)) assert.deepEqual(fs.readFileSync(path.join(uploads, n)), b);
          geschreven = true;
          await client.query('SELECT pg_terminate_backend(pg_backend_pid())').catch(() => {});
          throw Object.assign(new Error('backend weg na restantenplan'), { code: 'ECONNRESET' });
        };
        try {
          assert.equal(await wiswerk.herstel(), 0); assert.equal(geschreven, true);
          for (const veld of ['verified', 'id_doc', 'member_state']) {
            assert.equal((await pgRij(id))[veld], voor[veld]); assert.equal(lokaal(id)[veld], voor[veld]);
          }
          for (const [n, b] of Object.entries(bestanden)) assert.deepEqual(fs.readFileSync(path.join(uploads, n)), b);
        } finally { mirror.commitAccountWijzigingen = echteCommit; }
        await accounts.startPostgres(); await grens.herstelNu();
        assert.equal(await wiswerk.herstel(), 1);
        assert.equal(fs.existsSync(path.join(uploads, rest)), false);
        for (const n of [scan, selfie]) assert.deepEqual(fs.readFileSync(path.join(uploads, n)), bestanden[n]);
        assert.deepEqual(accounts.getMemberState(id), md);
        assert.equal((await pgRij(id)).id_doc, scan);
        assert.equal((await pgRij(id)).member_state, lokaal(id).member_state);
        assert.equal(await wiswerk.herstel(), 0);
      });
    } finally {
      mirror.commitAccountWijzigingen = echteCommit;
      process.env.NODE_ENV = oudNode;
      grens.stop();
      await new Promise(r => { srv.close(r); if (srv.closeAllConnections) srv.closeAllConnections(); });
      try { await accounts.flushBijAfsluiten(); } catch (e) {}
      try { await store.sluit(); } catch (e) {}
      fs.rmSync(TMP, { recursive: true, force: true });
    }
  });
