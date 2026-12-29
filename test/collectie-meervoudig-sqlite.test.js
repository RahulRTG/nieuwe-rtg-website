'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const contract = { aanvragen: 'lijst', ontvangsten: 'kaart' };
const ROOT = path.join(__dirname, '..');

function fixture(kv = new DatabaseSync(':memory:'), bevestigWal = () => true) {
  kv.exec("CREATE TABLE IF NOT EXISTS kv(key TEXT PRIMARY KEY,val TEXT,ver INTEGER,deleted INTEGER DEFAULT 0); CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v INTEGER); INSERT OR IGNORE INTO meta VALUES('ver',0)");
  const db = { data: {}, writable: true }, laatsteJson = new Map(), toegepast = new Map();
  const s = {
    bump: kv.prepare("UPDATE meta SET v=v+1 WHERE k='ver'"), huidig: kv.prepare("SELECT v FROM meta WHERE k='ver'"),
    lees: kv.prepare('SELECT val,ver,deleted FROM kv WHERE key=?'),
    up: kv.prepare('INSERT INTO kv VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET val=excluded.val,ver=excluded.ver,deleted=0')
  };
  const bewerk = require('../server/db/collectie-sqlite')({ db, verbinding: () => kv,
    statements: () => s, uitStore: x => x, naarStore: x => x, laatsteJson, toegepast,
    voorcheck: { vergeet() {} }, mutaties: { vergeet() {} }, bevestigWal });
  return { kv, db, laatsteJson, toegepast, bewerk,
    rows: () => kv.prepare('SELECT * FROM kv ORDER BY key').all(),
    close: () => kv.close() };
}
function create(s, key = 'k') {
  if (s.ontvangsten[key]) return s.ontvangsten[key];
  const r = { id: key, at: '2026-10-22T00:00:00Z' };
  s.aanvragen.push(r); s.ontvangsten[key] = { id: key }; return s.ontvangsten[key];
}

test('SQLite: expliciete duurzame collectiecommit gebruikt FULL en herstelt beleid bij succes en fout', t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-collectie-full-'));
  const kv = new DatabaseSync(path.join(map, 'test.db'));
  kv.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL');
  let barrières = 0;
  let weiger = false;
  const f = fixture(kv, () => {
    barrières++;
    if (weiger) return false;
    const r = kv.prepare('PRAGMA wal_checkpoint(FULL)').get();
    return r.busy === 0 && r.checkpointed === r.log;
  });
  t.after(() => { f.close(); fs.rmSync(map, { recursive: true, force: true }); });
  const sync = () => kv.prepare('PRAGMA synchronous').get().synchronous;
  assert.deepEqual(f.bewerk(contract, s => {
    assert.equal(sync(), 2); return create(s);
  }, { duurzaam: true }), { id: 'k' });
  assert.equal(sync(), 1); assert.equal(barrières, 0);
  const voor = f.rows(), cache = JSON.stringify(f.db.data);
  assert.throws(() => f.bewerk(contract, s => {
    assert.equal(sync(), 2); create(s, 'fout'); throw Error('mislukt');
  }, { duurzaam: true }), /mislukt/);
  assert.deepEqual(f.rows(), voor); assert.equal(JSON.stringify(f.db.data), cache);
  assert.equal(sync(), 1);
  assert.deepEqual(f.bewerk(contract, s => create(s), { duurzaam: true }), { id: 'k' });
  assert.equal(barrières, 1); assert.equal(sync(), 1);
  weiger = true;
  assert.throws(() => f.bewerk(contract, s => create(s), { duurzaam: true }), /niet duurzaam bevestigd/);
  assert.equal(sync(), 1); assert.deepEqual(f.rows(), voor);
});

test('SQLite: getypeerde lege containers, no-op en bestaande stringpoort', t => {
  const f = fixture(); t.after(f.close);
  f.bewerk(contract, s => { assert.deepEqual(s.aanvragen, []); assert.deepEqual(s.ontvangsten, {}); });
  assert.deepEqual(f.db.data, {}); assert.equal(f.rows().length, 0);
  assert.deepEqual(f.bewerk(contract, s => create(s)), { id: 'k' });
  assert.equal(f.rows().length, 2); assert.equal(f.db.data.aanvragen.length, 1);
  f.bewerk('legacy', s => { s.waarde = 1; }); assert.equal(f.db.data.legacy.waarde, 1);
  fixture(f.kv).bewerk(contract, (s, meta) => {
    assert.deepEqual(meta.bestaat, { aanvragen: true, ontvangsten: true });
    assert.ok(Object.isFrozen(meta.bestaat));
  });
});

