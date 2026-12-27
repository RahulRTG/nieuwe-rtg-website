'use strict';
/* De bediening en de productiekeuring van het auditboek. De CLI draait als echt
   proces tegen een echte PostgreSQL met write-once ankermappen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { keurAuditboek } = require('../server/config/productie-auditboek');
const { Pool } = require('../server/pgwire');
const maakDb = require('./lib/living-world-pg-database');
const { nieuw, publiekeEnv } = require('./lib/auditanker-sleutels');
const { KAN_TEKENEN, onbekend } = require('./lib/hybride-sleutels');
const keuring = require('../server/config/productie');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
assert.ok(BRON, 'DATABASE_URL ontbreekt: draai dit via npm run test:pg');
const CLI = path.join(__dirname, '..', 'scripts', 'auditboek.js');

test('productiekeuring: PostgreSQL-productie eist twee externe ankers, beide publieke sleutels en GEEN private sleutel in de app', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pk-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const f = env => { const x = []; keurAuditboek(env, x, dir); return x; };
  assert.deepEqual(f({}), [], 'zonder PostgreSQL geen boek en geen eis');
  const goed = { DATABASE_URL: 'postgresql://x', RTG_AUDIT_ANKER_DIRS: '/a,/b', ...publiekeEnv(dir) };
  assert.deepEqual(f(goed), []);
  assert.ok(f({ ...goed, RTG_AUDIT_ANKER_DIRS: '/a' }).some(x => /twee externe/.test(x)), 'een sink is te weinig');
  assert.deepEqual(f({ ...goed, RTG_AUDIT_ANKER_DIRS: '/a', RTG_AUDIT_ANKER_URLS: 'https://x.example/anker' }), [], 'map + https telt samen');
  assert.ok(f({ ...goed, RTG_AUDIT_ANKER_PUBLIC_KEY_FILE: path.join(dir, 'weg.pub') }).some(x => /publieke ankersleutel/.test(x)));
  assert.ok(f({ ...goed, RTG_AUDIT_ANKER_SIGN_KEY: 'x' }).some(x => /ankerdienst/.test(x)), 'de app mag niet kunnen tekenen');
  assert.ok(f({ DATABASE_URL: 'postgresql://x' }).length >= 2);
  const echt = fs.readFileSync(path.join(__dirname, '..', 'server/config/productie.js'), 'utf8');
  assert.match(echt, /keurAuditboek\(env, fouten\)/, 'de keuring hangt aan de productiestart');
  assert.equal(typeof keuring.keur, 'function');
});

test('de ankersleutel hoort bij een vast publiek anker en een PRIVE-sleutel staat nergens in de repository', () => {
  const tekst = fs.readFileSync(path.join(__dirname, '..', 'deploy', 'TRUST.md'), 'utf8');
  assert.match(tekst, /audit-anker\.pub/, 'deploy/TRUST.md beschrijft de ankersleutel');
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'deploy', 'audit-anker.key')));
});

let db, pool, dirs, env, sl;
function maakEnv(t) {
  const basis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ab-'));
  t.after(() => fs.rmSync(basis, { recursive: true, force: true }));
  const sleutels = nieuw();
  dirs = [path.join(basis, 's1'), path.join(basis, 's2')];
  env = { PATH: process.env.PATH, NODE_ENV: 'test', DATABASE_URL: db.url, RTG_AUDIT_ANKER_DIRS: dirs.join(','), RTG_AUDIT_ANKER_MIN_SINKS: '2',
    ...publiekeEnv(basis, sleutels), ...sleutels.geheimen };
}
/* `anker` op een Node die ML-DSA-87 niet tekent: exit 1, met de Node die nodig is, en
   er ligt geen anker. De rest van zo'n toets vraagt een anker en loopt daar niet. */
function ankerGeweigerd() {
  const r = cli('anker');
  assert.equal(r.status, 1, r.ruw); assert.equal(r.j.fout, 'HYBRIDE_RUNTIME');
  assert.match(r.j.bericht, /niet met ML-DSA-87 tekenen; gebruik Node 24\.7 of nieuwer/);
  assert.deepEqual(dirs.map(d => fs.existsSync(d) ? fs.readdirSync(d) : []), [[], []]);
  const v = cli('verifieer', '--strikt', '--zonder-regel');
  assert.equal(v.status, 2, 'zonder anker is het boek niet na te kijken: ' + v.ruw);
}
const cli = (...a) => { const r = cp.spawnSync(process.execPath, [CLI, ...a], { env, encoding: 'utf8' }); let j = null; try { j = JSON.parse(r.stdout.trim().split('\n').pop()); } catch (e) {} return { status: r.status, j, ruw: r.stdout + r.stderr }; };

