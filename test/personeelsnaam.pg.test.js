/* DE NAAM VAN EEN PERSONEELSLID IN DE GEDEELDE DATABASE, tegen een echte PostgreSQL.

   In productie is PostgreSQL de waarheid en is rtg.db een kopie. De naam hoort daar
   net zo gezegeld te staan als op schijf, en een installatie van voor deze wijziging
   heeft er nog leesbare namen in. Dit is de rondgang met echte app-processen: elk met
   een eigen datamap, productiestand, en de melding tussen de instances.

   WAT HIER NIET MAG SNEUVELEN
   1. oude leesbare rijen werken gewoon door;
   2. de eerste schrijfactie op zo'n rij zegelt hem in dezelfde commit, en de volgende
      schrijfactie botst daar niet op;
   3. een nieuwe medewerker staat nooit leesbaar in PostgreSQL, en een andere instance
      leest zijn naam;
   4. kluisbeheer werkt in PostgreSQL en niet in de kopie: de draaiende apps volgen,
      kunnen meteen weer schrijven, en ook hun eigen bestand is daarna schoon;
   5. een rij die onder kluisbeheer vandaan wijzigt, wint;
   6. roteren maakt eerst alleen de sleutel; pas als elke instance hem heeft, gaan de
      waarden om. Tussendoor leest iedereen alles;
   7. wat buiten productie voor het eerst uit rtg.db naar PostgreSQL gaat, gaat gezegeld;
   8. wat niet kon worden opgeruimd wordt gezegd, en is geen succes.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
     geschreven() zonder herzegel (staff-naam.js)            toets 2, 4, 5, 6
     een nieuwe naam leesbaar in de INSERT                   toets 3, 4, 5, 6
     de verse rij uit PostgreSQL zonder open()               toets 3, 4, 6
     kluisbeheer dat alleen de kopie herzegelt, zoals het
       tot december 2026 deed                                toets 4, 5, 6
     zonder VACUUM FULL                                      toets 4
     een botsing die niet opnieuw wordt gelezen              toets 5, 6
     --roteer dat meteen hersleutelt                         toets 6
     de eerste keer naar PostgreSQL zonder herzegel          toets 7
     de werkkopie zonder secure_delete (transactie.js)       toets 2
     niet wachten tot de kopie volgt                         toets 6
     zonder lock_timeout, of een kopie die achterloopt
       niet melden                                           toets 8

   Draai via `npm run test:pg` (eigen database per bestand). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { vereist } = require('./infra');

const URL = process.env.DATABASE_URL || process.env.PG_URL;
const skip = vereist('pg', !!URL, 'DATABASE_URL ontbreekt; eigen PostgreSQL-testdatabase vereist');
const WORTEL = path.join(__dirname, '..');
const NAALD = 'Zilvermeeuw';

const WERKER = `const a = require('./server/accounts'), S = require('./server/accounts/state');
  a.init();
  const doe = {
    lijst: () => a.listStaff('PLOEG').map(s => s.name),
    kaal: () => Object.fromEntries(S.db.prepare('SELECT id, name FROM supplier_staff').all().map(r => [r.id, r.name])),
    schrijf: ([fn, ...x]) => a.achtergrondWerk(() => a[fn](...x)),
    eigenaar: ([g]) => a.maakEigenaarEenmaal(g),
    leeg: () => a.checkpoint(),
    stop: async () => { await a.flushBijAfsluiten(); setImmediate(() => process.exit(0)); }
  };
  process.on('message', async ({ nr, wat, args }) => {
    try { process.send({ nr, uit: await doe[wat](args) }); } catch (e) { process.send({ nr, fout: e.code || e.message }); }
  });
  a.startPostgres().then(() => process.send({ klaar: true }), e => { console.error(e); process.exit(1); });`;

test('de personeelsnaam tussen app, kopie en PostgreSQL', { skip, timeout: 180000 }, async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-personeelsnaam-pg-'));
  const geheim = () => crypto.randomBytes(32).toString('hex');
  const env = { ...process.env, NODE_ENV: 'production', DATABASE_URL: URL, PG_URL: '', SMTP_URL: '', REDIS_URL: '',
    RTG_MAGNAAT_TEST: '', RTG_VAULT_KEY: geheim(), RTG_SECRET_KEY: geheim(), RTG_VAULT_RING: '', NODE_NO_WARNINGS: '1' };
  const kinderen = new Set();
  function app(naam, extra = {}) {
    const dir = path.join(tmp, naam);
    const kind = spawn(process.execPath, ['-e', WERKER], { cwd: WORTEL, env: { ...env, RTG_DATA_DIR: dir, ...extra },
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    kinderen.add(kind);
    let log = '', nr = 0;
    const open = new Map();
    kind.stderr.on('data', b => { log += b; });
    const klaar = new Promise((ja, nee) => {
      kind.on('message', m => { if (m.klaar) return ja(); const z = open.get(m.nr); open.delete(m.nr);
        if (m.fout) z.nee(Error(m.fout)); else z.ja(m.uit); });
      kind.on('exit', c => { kinderen.delete(kind); nee(Error('app ' + naam + ' stopte (' + c + '): ' + log));
        for (const z of open.values()) z.ja(null); });
    });
    const vraag = (wat, ...args) => new Promise((ja, nee) => { open.set(++nr, { ja, nee }); kind.send({ nr, wat, args }); });
    return { dir, klaar, vraag, stop: () => new Promise(ja => { kind.once('exit', ja); vraag('stop'); }) };
  }
  async function beheer(dir, ...vlaggen) {
    const kind = spawn(process.execPath, ['scripts/kluisbeheer.js', ...vlaggen], { cwd: WORTEL,
      env: { ...env, RTG_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
    let uit = '';
    kind.stdout.on('data', b => { uit += b; }); kind.stderr.on('data', b => { uit += b; });
    return { status: await new Promise(ja => kind.on('exit', ja)), uit };
  }
  async function tot(wat, fn) {
    for (const eind = Date.now() + 15000; ;) {
      if (await fn()) return;
      if (Date.now() > eind) throw Error('niet gebeurd binnen 15 s: ' + wat);
      await new Promise(r => setTimeout(r, 50));
    }
  }
  const treffers = (dir, tekst) => fs.readdirSync(dir).filter(f => fs.readFileSync(path.join(dir, f)).includes(tekst));

  const pg = require('../server/pgaccounts').maakPgAccounts({ url: URL, log: { warn() {} } });
  const inPg = async () => Object.fromEntries((await pg.pool.query('SELECT id, name FROM supplier_staff')).rows.map(r => [r.id, r.name]));
  const oudeRij = (id, naam) => pg.upsertStaff({ id, supplier_code: 'PLOEG', name: naam, pin_hash: 'x', role: 'staff',
    active: 1, created_at: 'x', func: null, member_id: null, member_tier: null });
  try {
    await pg.schema();
    for (let i = 1; i <= 6; i++) await oudeRij(i, NAALD + ' ' + i);
    const namen = Array.from({ length: 6 }, (_, i) => NAALD + ' ' + (i + 1));
    let a = app('a'), b = app('b');
    await Promise.all([a.klaar, b.klaar]);

    await t.test('1. rijen van voor deze wijziging lezen gewoon', async () => {
      assert.deepEqual(await a.vraag('lijst'), namen);
      assert.deepEqual(await b.vraag('lijst'), namen);
    });

    await t.test('2. de eerste schrijfactie zegelt de rij, ook in PostgreSQL, en de volgende botst niet', async () => {
      const lid = await a.vraag('schrijf', 'createUserSync', { email: 'ploeg@proef.test', password: 'geheim-1234', tier: 'rtg', realName: 'Iemand' });
      assert.equal((await a.vraag('schrijf', 'setStaffMember', 1, lid.id, 'rtg')).name, namen[0]);
      const gezegeld = (await inPg())[1];
      assert.match(gezegeld, /^RTGV2:/);
      assert.equal((await a.vraag('kaal'))[1], gezegeld, 'de kopie heeft precies de waarde uit PostgreSQL');
      assert.equal((await a.vraag('schrijf', 'setStaffMember', 1, null)).name, namen[0]);
      await a.vraag('leeg');
      assert.deepEqual(treffers(a.dir, namen[0]), [], 'de oude tekst is uit het bestand van de schrijver');
      await tot('b volgt', async () => (await b.vraag('kaal'))[1] === (await inPg())[1]);
      assert.deepEqual(await b.vraag('lijst'), namen);
    });

    await t.test('3. een nieuwe medewerker staat gezegeld in PostgreSQL en een andere instance leest hem', async () => {
      const lid = await a.vraag('schrijf', 'createUserSync', { email: 'baas@proef.test', password: 'geheim-1234', tier: 'rtg', realName: 'Iemand' });
      const g = { supplierCode: 'PLOEG', memberId: lid.id, name: NAALD + ' Baas' };
      const plek = await a.vraag('eigenaar', g);
      assert.equal(plek.name, NAALD + ' Baas');
      assert.match((await inPg())[plek.id], /^RTGV2:/);
      const zelfde = await b.vraag('eigenaar', g);   // leest de rij vers uit PostgreSQL
      assert.deepEqual([Number(zelfde.id), zelfde.name], [Number(plek.id), NAALD + ' Baas']);
      namen.unshift(NAALD + ' Baas');
    });

    await t.test('4. kluisbeheer zet de rest om in PostgreSQL; de draaiende apps volgen en schrijven verder', async () => {
      const stand = await beheer(a.dir);
      assert.match(stand.uit, /Identiteitskluis in PostgreSQL/);
      assert.match(stand.uit, /5 ongebonden \(5 zonder versleuteling\)/);
      const bestand = async () => (await pg.pool.query("SELECT pg_relation_filenode('supplier_staff') AS n")).rows[0].n;
      const voor = await bestand();
      const r = await beheer(a.dir, '--migreer');
      assert.equal(r.status, 0, r.uit);
      assert.match(r.uit, /5 rij\(en\) herzegeld, 5 kolom\(men\)/);
      const nu = await inPg();
      assert.ok(Object.values(nu).every(n => n.startsWith('RTGV2:')), JSON.stringify(nu));
      assert.notEqual(await bestand(), voor, 'de tabel is herschreven, zonder de oude rijversies');
      await tot('b volgt', async () => JSON.stringify(await b.vraag('kaal')) === JSON.stringify(nu));
      assert.deepEqual(await a.vraag('lijst'), namen);
      assert.deepEqual(await b.vraag('lijst'), namen);
      assert.deepEqual(treffers(a.dir, NAALD), [], 'en het bestand op deze machine is schoon');
      assert.equal((await a.vraag('schrijf', 'setStaffMember', 2, null)).name, NAALD + ' 2', 'geen PG_REQUEST_CONFLICT');
    });

    await t.test('5. een rij die tijdens het omzetten wijzigt, wint', async () => {
      await oudeRij(50, NAALD + ' oud');
      require('../server/accounts/state').VAULT = Buffer.from(env.RTG_VAULT_KEY, 'hex');
      const echt = pg.pasAccountWijzigingenToe;
      let keren = 0;
      pg.pasAccountWijzigingenToe = async (client, lijst) => {
        if (keren++ === 0) await oudeRij(50, NAALD + ' nieuw');
        return echt(client, lijst);
      };
      const uit = await require('../scripts/lib/kluisbeheer-pg').migreer(pg).finally(() => { pg.pasAccountWijzigingenToe = echt; });
      assert.deepEqual([uit.rijen, keren], [1, 2], 'de botsing leidt tot opnieuw lezen');
      const rij = { id: 50, name: (await inPg())[50] };
      assert.equal(require('../server/accounts/gebonden').lees('name', rij, 'supplier_staff'), NAALD + ' nieuw');
      assert.equal((await require('../scripts/lib/kluisbeheer-pg').stand(pg)).ongebonden, 0);
      namen.push(NAALD + ' nieuw');
    });

    await t.test('6. roteren: eerst de sleutel naar elke instance, dan pas de waarden', async () => {
      const voor = await inPg();
      const r = await beheer(a.dir, '--roteer');
      assert.equal(r.status, 1, 'er staat nog werk open');
      assert.match(r.uit, /nog NIETS hersleuteld/);
      assert.deepEqual(await inPg(), voor);
      assert.deepEqual(await b.vraag('lijst'), namen, 'een instance zonder de nieuwe sleutel leest alles nog');
      await Promise.all([a.stop(), b.stop()]);
      fs.copyFileSync(path.join(a.dir, 'vault.ring'), path.join(b.dir, 'vault.ring'));
      a = app('a'); b = app('b');
      await Promise.all([a.klaar, b.klaar]);
      const af = await beheer(a.dir, '--migreer');
      assert.equal(af.status, 0, af.uit);
      assert.match(af.uit, /na: .* 0 op een oude sleutel \| 2 sleutel\(s\)/);
      const nu = await inPg();
      assert.ok(Object.keys(nu).every(id => nu[id] !== voor[id]));
      await tot('b volgt', async () => JSON.stringify(await b.vraag('kaal')) === JSON.stringify(nu));
      assert.deepEqual(await b.vraag('lijst'), namen);
      await Promise.all([a.stop(), b.stop()]);
    });

    await t.test('7. een lokale installatie die voor het eerst naar PostgreSQL gaat, brengt geen leesbare naam mee', async () => {
      const dir = path.join(tmp, 'lokaal');
      const los = spawn(process.execPath, ['-e', `const a = require('./server/accounts'); a.init();
        require('./server/accounts/state').db.prepare("INSERT INTO supplier_staff (id, supplier_code, name, pin_hash, created_at) VALUES (77, 'PLOEG', ?, 'x', 'x')").run('${NAALD} lokaal');`],
      { cwd: WORTEL, env: { ...env, NODE_ENV: 'test', DATABASE_URL: '', RTG_DATA_DIR: dir }, stdio: 'ignore' });
      assert.equal(await new Promise(ja => los.on('exit', ja)), 0);
      const c = app('lokaal', { NODE_ENV: 'test' });
      await c.klaar;
      await tot('de rij staat in PostgreSQL', async () => (await inPg())[77]);
      assert.match((await inPg())[77], /^RTGV2:/);
      assert.ok((await c.vraag('lijst')).includes(NAALD + ' lokaal'));
      await c.stop();
    });

    await t.test('8. leest er iemand mee of staat de app stil, dan zegt kluisbeheer dat er nog resten zijn', async () => {
      await oudeRij(88, NAALD + ' laatkomer');
      a = app('a');
      await a.klaar;                               // de kopie heeft de leesbare rij nu ook
      await a.stop();
      const lezer = await pg.pool.connect();
      await lezer.query('BEGIN'); await lezer.query('SELECT 1 FROM supplier_staff LIMIT 1');
      const los = new Promise(ja => setTimeout(ja, 12000)).then(() => lezer.query('ROLLBACK')).then(() => lezer.release());
      const bezet = await beheer(a.dir, '--migreer');
      await los;
      assert.equal(bezet.status, 1, 'werk dat open staat is geen succes');
      assert.match(bezet.uit, /NIET opgeruimd: in supplier_staff in PostgreSQL staan nog resten.*lock timeout/, 'het wacht niet eindeloos');
      assert.match(bezet.uit, /De kopie in rtg\.db loopt nog achter/);
      assert.notDeepEqual(treffers(a.dir, NAALD), [], 'en dat klopt ook');

      a = app('a');
      await a.klaar;
      const af = await beheer(a.dir, '--migreer');
      assert.equal(af.status, 0, af.uit);
      assert.deepEqual(treffers(a.dir, NAALD), []);
      assert.ok((await a.vraag('lijst')).includes(NAALD + ' laatkomer'));
      await a.stop();
    });
  } finally {
    for (const k of kinderen) k.kill('SIGKILL');
    await pg.sluit();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