test('SQLite: falende tweede KV-write rolt eerste write, versies en cache samen terug', t => {
  const f = fixture(); t.after(f.close);
  f.kv.exec("CREATE TRIGGER fout BEFORE INSERT ON kv WHEN NEW.key='ontvangsten' BEGIN SELECT CASE WHEN (SELECT count(*) FROM kv WHERE key='aanvragen')=1 THEN RAISE(ABORT,'tweede na eerste') ELSE RAISE(ABORT,'eerste niet gezien') END; END");
  assert.throws(() => f.bewerk(contract, s => create(s)), /tweede na eerste/);
  assert.equal(f.rows().length, 0); assert.deepEqual(f.db.data, {});
  assert.equal(f.laatsteJson.size, 0); assert.equal(f.toegepast.size, 0);
  assert.equal(f.kv.prepare("SELECT v FROM meta WHERE k='ver'").get().v, 0);
  f.kv.exec('DROP TRIGGER fout'); assert.deepEqual(f.bewerk(contract, s => create(s)), { id: 'k' });
  const rows = f.rows(), data = JSON.stringify(f.db.data);
  assert.throws(() => f.bewerk(contract, s => { create(s, 'later'); throw Error('callback'); }), /callback/);
  assert.deepEqual(f.rows(), rows); assert.equal(JSON.stringify(f.db.data), data);
});

test('SQLite: verse worker zonder cache bewaart andere worker en lokaal pendingwerk', t => {
  const f = fixture(), g = fixture(f.kv); t.after(f.close);
  f.bewerk(contract, s => create(s));
  assert.deepEqual(g.bewerk(contract, s => create(s)), { id: 'k' });
  assert.equal(g.db.data.aanvragen.length, 1);
  g.bewerk(contract, s => create(s, 'extern'));
  create(f.db.data, 'lokaal'); // bestaande synchrone schrijver heeft nog niet geflusht
  f.bewerk(contract, s => {
    assert.deepEqual(s.aanvragen.map(x => x.id).sort(), ['extern', 'k', 'lokaal']);
    create(s, 'nieuw');
  });
  const derde = fixture(f.kv);
  derde.bewerk(contract, s => {
    assert.deepEqual(s.aanvragen.map(x => x.id).sort(), ['extern', 'k', 'lokaal', 'nieuw']);
    assert.equal(Object.keys(s.ontvangsten).length, 4);
  });
});

test('SQLite: grafsteen en corrupte DB/live/callbackcontainers weigeren vóór publicatie', t => {
  const f = fixture(); t.after(f.close); f.bewerk(contract, s => create(s));
  const before = JSON.stringify(f.db.data); let calls = 0;
  f.kv.prepare("UPDATE kv SET deleted=1,val=NULL,ver=ver+100 WHERE key='ontvangsten'").run();
  const rows = f.rows();
  assert.throws(() => f.bewerk(contract, () => calls++), { code: 'COLLECTIE_VERWIJDERD' });
  assert.equal(calls, 0); assert.deepEqual(f.rows(), rows); assert.equal(JSON.stringify(f.db.data), before);
  f.kv.prepare("UPDATE kv SET deleted=0,val='[]' WHERE key='ontvangsten'").run();
  assert.throws(() => f.bewerk(contract, () => calls++), { code: 'COLLECTIE_TYPE' });
  f.kv.prepare("UPDATE kv SET val='{}' WHERE key='ontvangsten'").run();
  f.db.data.aanvragen = {};
  assert.throws(() => f.bewerk(contract, () => calls++), { code: 'COLLECTIE_TYPE' });
  assert.equal(calls, 0);
  const g = fixture(f.kv), rowsBefore = g.rows();
  assert.throws(() => g.bewerk(contract, s => { s.aanvragen = {}; }), { code: 'COLLECTIE_TYPE' });
  assert.deepEqual(g.rows(), rowsBefore); assert.deepEqual(g.db.data, {});
});

test('SQLite: bestaande nog ongeflushte lokale lijst commit mee met een nieuwe ontvangst', t => {
  const f = fixture(); t.after(f.close);
  f.db.data.aanvragen = [{ id: 'al-lokaal' }];
  f.bewerk(contract, s => {
    assert.equal(s.aanvragen[0].id, 'al-lokaal');
    s.ontvangsten.k = { id: s.aanvragen[0].id };
  });
  const rijen = f.rows();
  assert.equal(rijen.length, 2, 'geen duurzame receipt naar een nog alleen lokale lijst');
  assert.deepEqual(JSON.parse(rijen.find(r => r.key === 'aanvragen').val), [{ id: 'al-lokaal' }]);
});

function kind(code, env) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['-e', code], { cwd: ROOT, env }); let out = '', err = '';
    p.stdout.on('data', x => { out += x; }); p.stderr.on('data', x => { err += x; });
    p.on('error', reject); p.on('exit', n => n === 0 ? resolve(JSON.parse(out.trim().split(/\r?\n/).at(-1))) : reject(Error(err || out)));
  });
}
test('SQLite: twee echte processen op dezelfde opslag creëren samen één effect en herstart replayt', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-multi-slot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '', RTG_DATA_DIR: dir, RTG_ENC_KEY: '' };
  const load = "const d=require('./server/db');d.load();";
  const init = spawnSync(process.execPath, ['-e', load], { cwd: ROOT, env, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const code = load + "const r=d.bewerkCollectie({multiLijst:'lijst',multiBewijs:'kaart'},s=>{if(s.multiBewijs.k)return s.multiBewijs.k;const x={id:require('node:crypto').randomUUID()};s.multiLijst.push(x);s.multiBewijs.k=x;return x;});console.log(JSON.stringify(r));";
  const r = await Promise.all([kind(code, env), kind(code, env)]);
  assert.deepEqual(r[0], r[1]);
  assert.deepEqual(await kind(code, env), r[0]);
  const stand = await kind(load + "console.log(JSON.stringify(d.bewerkCollectie({multiLijst:'lijst',multiBewijs:'kaart'},s=>({n:s.multiLijst.length,m:Object.keys(s.multiBewijs).length}))));", env);
  assert.deepEqual(stand, { n: 1, m: 1 });
});

