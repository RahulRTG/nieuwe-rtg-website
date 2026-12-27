/* BEWIJS: echte tijdelijke KV, tx-ledger en verse processen. De laatste
   collectie levert een echte topup-markering, geen vaste slaap of mock.
   Dit toetst de collectie-wisgrens; geen individuele wisactie, PG, HTTP,
   volledige server-readiness of gelijktijdige wisactie tijdens herstel. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..');

function omgeving(map) {
  const env = { ...process.env, RTG_DATA_DIR: map, RTG_STORE: 'sqlite',
    RTG_SQLITE_VOLLEDIG_MS: '0', RTG_ENC_KEY: '' };
  delete env.DATABASE_URL;
  delete env.PG_URL;
  delete env.REDIS_URL;
  return env;
}

function kind(map, code) {
  const uit = spawnSync(process.execPath, ['-e', code], {
    cwd: ROOT, env: omgeving(map), encoding: 'utf8', timeout: 15000
  });
  assert.equal(uit.status, 0, 'kindproces faalde:\n' + uit.stderr + uit.stdout);
  const regels = uit.stdout.trim().split('\n').filter(Boolean);
  return regels.length ? JSON.parse(regels.at(-1)) : null;
}

function rij(map, sleutel) {
  const db = new DatabaseSync(path.join(map, 'store.db'));
  try {
    return db.prepare('SELECT key, ver, deleted FROM kv WHERE key = ?').get(sleutel);
  } finally { db.close(); }
}

function maakGrafsteen(map, sleutel) {
  return kind(map, `
    const db = require('./server/db');
    db.db.data = { ${JSON.stringify(sleutel)}: { geheim: 'oude inhoud' }, behouden: { ok: true } };
    db.save();
    delete db.db.data[${JSON.stringify(sleutel)}];
    db.save();
    console.log(JSON.stringify({ klaar: true }));
  `);
}

function wachtBericht(kindproces, type) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => klaar(new Error('geen ' + type + '-bericht van kindproces')), 10000);
    const klaar = (fout, waarde) => {
      clearTimeout(timer);
      kindproces.off('message', bericht);
      kindproces.off('error', foutProces);
      kindproces.off('exit', einde);
      if (fout) reject(fout); else resolve(waarde);
    };
    const bericht = waarde => { if (waarde && waarde.type === type) klaar(null, waarde); };
    const foutProces = fout => klaar(fout);
    const einde = code => klaar(new Error('kindproces stopte voor ' + type + ' (code ' + code + ')'));
    kindproces.on('message', bericht);
    kindproces.on('error', foutProces);
    kindproces.on('exit', einde);
  });
}

test('SQLite-grafsteen overleeft echte procesherstart, vormdefault en gewone save', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sqlite-grafsteen-herstart-'));
  try {
    maakGrafsteen(map, 'sessions');
    const voor = rij(map, 'sessions');
    assert.equal(Number(voor.deleted), 1, 'proces A heeft de collectie gewist');

    const na = kind(map, `
      const db = require('./server/db');
      db.load();
      const ontbrakNaLoad = !Object.hasOwn(db.db.data, 'sessions');
      if (!db.db.data.sessions) db.db.data.sessions = {}; // initdata/deel1-basis.js
      db.save();                                           // een gewone latere request-save
      const { DatabaseSync } = require('node:sqlite');
      const sqlite = new DatabaseSync(process.env.RTG_DATA_DIR + '/store.db');
      const rij = sqlite.prepare("SELECT ver, deleted FROM kv WHERE key='sessions'").get();
      sqlite.close();
      console.log(JSON.stringify({ ontbrakNaLoad,
        bestaatNaSave: Object.hasOwn(db.db.data, 'sessions'),
        ver: Number(rij.ver), deleted: Number(rij.deleted) }));
    `);

    assert.equal(na.ontbrakNaLoad, true, 'de herstart past de grafsteen toe');
    assert.equal(na.bestaatNaSave, false, 'de gewone save neemt de grafsteen ook in RAM over');
    assert.equal(na.deleted, 1, 'de vormdefault heft de grafsteen niet op');
    assert.equal(na.ver, Number(voor.ver), 'een geweigerde herschepping maakt geen nieuwe versie');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('alleen collectiepoort met een echte mutatie herschept na herstart', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sqlite-grafsteen-herschep-'));
  try {
    maakGrafsteen(map, 'intrekkingen');
    const voor = rij(map, 'intrekkingen');
    const na = kind(map, `
      const db = require('./server/db');
      db.load();
      db.bewerkCollectie('intrekkingen', () => {});
      const { DatabaseSync } = require('node:sqlite');
      let sqlite = new DatabaseSync(process.env.RTG_DATA_DIR + '/store.db');
      const naNoop = sqlite.prepare("SELECT ver, deleted FROM kv WHERE key='intrekkingen'").get();
      sqlite.close();
      let basis;
      db.bewerkCollectie('intrekkingen', waarde => {
        basis = JSON.parse(JSON.stringify(waarde));
        waarde.nieuw = true;
      });
      sqlite = new DatabaseSync(process.env.RTG_DATA_DIR + '/store.db');
      const naMutatie = sqlite.prepare("SELECT ver, deleted FROM kv WHERE key='intrekkingen'").get();
      sqlite.close();
      console.log(JSON.stringify({ basis, naNoop: { ver: Number(naNoop.ver), deleted: Number(naNoop.deleted) },
        naMutatie: { ver: Number(naMutatie.ver), deleted: Number(naMutatie.deleted) },
        levend: db.db.data.intrekkingen }));
    `);

    assert.deepEqual(na.basis, {}, 'bewuste herschepping begint zonder gewiste inhoud');
    assert.deepEqual(na.naNoop, { ver: Number(voor.ver), deleted: 1 },
      'een collectiepoort-no-op is geen bewuste herschepping');
    assert.equal(na.naMutatie.deleted, 0);
    assert.ok(na.naMutatie.ver > Number(voor.ver), 'de mutatie commit op een nieuwe generatie');
    assert.deepEqual(na.levend, { nieuw: true });
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('concurrente stale writer kan een nieuwere grafsteen niet laten herrijzen', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sqlite-grafsteen-stale-'));
  kind(map, `
    const db = require('./server/db');
    db.db.data = { intrekkingen: { geheim: 'oude inhoud' }, behouden: { ok: true } };
    db.save();
    console.log(JSON.stringify({ klaar: true }));
  `);

  const stale = spawn(process.execPath, ['-e', `
    const db = require('./server/db');
    db.load();
    process.send({ type: 'ready', zag: db.db.data.intrekkingen });
    process.on('message', bericht => {
      if (!bericht || bericht.type !== 'save') return;
      db.db.data.intrekkingen.lokaleNaloop = 'mag niet herrijzen';
      db.save();
      const { DatabaseSync } = require('node:sqlite');
      const sqlite = new DatabaseSync(process.env.RTG_DATA_DIR + '/store.db');
      const rij = sqlite.prepare("SELECT ver, deleted FROM kv WHERE key='intrekkingen'").get();
      sqlite.close();
      process.send({ type: 'done', deleted: Number(rij.deleted),
        bestaatInRam: Object.hasOwn(db.db.data, 'intrekkingen') });
      process.exit(0);
    });
  `], { cwd: ROOT, env: omgeving(map), stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let stderr = '';
  stale.stderr.on('data', stuk => { stderr += stuk; });
  try {
    const gereed = await wachtBericht(stale, 'ready');
    assert.deepEqual(gereed.zag, { geheim: 'oude inhoud' }, 'proces A heeft de oude werkkopie');

    kind(map, `
      const db = require('./server/db');
      db.load();
      delete db.db.data.intrekkingen;
      db.save();
      console.log(JSON.stringify({ klaar: true }));
    `);
    assert.equal(Number(rij(map, 'intrekkingen').deleted), 1, 'proces B commit de grafsteen');

    const antwoord = wachtBericht(stale, 'done');
    stale.send({ type: 'save' });
    const na = await antwoord;
    assert.equal(na.deleted, 1, 'de stale save laat de grafsteen staan');
    assert.equal(na.bestaatInRam, false, 'proces A neemt de verwijdering over');
  } finally {
    if (stale.exitCode == null && stale.signalCode == null) stale.kill('SIGKILL');
    fs.rmSync(map, { recursive: true, force: true });
  }
  assert.equal(stderr, '', 'stale writer schreef onverwacht naar stderr');
});

test('SQLite-ledger respecteert de collectiegrafsteen bij productie-topup na herstart', t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sqlite-ledger-wisgrens-'));
  function ledgerKind(code) {
    const uit = spawnSync(process.execPath, ['-e', code], {
      cwd: ROOT, env: { ...omgeving(map), NODE_ENV: 'test', NODE_NO_WARNINGS: '1',
        RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '',
        TX_LEDGER_SQLITE: '1', TX_RAM_BOEKINGEN: '2', TX_RAM_PAYBOEKINGEN: '2',
        TX_TOPUP_BROK: '1', TX_VEEG_MS: '3600000', RTG_POLL_MS: '60000' },
      encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024
    });
    assert.equal(uit.status, 0, 'ledger-kindproces faalde:\n' + uit.stderr + uit.stdout);
    const regels = uit.stdout.trim().split('\n').filter(Boolean);
    return { ...JSON.parse(regels.at(-1)), log: regels.slice(0, -1), waarschuwingen: uit.stderr };
  }
  try {
    const gemaakt = ledgerKind(`
      const db = require('./server/db');
      const tx = require('./server/db/tx');
      const ledger = require('./server/db/tx/ledger');
      const { NAMEN } = require('./server/db/tx/collecties');
      (async () => {
        const boeking = { ref: 'WIS-BOEKING', supplierCode: 'wis-zaak', customerKey: 'wis-lid',
          status: 'bevestigd', at: '2026-01-01T10:00:00.000Z', total: 25 };
        db.db.data = Object.fromEntries(NAMEN.map(naam => [naam, []]));
        db.db.data.boekingen.push(boeking);
        db.save();
        const inKv = tx.boekingMetRef(boeking.ref)?.ref;
        // Voorbereiding schrijft via de echte ledger-eigenaar, zonder topup.
        await tx.initLedgerSqlite(require('./server/db/opslag'));
        await ledger.zet('boekingen', boeking);
        await ledger.zet('payBoekingen', { id: 'TOPUP-KLAAR', centen: 0, at: 1767261600000 });
        const inLedger = (await tx.txLedgerVanZaak('boekingen', 'wis-zaak')).map(b => b.ref);
        delete db.db.data.boekingen;
        db.save();
        tx.afrondLedger();
        console.log(JSON.stringify({ inKv, inLedger, actief: tx.txLedgerActief(),
          afwezig: !Object.hasOwn(db.db.data, 'boekingen') }));
        process.exit(0);
      })().catch(e => { console.error(e.stack); process.exit(1); });
    `);
    assert.equal(gemaakt.actief, true);
    assert.equal(gemaakt.inKv, 'WIS-BOEKING', 'de boeking bestond eerst in de echte KV/index');
    assert.deepEqual(gemaakt.inLedger, ['WIS-BOEKING'], 'de echte ledgerkopie is aanwezig');
    assert.equal(gemaakt.afwezig, true);
    const voor = rij(map, 'boekingen');
    assert.equal(Number(voor.deleted), 1, 'wissen commit een echte collectiegrafsteen');

    const na = ledgerKind(`
      const assert = require('node:assert/strict');
      const db = require('./server/db');
      const tx = require('./server/db/tx');
      const { NAMEN } = require('./server/db/tx/collecties');
      (async () => {
        assert.equal(NAMEN.at(-1), 'payBoekingen', 'fixturegrens: markering moet de laatste topup-collectie zijn');
        db.load();
        const afwezigNaLoad = !Object.hasOwn(db.db.data, 'boekingen');
        assert.equal(db.db.data.payBoekingen.length, 0, 'markering ontbreekt echt in de levende KV');
        const begin = performance.now();
        db.startSqliteSync(); // echte montage, inclusief de KV-metadatalezer zodra die bestaat
        while (!db.db.data.payBoekingen.some(b => b.id === 'TOPUP-KLAAR')) {
          assert.ok(performance.now() - begin < 2000, 'fixturegrens: topup-markering niet binnen twee seconden');
          await new Promise(resolve => setTimeout(resolve, 5));
        }
        const verstrekenMs = performance.now() - begin;
        assert.ok(verstrekenMs < 2000, 'fixturegrens: observatie moet voor eerste veeg (3000ms) en poll (60000ms) vallen');
        // Geen await tussen deze observatie en save: geen poll/veeg die het
        // resultaat kan maskeren. De markering komt NA de boekingen in topup.
        const voorSave = { afwezig: !Object.hasOwn(db.db.data, 'boekingen'),
          ref: tx.boekingMetRef('WIS-BOEKING')?.ref || null,
          zaak: tx.boekingenVanZaak('wis-zaak').map(b => b.ref) };
        db.save();
        const naSave = { afwezig: !Object.hasOwn(db.db.data, 'boekingen'),
          ref: tx.boekingMetRef('WIS-BOEKING')?.ref || null,
          zaak: tx.boekingenVanZaak('wis-zaak').map(b => b.ref) };
        const inLedger = (await tx.txLedgerVanZaak('boekingen', 'wis-zaak')).map(b => b.ref);
        console.log(JSON.stringify({ afwezigNaLoad, voorSave, naSave, inLedger,
          verstrekenMs, pollMs: Number(process.env.RTG_POLL_MS), markering: db.db.data.payBoekingen[0]?.id }));
        process.exit(0);
      })().catch(e => { console.error(e.stack); process.exit(1); });
    `);
    assert.equal(na.afwezigNaLoad, true, 'load past de grafsteen toe voor de start');
    assert.equal(na.markering, 'TOPUP-KLAAR', 'de laatste collectie bewijst echte herstelvoortgang');
    assert.ok(na.log.some(regel => regel.includes('[tx] 1 payBoekingen uit het grootboek teruggezet')),
      'de productielog bevestigt de laatste topup-publicatie');
    t.diagnostic(JSON.stringify({ grens: 'topup-voor-save-en-poll', verstrekenMs: na.verstrekenMs,
      pollMs: na.pollMs, log: na.log, waarschuwingen: na.waarschuwingen }));
    assert.deepEqual(na.inLedger, ['WIS-BOEKING'], 'de oude ledgerkopie blijft beschikbaar voor deze grensproef');
    assert.deepEqual(rij(map, 'boekingen'), voor, 'gewone save houdt ver en deleted exact intact');
    assert.deepEqual(na.naSave, { afwezig: true, ref: null, zaak: [] }, 'save laat geen gewiste boeking zichtbaar');
    assert.deepEqual(na.voorSave, { afwezig: true, ref: null, zaak: [] },
      'ook voor een latere save of poll mag topup geen gewiste boeking zichtbaar maken; ' + JSON.stringify(na));
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});