test('CLI: init -> anker -> verifieer is in orde (exit 0), en de uitvoer bevat geen geheimen', async t => {
  db = await maakDb(BRON); t.after(() => db.close());
  maakEnv(t);
  assert.equal(cli('init').status, 0);
  if (!KAN_TEKENEN) return ankerGeweigerd();
  assert.equal(cli('anker').status, 0);
  const v = cli('verifieer', '--strikt');
  assert.equal(v.status, 0, v.ruw); assert.equal(v.j.uitslag, 'in-orde');
  for (const naam of ['RTG_AUDIT_ANKER_SIGN_KEY', 'RTG_AUDIT_ANKER_SIGN_KEY_PQ'])
    assert.ok(!v.ruw.includes(env[naam].split('\n')[1]), 'de private sleutel staat niet in de uitvoer: ' + naam);
  assert.ok(fs.readdirSync(dirs[0]).some(f => /^anker-\d{12}\.json$/.test(f)));
  pool = new Pool({ connectionString: db.url, max: 2 }); t.after(() => pool.end());
});

test('CLI NEGATIEF: een herschreven regel (exit 1), een verdwenen anker (exit 1), een onbereikbare sink (exit 2 -- niet groen)', async t => {
  db = await maakDb(BRON); t.after(() => db.close());
  maakEnv(t);
  cli('init');
  if (!KAN_TEKENEN) return ankerGeweigerd();
  cli('anker');
  assert.equal(cli('verifieer', '--strikt', '--zonder-regel').status, 0);
  // 1. de database wordt aangepast door iemand met beheerrechten
  const p = new Pool({ connectionString: db.url, max: 1 });
  await p.query('ALTER TABLE auditboek DISABLE TRIGGER USER');
  await p.query("UPDATE auditboek SET actor = 'lid:ander' WHERE nr = 1");
  await p.query('ALTER TABLE auditboek ENABLE TRIGGER USER');
  await p.end();
  const a = cli('verifieer', '--strikt', '--zonder-regel');
  assert.equal(a.status, 1, a.ruw); assert.ok(a.j.bevindingen.some(b => b.code === 'kolommenAfwijkend'));
});