const kloon = x => JSON.parse(JSON.stringify(x));
/* DE TEKSTREGEL VAN HET GEWONE PAD (server/db/collectie-sqlite.js, de regel
   na liveJson), met een gewone bewerker en dus buiten het snelpad. Een
   levende collectie die geen tekst oplevert, hier door een toJSON die ERBIJ
   hangt aan Object.prototype en voor de collectie undefined geeft, gooit
   COLLECTIE_TYPE in de string- en in de getypeerde poort. In de stringpoort
   ook als db.data de collectie niet zelf draagt en haar waarde ERBIJ hangt
   aan Object.prototype; de getypeerde poort weigert zo'n naam al in haar
   contract (COLLECTIE_CONTRACT). Rij en versie blijven staan; zonder de
   regel werd de levende waarde een lege kaart en wiste de samenvoeging
   record a. Een levende null gooit niet: de stringpoort leest hem zoals een
   verdwenen collectie. */
test('SQLite: een levende collectie zonder tekst gooit COLLECTIE_TYPE in de string- en de getypeerde poort, een levende null niet', async t => {
  const zonderTekst = function () { return Object.hasOwn(this, 'a') && this.a && this.a.id === 'a' && !Object.hasOwn(this, 'id') ? undefined : this; };
  const begin = { proef: { a: { id: 'a', n: 1 } } };
  for (const [vorm, sleutel, werk] of [
    ['stringpoort', 'proef', v => { v.b = { id: 'b' }; }],
    ['getypeerde poort', { proef: 'kaart' }, w => { w.proef.b = { id: 'b' }; }]]) {
    for (const waar of ['eigen sleutel', 'geerfde waarde']) {
      await t.test(vorm + ', ' + waar, st => {
        const p = require('./lib/audit-rijen-fixture')(st, kloon(begin));
        const stand = () => ({ rij: p.lees('proef'), ver: p.conn.prepare("SELECT ver FROM kv WHERE key='proef'").get().ver });
        const voor = stand();
        if (waar === 'geerfde waarde') {
          delete p.db.data.proef;
          Object.defineProperty(Object.prototype, 'proef', { configurable: true, writable: true, value: kloon(begin.proef) });
        }
        Object.defineProperty(Object.prototype, 'toJSON', { configurable: true, writable: true, value: zonderTekst });
        let fout = null;
        try { p.bewerkCollectie(sleutel, werk); } catch (e) { fout = { code: e.code, bericht: e.message }; }
        finally { delete Object.prototype.toJSON; delete Object.prototype.proef; }
        assert.deepEqual(fout, vorm === 'getypeerde poort' && waar === 'geerfde waarde'
          ? { code: 'COLLECTIE_CONTRACT', bericht: 'Ongeldige collectienaam of type; gebruik lijst, kaart of teller.' }
          : { code: 'COLLECTIE_TYPE', bericht: 'De collectie proef is niet als tekst te bewaren.' });
        assert.deepEqual(stand(), voor, 'rij en versie blijven staan');
      });
    }
  }
  const na = {};
  for (const live of ['null', 'verdwenen']) {
    await t.test('stringpoort, levende collectie ' + live, st => {
      const p = require('./lib/audit-rijen-fixture')(st, kloon(begin));
      if (live === 'null') p.db.data.proef = null; else delete p.db.data.proef;
      assert.doesNotThrow(() => p.bewerkCollectie('proef', v => { v.b = { id: 'b' }; }));
      na[live] = { rij: p.lees('proef'), live: kloon(p.db.data.proef) };
    });
  }
  assert.deepEqual(na.null, na.verdwenen, 'een levende null leest de stringpoort als een verdwenen collectie');
  assert.deepEqual(na.null.rij, { b: { id: 'b' } }, 'en de bewerker landt');
});