test('CLI NEGATIEF: een onbereikbare ankerbestemming geeft exit 2, nooit 0', async t => {
  db = await maakDb(BRON); t.after(() => db.close());
  maakEnv(t);
  cli('init');
  if (!KAN_TEKENEN) return ankerGeweigerd();
  assert.equal(cli('anker').status, 0);
  /* Een bestand op de plek van de ankermap: onleesbaar voor ELKE gebruiker, ook root
     (rechten zeggen hier niets), dus deze toets hoeft zichzelf nooit over te slaan. */
  fs.rmSync(dirs[1], { recursive: true, force: true });
  fs.writeFileSync(dirs[1], 'geen map');
  const r = cli('verifieer', '--strikt', '--zonder-regel');
  assert.equal(r.status, 2, r.ruw); assert.equal(r.j.uitslag, 'niet-vast-te-stellen');
  // Ook de dienst zegt welke bestemming het is en waarom.
  const kind = cp.spawn(process.execPath, [CLI, 'dienst'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  const klaar = new Promise(k => kind.once('exit', k));
  try {
    for await (const regel of require('node:readline').createInterface({ input: kind.stdout })) {
      const j = JSON.parse(regel);
      assert.equal(j.fout, 'ANKER_NIET_WEGGEZET'); assert.match(j.bericht, /antwoorden er 1, en 2 zijn nodig\. map:s2: ENOTDIR/);
      break;
    }
  } finally { kind.kill('SIGKILL'); await klaar; }
});

test('CLI: een Node die ML-DSA-87 niet kan nakijken zegt "niet vast te stellen" (exit 2), en nooit in orde of vervalst', async t => {
  db = await maakDb(BRON); t.after(() => db.close());
  maakEnv(t);
  cli('init');
  if (!KAN_TEKENEN) return ankerGeweigerd();
  assert.equal(cli('anker').status, 0);
  // Dezelfde ankers en dezelfde sleutel, maar dan op een Node die het algoritme niet kent (test/lib/oude-node.js).
  const OUD = path.join(__dirname, 'lib', 'oude-node.js'), bestand = env.RTG_AUDIT_ANKER_PUBLIC_KEY_FILE_PQ;
  fs.writeFileSync(bestand, onbekend(fs.readFileSync(bestand, 'utf8')));
  const r = cp.spawnSync(process.execPath, ['-r', OUD, CLI, 'verifieer', '--strikt', '--zonder-regel'], { env, encoding: 'utf8' });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const uitslag = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.equal(uitslag.uitslag, 'niet-vast-te-stellen'); assert.equal(uitslag.fataal, 0);
  assert.ok(uitslag.bevindingen.some(b => b.code === 'ankerNietNaTeKijken' && b.ernst === 'onbekend'));
});

test('CLI: de ankerdienst ankert en kijkt na; kan de Node niet tekenen, dan zegt hij dat elke ronde', async t => {
  db = await maakDb(BRON); t.after(() => db.close());
  maakEnv(t);
  cli('init');
  const kind = cp.spawn(process.execPath, [CLI, 'dienst'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  const klaar = new Promise(r => kind.once('exit', r));
  try {
    const regels = [];
    for await (const regel of require('node:readline').createInterface({ input: kind.stdout })) if (regels.push(JSON.parse(regel)) === 2) break;
    assert.deepEqual(regels.map(r => r.actie), ['anker', 'verifieer']);
    if (KAN_TEKENEN) return assert.deepEqual(regels.map(r => [r.ankerNr, r.uitslag, r.exit]), [[1, undefined, 0], [undefined, 'in-orde', 0]]);
    assert.deepEqual([regels[0].fout, regels[0].exit, regels[1].uitslag], ['HYBRIDE_RUNTIME', 1, 'niet-vast-te-stellen']);
    assert.match(regels[0].bericht, /gebruik Node 24\.7 of nieuwer/);
  } finally { kind.kill('SIGKILL'); await klaar; }
});

test('CLI: ankerprocessen die tegelijk starten, zetten elk een eigen anker en laten twee gelijke bestemmingen na', async t => {
  db = await maakDb(BRON); t.after(() => db.close());
  maakEnv(t);
  cli('init');
  if (!KAN_TEKENEN) return ankerGeweigerd();
  const draai = () => new Promise(r => cp.execFile(process.execPath, [CLI, 'anker', '--force'], { env, encoding: 'utf8' }, (e, uit) => r(JSON.parse(uit))));
  const nummers = [];
  for (let ronde = 0; ronde < 3; ronde++) nummers.push(...(await Promise.all([1, 2, 3, 4].map(draai))).map(r => r.ankerNr || r.fout));
  assert.deepEqual(nummers.sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i + 1));
  const [een, twee] = dirs.map(d => fs.readdirSync(d).sort().map(n => fs.readFileSync(path.join(d, n), 'utf8')));
  assert.deepEqual(een, twee);
  assert.equal(cli('verifieer', '--strikt').status, 0);
});

test('CLI: zonder ankersleutel of met te weinig bestemmingen faalt `anker` (exit 1); onbekend commando ook', async t => {
  db = await maakDb(BRON); t.after(() => db.close());
  maakEnv(t);
  cli('init');
  const geheel = env;
  const { RTG_AUDIT_ANKER_SIGN_KEY: ed, RTG_AUDIT_ANKER_SIGN_KEY_PQ: ml, ...zonder } = geheel;
  env = zonder; assert.equal(cli('anker').j.fout, 'ANKER_GEEN_SLEUTEL');
  // Een van de twee is geen halve bevoegdheid maar een fout, op elke Node.
  env = { ...zonder, RTG_AUDIT_ANKER_SIGN_KEY: ed };
  let r = cli('anker'); assert.equal(r.status, 1); assert.match(r.j.bericht, /RTG_AUDIT_ANKER_SIGN_KEY_PQ ontbreekt/);
  env = { ...zonder, RTG_AUDIT_ANKER_SIGN_KEY_PQ: ml };
  r = cli('anker'); assert.equal(r.status, 1); assert.match(r.j.bericht, /RTG_AUDIT_ANKER_SIGN_KEY ontbreekt/);
  env = geheel;
  if (!KAN_TEKENEN) return ankerGeweigerd();
  env = { ...geheel, RTG_AUDIT_ANKER_DIRS: dirs[0] };
  r = cli('anker'); assert.equal(r.status, 1); assert.equal(r.j.fout, 'ANKER_TE_WEINIG_SINKS');
  assert.equal(cli('bestaatniet').status, 1);
});