const sqPaarType = { ontvangst: 'kaart', binding: 'kaart' };
const sqBegin = { ontvangst: { k: { id: 'r', stand: 1 }, ander: 'behouden' }, binding: { k: { ref: 'r', stand: 1 }, ander: 7 } };
const sqVolgende = { ontvangst: { ...sqBegin.ontvangst, k: { id: 'r', stand: 2 } }, binding: { ...sqBegin.binding, k: { ref: 'r', stand: 2 } } };
function sqOpties(...standen) {
  return { duurzaam: true, vergelijk: { entries: { ontvangst: 'k', binding: 'k' },
    verwacht: (standen.length ? standen : [sqBegin]).map(s => Object.fromEntries(Object.keys(sqPaarType)
      .map(k => [k, { aanwezig: true, waarde: kloon(s[k].k) }]))) } };
}
function sqPaar(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-fysiek-paar-')), file = path.join(dir, 'paar.db');
  const kv = new DatabaseSync(file); kv.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL');
  const f = fixture(kv);
  f.bewerk(sqPaarType, w => { for (const k of Object.keys(sqPaarType)) w[k] = kloon(sqBegin[k]); });
  const fysiek = () => {
    const r = new DatabaseSync(file);
    try { return r.prepare('SELECT * FROM kv ORDER BY key').all(); } finally { r.close(); }
  };
  const lokaal = () => kloon({ data: f.db.data, json: [...f.laatsteJson], versies: [...f.toegepast] });
  t.after(() => { f.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  return { ...f, fysiek, lokaal, file };
}
function sqWijzig(w) { for (const k of Object.keys(sqPaarType)) w[k].k = kloon(sqVolgende[k].k); return kloon(w.ontvangst.k); }

test('SQLite fysiek paar: verse reader, stale schone cache en identieke bevestigde winnaar', t => {
  const f = sqPaar(t), tweede = fixture(f.kv), voor = f.fysiek();
  assert.deepEqual(tweede.bewerk(sqPaarType, (w, meta) => {
    assert.equal(meta.vergelijking, 0); return sqWijzig(w);
  }, sqOpties(sqBegin, sqVolgende)), sqVolgende.ontvangst.k);
  assert.deepEqual(f.db.data, sqBegin, 'eerste instantie heeft nog haar schone oude cache');
  assert.deepEqual(f.bewerk(sqPaarType, (w, meta) => {
    assert.equal(meta.vergelijking, 1, 'hele fysieke winnaar matcht één alternatief'); return kloon(w.ontvangst.k);
  }, sqOpties(sqBegin, sqVolgende)), sqVolgende.ontvangst.k);
  assert.deepEqual(f.db.data, sqVolgende);
  for (const r of f.fysiek()) {
    assert.deepEqual(JSON.parse(r.val), sqVolgende[r.key]);
    assert.ok(r.ver > voor.find(x => x.key === r.key).ver);
    assert.equal(f.toegepast.get(r.key), r.ver); assert.equal(f.laatsteJson.get(r.key), r.val);
  }
});

test('SQLite fysiek paar: ontbrekend, gewist, corrupt, afwijkend en lokaal bewijs weigert zonder effect', async t => {
  const gevallen = {
    'ontbrekende fysieke kaart': f => f.kv.prepare("DELETE FROM kv WHERE key='binding'").run(),
    'ontbrekende entry': f => f.kv.prepare("UPDATE kv SET val='{}' WHERE key='binding'").run(),
    grafsteen: f => f.kv.prepare("UPDATE kv SET deleted=1 WHERE key='binding'").run(),
    'corrupt type': f => f.kv.prepare("UPDATE kv SET val='[]' WHERE key='binding'").run(),
    'corrupt JSON': f => f.kv.prepare("UPDATE kv SET val='{' WHERE key='binding'").run(),
    'ongeldige versie': f => f.kv.prepare("UPDATE kv SET ver=0 WHERE key='binding'").run(),
    'afwijkend paar': f => f.kv.prepare("UPDATE kv SET val=? ,ver=ver+100 WHERE key='binding'").run(JSON.stringify({ k: { ref: 'ander' } })),
    'alleen RAM': f => f.kv.exec('DELETE FROM kv'),
    'ongebonden RAM': f => { f.laatsteJson.clear(); f.toegepast.clear(); },
    'cache zonder versie': f => f.toegepast.clear(),
    'dirty doelentry': f => { f.db.data.ontvangst.k.stand = 99; },
    'dirty onafhankelijke entry': f => { f.db.data.binding.lokaal = 'nog niet bewaard'; },
    'lokale verwijdering': f => { delete f.db.data.binding; }
  };
  for (const [naam, wijzig] of Object.entries(gevallen)) await t.test(naam, st => {
    const f = sqPaar(st); wijzig(f);
    const voor = { fysiek: f.fysiek(), lokaal: f.lokaal() }; let callback = 0;
    assert.throws(() => f.bewerk(sqPaarType, w => { callback++; return sqWijzig(w); }, sqOpties()), e => e.collectieCommit === 'afgewezen');
    assert.equal(callback, 0); assert.deepEqual({ fysiek: f.fysiek(), lokaal: f.lokaal() }, voor);
  });
});

test('SQLite fysiek paar: callbackfout, thenable en buiten-schrijfsetmutatie houden beide bronnen gelijk', async t => {
  for (const [naam, werk] of [
    ['worp', w => { sqWijzig(w); throw Error('callback'); }],
    ['thenable', w => { sqWijzig(w); return { then() {} }; }],
    ['ander entry wijzigen', w => { sqWijzig(w); w.binding.ander++; }],
    ['doelentry verwijderen', w => { delete w.binding.k; }]
  ]) await t.test(naam, st => {
    const f = sqPaar(st), voor = { fysiek: f.fysiek(), lokaal: f.lokaal() };
    assert.throws(() => f.bewerk(sqPaarType, werk, sqOpties()), e => e.collectieCommit === 'afgewezen');
    assert.deepEqual({ fysiek: f.fysiek(), lokaal: f.lokaal() }, voor);
  });
});

// SQLite heeft hier geen automatische domeinauditmontage. De echte SQL-trigger
// bewijst alleen dat haar spoor plus beide KV-writes één rollbackgrens delen.
test('SQLite fysiek paar: tweede-kaartfout en SQL-audittriggerfout rollen gezamenlijk terug', async t => {
  for (const grens of ['tweede-kaart', 'audittrigger']) await t.test(grens, st => {
    const f = sqPaar(st), voor = { fysiek: f.fysiek(), lokaal: f.lokaal() };
    f.kv.exec("CREATE TABLE proef_spoor(naam TEXT); CREATE TRIGGER spoor AFTER UPDATE ON kv BEGIN INSERT INTO proef_spoor VALUES(NEW.key); END");
    if (grens === 'tweede-kaart') f.kv.exec("CREATE TRIGGER fout BEFORE UPDATE ON kv WHEN NEW.key='ontvangst' BEGIN SELECT CASE WHEN (SELECT val FROM kv WHERE key='binding') LIKE '%\"stand\":2%' THEN RAISE(ABORT,'tweede kaart na eerste') ELSE RAISE(ABORT,'eerste niet bereikt') END; END");
    else f.kv.exec("CREATE TRIGGER fout BEFORE INSERT ON proef_spoor WHEN NEW.naam='ontvangst' BEGIN SELECT RAISE(ABORT,'audittrigger weigert'); END");
    assert.throws(() => f.bewerk(sqPaarType, sqWijzig, sqOpties()), /tweede kaart na eerste|audittrigger weigert/);
    assert.deepEqual({ fysiek: f.fysiek(), lokaal: f.lokaal() }, voor);
    assert.equal(f.kv.prepare('SELECT count(*) AS n FROM proef_spoor').get().n, 0);
  });
});

test('SQLite fysiek paar: antwoordverlies na echte COMMIT is onzeker, herlezing behoudt de winnaar', t => {
  const f = sqPaar(t), voor = f.lokaal(), exec = f.kv.exec.bind(f.kv);
  f.kv.exec = sql => { const r = exec(sql); if (sql === 'COMMIT') throw Error('gecontroleerd antwoordverlies'); return r; };
  try {
    assert.throws(() => f.bewerk(sqPaarType, sqWijzig, sqOpties()), { collectieCommit: 'onbekend', herlezen: true });
  } finally { f.kv.exec = exec; }
  assert.deepEqual(f.lokaal(), voor, 'geen schijnpublicatie uit een verloren bevestiging');
  for (const r of f.fysiek()) assert.deepEqual(JSON.parse(r.val), sqVolgende[r.key]);
  assert.deepEqual(f.bewerk(sqPaarType, (w, meta) => {
    assert.equal(meta.vergelijking, 1); return kloon(w.ontvangst.k);
  }, sqOpties(sqBegin, sqVolgende)), sqVolgende.ontvangst.k);
  assert.deepEqual(f.db.data, sqVolgende);
});

test('SQLite fysiek paar: geweigerd callbackwerk verschijnt niet via gewone save of herstart', t => {
  const p = require('./lib/audit-rijen-fixture')(t, kloon(sqBegin));
  const voor = p.conn.prepare("SELECT key,val,ver,deleted FROM kv WHERE key IN ('binding','ontvangst') ORDER BY key").all();
  assert.throws(() => p.bewerkCollectie(sqPaarType, w => {
    sqWijzig(w); w.binding.ander = 'buiten schrijfset';
  }, sqOpties()), { code: 'COLLECTIE_VERGELIJK_SCHRIJFSET' });
  p.save();
  assert.deepEqual(p.conn.prepare("SELECT key,val,ver,deleted FROM kv WHERE key IN ('binding','ontvangst') ORDER BY key").all(), voor);
  const kind = p.kind("const p=require('./server/db');p.load();console.log(JSON.stringify({binding:p.db.data.binding,ontvangst:p.db.data.ontvangst}));");
  assert.equal(kind.status, 0, kind.stderr);
  assert.deepEqual(JSON.parse(kind.stdout.trim().split(/\r?\n/).at(-1)), sqBegin);
});

test('SQLite: expliciete afwijzing bewaart geen mutatie, versie of cache', t => {
  const f = fixture(); t.after(f.close);
  f.bewerk(contract, s => create(s));
  const rows = f.rows(), data = JSON.stringify(f.db.data), versies = [...f.toegepast];
  const afwijzing = require('../server/db/collectie-afwijzing');
  const r = f.bewerk(contract, s => {
    create(s, 'ongewenst'); afwijzing.weiger({ status: 409, error: 'Afgewezen.' });
  });
  assert.equal(afwijzing.uitkomst(r).status, 409);
  assert.deepEqual(f.rows(), rows); assert.equal(JSON.stringify(f.db.data), data);
  assert.deepEqual([...f.toegepast], versies);
  assert.deepEqual(f.bewerk(contract, s => create(s, 'volgende')), { id: 'volgende' });
});

for (const grens of ['BEGIN IMMEDIATE', 'COMMIT', 'ROLLBACK'])
  test('SQLite: oude afwijzing is geen bevestiging bij ' + grens, t => {
    const f = fixture(); t.after(f.close);
    const afwijzing = require('../server/db/collectie-afwijzing'); let oud;
    const r = f.bewerk(contract, () => {
      try { afwijzing.weiger({ status: 409 }); } catch (e) { oud = e; throw e; }
    });
    assert.equal(afwijzing.uitkomst(r).status, 409);
    const exec = f.kv.exec.bind(f.kv);
    f.kv.exec = sql => { if (sql === grens) throw oud; return exec(sql); };
    try {
      assert.throws(() => f.bewerk(contract, s => {
        create(s); if (grens === 'ROLLBACK') throw oud;
      }), e => e === oud);
      assert.equal(afwijzing.uitkomst(oud), null);
    } finally { f.kv.exec = exec; try { exec('ROLLBACK'); } catch (_) {} }
  });

/* WAT NIET VERANDERDE, WORDT NIET OPNIEUW SAMENGEVOEGD. Een factuur leest ook alle
   zaken; die per factuur ontleden, keuren en vergelijken hield de lus tot 90 ms vast.
   De afkorting mag alleen als zij letterlijk hetzelfde oplevert. */
test('SQLite: een ongewijzigde collectie gaat ongemoeid mee, en alles wat wel verschilt loopt het volle pad', t => {
  const f = fixture(); t.after(f.close);
  f.bewerk(contract, s => { create(s, 'a'); create(s, 'b'); });
  const live = f.db.data.aanvragen, rij = f.rows()[0];
  f.bewerk(contract, s => { s.ontvangsten.c = { id: 'c' }; });
  assert.equal(f.db.data.aanvragen, live, 'dezelfde lijst bleef staan');
  assert.deepEqual(f.rows()[0], rij, 'geen nieuwe versie'); assert.ok(f.db.data.ontvangsten.c);
  // de bewerker krijgt een eigen kopie: wat hij aanraakt en teruggooit, raakt live niet
  assert.throws(() => f.bewerk(contract, s => { s.aanvragen[0].id = 'x'; throw Error('terug'); }), /terug/);
  assert.equal(f.db.data.aanvragen[0].id, 'a');
  // lokaal openstaand werk gaat mee, en een andere schrijver ook
  live.push({ id: 'lokaal' });
  f.bewerk(contract, s => { assert.deepEqual(s.aanvragen.map(x => x.id), ['a', 'b', 'lokaal']); });
  const g = fixture(f.kv); g.bewerk(contract, s => { create(s, 'ander'); });
  f.bewerk(contract, s => { assert.deepEqual(s.aanvragen.map(x => x.id), ['a', 'b', 'lokaal', 'ander']); });
  assert.equal(f.db.data.aanvragen.length, 4);
  // en wat er live bijkomt terwijl de bewerker schrijft, gaat bij de publicatie niet verloren
  f.bewerk(contract, s => { create(s, 'commit'); f.db.data.aanvragen.push({ id: 'intussen' }); });
  assert.deepEqual(f.db.data.aanvragen.map(x => x.id).sort(), ['a', 'ander', 'b', 'commit', 'intussen', 'lokaal']);
});

test('SQLite: een rij die de keuring niet haalt wordt geweigerd, ook na een goede tekst en ook twee keer', t => {
  const f = fixture(); t.after(f.close); f.bewerk(contract, s => { create(s); });
  const goed = f.rows();
  for (const val of ['[{"id":1e999}]', '[{"id":"k","constructor":1}]', '{"id":"k"}']) {
    f.kv.prepare("UPDATE kv SET val=? WHERE key='aanvragen'").run(val); f.laatsteJson.set('aanvragen', val);
    for (let i = 0; i < 2; i++) assert.throws(() => f.bewerk(contract, () => assert.fail('de bewerker mag niet draaien')), e => e.code === 'COLLECTIE_TYPE', val);
  }
  f.kv.prepare("UPDATE kv SET val=? WHERE key='aanvragen'").run(goed[0].val); f.laatsteJson.set('aanvragen', goed[0].val);
  // dezelfde tekst onder een ander type is een andere vraag
  assert.throws(() => f.bewerk({ aanvragen: 'kaart' }, () => 1), e => e.code === 'COLLECTIE_TYPE');
  // en een levende waarde die niet te bewaren is, zakt ook als haar tekst gelijk is aan de rij
  f.db.data.aanvragen[0].weg = undefined;
  assert.throws(() => f.bewerk(contract, () => 1), e => e.code === 'COLLECTIE_TYPE');
});

/* VASTE COLLECTIES (server/db/collectie-vast.js). De maat is steeds het gewone
   type: dezelfde stappen moeten dezelfde rijen en dezelfde levende stand geven. */
const VAST = { regels: 'vastelijst', kaart: 'vastekaart' }, LOS = { regels: 'lijst', kaart: 'kaart' };
const regel = i => ({ id: 'r' + i, n: i, tekst: 'é"\\' + i, diep: { a: [1, null, { b: i }] } });
function gevuld(n) {
  const f = fixture();
  f.bewerk(LOS, w => { for (let i = 0; i < n; i++) { w.regels.push(regel(i)); w.kaart['k' + i] = regel(i); } });
  return f;
}

test('SQLite: een vaste collectie geeft dezelfde rijen en levende stand als het gewone type', t => {
  let zaad = 20261228; const lot = n => (zaad = (zaad * 1103515245 + 12345) % 2147483648) % n;
  const a = gevuld(6), b = gevuld(6); t.after(() => { a.close(); b.close(); });
  const los = x => JSON.parse(JSON.stringify(x));
  for (let i = 100; i < 500; i++) {
    const daad = lot(9), plek = lot(8);
    const stap = w => {
      const ks = Object.keys(w.kaart);
      if (daad === 0) w.regels.unshift(regel(i));
      if (daad === 1) { w.regels.push(regel(i)); w.kaart['k' + i] = regel(i); }
      if (daad === 2 && w.regels.length > 3) w.regels.splice(plek % w.regels.length, 1);
      if (daad === 3 && ks.length > 3) delete w.kaart[ks[plek % ks.length]];
      if (daad === 4 && w.regels.length) w.regels[plek % w.regels.length] = { ...los(w.regels[plek % w.regels.length]), n: i };
      if (daad === 5) w.regels.splice(plek % (w.regels.length + 1), 0, i, 'x' + i, null, true, regel(i));
      if (daad === 6) w.regels.reverse();
      if (daad === 7) w.kaart[String(plek)] = regel(i); // getalsleutels komen in JSON vooraan
      return [w.regels.length, Object.keys(w.kaart)];
    };
    // soms ligt er lokaal werk klaar, soms schreef een ander proces
    const eerst = lot(4);
    for (const f of [a, b]) {
      if (eerst === 0) f.db.data.kaart['lokaal' + i] = regel(i);
      if (eerst === 1) {
        const r = f.kv.prepare("SELECT val FROM kv WHERE key='regels'").get(), v = JSON.parse(r.val);
        v.splice(plek % (v.length + 1), 0, regel(i + 1000));
        f.kv.prepare("UPDATE meta SET v=v+1 WHERE k='ver'").run();
        f.kv.prepare("UPDATE kv SET val=?,ver=(SELECT v FROM meta WHERE k='ver') WHERE key='regels'").run(JSON.stringify(v));
      }
    }
    assert.deepEqual(a.bewerk(VAST, stap), b.bewerk(LOS, stap), 'uitkomst bij stap ' + i);
    assert.deepEqual(a.rows(), b.rows(), 'rijen bij stap ' + i + ' daad ' + daad);
    assert.equal(JSON.stringify(a.db.data), JSON.stringify(b.db.data), 'levende stand bij stap ' + i);
    assert.deepEqual([...a.laatsteJson], [...b.laatsteJson]);
  }
  // Geen bevroren deel in de levende data: gewone code wijzigt haar daarna.
  a.bewerk(VAST, w => { w.regels.push(regel(9999)); });
  const bevroren = x => x && typeof x === 'object' && (Object.isFrozen(x) || Object.values(x).some(bevroren));
  assert.equal(bevroren(a.db.data.regels) || bevroren(a.db.data.kaart), false);
});

test('SQLite: een bestaande regel in een vaste collectie wijzigen rolt alles terug', t => {
  const f = gevuld(4); t.after(() => f.close());
  const rijen = f.rows(), live = JSON.stringify(f.db.data);
  for (const fout of [w => { w.regels[1].n = 7; }, w => { w.regels[1].diep.a.push(2); }, w => { delete w.kaart.k1.id; },
    w => { w.regels.push({ id: 'x', leeg: undefined }); }, w => { w.kaart.x = { toJSON() { return 1; } }; }])
    assert.throws(() => f.bewerk(VAST, w => { w.regels.unshift(regel(50)); fout(w); }));
  assert.deepEqual(f.rows(), rijen); assert.equal(JSON.stringify(f.db.data), live);
  // De voorraad van een teruggerolde poging geldt daarna niet als bron.
  f.bewerk(VAST, w => { assert.deepEqual(w.regels.map(r => r.id), ['r0', 'r1', 'r2', 'r3']); });
});

test('SQLite: onbevestigd lokaal werk en een vergelijking gaan niet langs een vaste collectie', t => {
  const f = gevuld(2); t.after(() => f.close());
  f.db.data.regels[0].n = 77;
  f.bewerk(VAST, w => { assert.equal(w.regels[0].n, 77); w.regels.push(regel(3)); });
  assert.equal(JSON.parse(f.rows().find(r => r.key === 'regels').val)[0].n, 77);
  assert.throws(() => f.bewerk(VAST, () => {}, { duurzaam: true, vergelijk: { entries: {}, verwacht: [] } }), { code: /COLLECTIE_VERGELIJK/ });
});

test('SQLite: een beschadigde of onbruikbare rij wordt ook via de voorraad geweigerd', t => {
  const f = gevuld(3); t.after(() => f.close());
  f.bewerk(VAST, w => { w.regels.push(regel(3)); });
  const goed = f.kv.prepare("SELECT val FROM kv WHERE key='regels'").get().val;
  const zet = val => f.kv.prepare("UPDATE kv SET val=? WHERE key='regels'").run(val);
  const eerste = JSON.stringify(regel(0)), los = goed.slice(0, -1);
  for (const val of [los + ',]', '[,' + goed.slice(1), goed.replace(eerste + ',', eerste + ',,'), los, los + ',{"n":1e999}]',
    los + ',{"toJSON":1}]', los + ',{"diep":{"constructor":1}}]']) {
    zet(val);
    // Kan de levende stand dezelfde tekst dragen, dan loopt dit de kortste weg.
    f.laatsteJson.set('regels', val);
    try { f.db.data.regels = JSON.parse(val); } catch (e) { /* geen JSON: alleen de rij is stuk */ }
    assert.throws(() => f.bewerk(VAST, w => { w.regels.unshift(regel(9)); }), undefined, val.slice(-40));
    assert.equal(f.kv.prepare("SELECT val FROM kv WHERE key='regels'").get().val, val, 'de rij blijft staan voor herstel');
  }
});

/* DE GROEIWACHT. Tijd meten hangt aan de machine; dit telt het werk zelf: hoeveel
   tekst er wordt ontleed als er een regel bijkomt. Bij het gewone type groeit dat
   met de administratie mee (428 ms per factuur bij 20.000 stuks). */
test('SQLite: een regel toevoegen aan een vaste collectie ontleedt de bestaande regels niet opnieuw', t => {
  const gemeten = (n, vorm) => {
    const f = gevuld(n), parse = JSON.parse; let tekens = 0;
    f.bewerk(vorm, w => { w.regels.unshift(regel(n)); });
    JSON.parse = (s, ...r) => { tekens += String(s).length; return parse(s, ...r); };
    try { f.bewerk(vorm, w => { w.regels.unshift(regel(n + 1)); }); } finally { JSON.parse = parse; f.close(); }
    return tekens;
  };
  const klein = gemeten(50, VAST), groot = gemeten(2000, VAST);
  assert.ok(groot < klein + 200, `vast: ${klein} tekens bij 50 regels, ${groot} bij 2000`);
  assert.ok(gemeten(2000, LOS) > 100000, 'de teller ziet het gewone type wel groeien');
});

/* Na de commit wordt de levende stand niet nog eens geserialiseerd als het
   wijzigingsnummer gelijk bleef. Wat de bewerker intussen WEL langs db.data
   schreef, moet dus blijven, precies zoals bij het gewone type. */
test('SQLite: een levende wijziging tijdens de bewerker blijft bij een vaste collectie behouden', t => {
  const { bewaak, isBewaakt } = require('../server/db/mutatietracker');
  const doe = vorm => {
    const f = gevuld(6); t.after(() => f.close());
    f.db.data = bewaak(f.db.data); assert.equal(isBewaakt(f.db.data), true);
    f.bewerk(vorm, w => {
      f.db.data.regels[2].los = 'lokaal'; // een ander stuk code, via de gewone weg
      f.db.data.regels.push(regel(70)); f.db.data.kaart.erbij = { id: 'erbij' };
      w.regels.push(regel(7));
    });
    const eerst = JSON.stringify(f.db.data);
    f.bewerk(vorm, w => { w.regels.push(regel(8)); }); // zonder tussenwerk: de korte weg
    return [eerst, JSON.stringify(f.db.data), f.rows().map(r => [r.key, r.val])];
  };
  const vast = doe(VAST), gewoon = doe(Object.fromEntries(Object.entries(VAST).map(([k, v]) => [k, v.replace('vaste', '')])));
  assert.match(vast[0], /"los":"lokaal"/); assert.match(vast[0], /"r70"/); assert.match(vast[0], /"erbij"/);
  assert.deepEqual(vast, gewoon);
});

/* payIdem begint met de sleutelring van RTG Pay en groeit achteraan. Tussen twee
   betalingen verandert er dus iets aan BEIDE kanten; ook dan blijft de rest dicht. */
test('SQLite: een kaart die vooraan en achteraan wijzigt ontleedt het midden niet opnieuw', t => {
  const vorm = { kaart: 'vastekaart' }, gemeten = n => {
    const f = fixture(), parse = JSON.parse; let tekens = 0;
    const bij = i => { f.db.data.kaart._keys.push('s' + i); f.db.data.kaart['s' + i] = { ...regel(i), val: ',"s1":{"n":1' }; };
    f.bewerk({ kaart: 'kaart' }, w => { w.kaart._keys = ['s0']; w.kaart.s0 = regel(0); });
    for (let i = 1; i < n; i++) bij(i);
    f.bewerk(vorm, w => { w.kaart.z1 = regel(1); });
    f.db.data.kaart._keys = ['s1', 's2']; f.db.data.kaart.z2 = regel(2);
    const doel = JSON.stringify(f.db.data.kaart);
    f.kv.prepare("UPDATE kv SET val=? WHERE key='kaart'").run(doel); f.laatsteJson.set('kaart', doel); // de gewone save
    let gelezen;
    JSON.parse = (s, ...r) => { tekens += String(s).length; return parse(s, ...r); };
    try { f.bewerk(vorm, w => { gelezen = JSON.stringify(w.kaart); }); } finally { JSON.parse = parse; f.close(); }
    assert.equal(gelezen, doel);
    return tekens;
  };
  const klein = gemeten(20), groot = gemeten(1500);
  assert.ok(groot < klein + 200, `${klein} tekens bij 20 sleutels, ${groot} bij 1500`);
});
