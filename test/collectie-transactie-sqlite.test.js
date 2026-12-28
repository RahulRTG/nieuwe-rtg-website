/* De collectie-transactie tegen twee ECHTE processen op dezelfde SQLite-WAL.
   Eén verwachte revisie mag precies één keer winnen; een gooiende callback mag
   geen gewijzigde RAM- of schijfstaat achterlaten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const basisEnv = map => ({ ...process.env, RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '',
  RTG_DATA_DIR: map, RTG_ENC_KEY: '' });
function laatsteJson(tekst) {
  const regels = String(tekst || '').trim().split(/\r?\n/).filter(Boolean);
  return JSON.parse(regels[regels.length - 1]);
}
function draai(code, env) {
  return new Promise((resolve, reject) => {
    const kind = spawn(process.execPath, ['-e', code], { cwd: ROOT, env });
    let uit = '', fout = '';
    kind.stdout.on('data', b => { uit += b; });
    kind.stderr.on('data', b => { fout += b; });
    kind.on('error', reject);
    kind.on('exit', status => status === 0 ? resolve(laatsteJson(uit)) : reject(new Error(fout || uit || 'kindproces faalde')));
  });
}

test('SQLite-collectieslot accepteert één revisie en rolt een mislukte mutatie terug', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-collectie-slot-'));
  const env = basisEnv(map);
  const laad = "const d=require('./server/db');d.load();";
  try {
    const init = spawnSync(process.execPath, ['-e', laad +
      "console.log(JSON.stringify(d.bewerkCollectie('slotproef',s=>{s.revisie=0;return {ok:true}})))"],
    { cwd: ROOT, env, encoding: 'utf8' });
    assert.equal(init.status, 0, init.stderr);

    const race = laad +
      "const r=d.bewerkCollectie('slotproef',s=>{if(s.revisie!==0)return {status:409};s.revisie+=1;return {ok:true}});console.log(JSON.stringify(r))";
    const uitslagen = await Promise.all([draai(race, env), draai(race, env)]);
    assert.equal(uitslagen.filter(x => x.ok).length, 1, 'precies één proces commit de verwachte revisie');
    assert.equal(uitslagen.filter(x => x.status === 409).length, 1, 'het tweede proces ziet de nieuwe revisie');

    const chaos = laad +
      "try{d.bewerkCollectie('slotproef',s=>{s.revisie=99;throw new Error('schijfstoring')})}catch(e){}" +
      "console.log(JSON.stringify(d.bewerkCollectie('slotproef',s=>({revisie:s.revisie}))))";
    assert.deepEqual(await draai(chaos, env), { revisie: 1 }, 'de mislukte callback laat niets achter');
  } finally {
    try { fs.rmSync(map, { recursive: true, force: true }); } catch (e) {}
  }
});

/* GROTE GELDLIJSTEN IN BLOKKEN (server/db/kv-delen.js + sqlite-blokken.js). */
const blokwereld = (kv, sleutel = 'k') => {
  // Een omhulsel in plaats van de kluis: wie een rij zonder ontsleutelen leest, valt door de mand.
  const dicht = t => sleutel + Buffer.from(t, 'utf8').toString('base64');
  const open = v => { if (!v.startsWith(sleutel)) throw new Error('niet te openen'); return Buffer.from(v.slice(1), 'base64').toString('utf8'); };
  const blokken = require('../server/db/sqlite-blokken');
  return { ...blokken({ kv, versleutel: dicht, ontsleutel: open }), T: j => new blokken.Tekst(j) };
};
const bloktabellen = kv => kv.exec(`CREATE TABLE kv(key TEXT PRIMARY KEY,val TEXT,ver INTEGER,deleted INTEGER DEFAULT 0);
  CREATE TABLE kv_blok(key TEXT,naam TEXT,val TEXT,PRIMARY KEY(key,naam))`);
const bloklijst = n => Array.from({ length: n }, (_, i) => ({ id: 'f' + i, naam: 'Café 😀 ' + 'x'.repeat(i % 90), bedrag: i }));

test('blokken: twee processen, terugrollen, wissen en uitzetten houden de lijst letterlijk heel', t => {
  const { DatabaseSync } = require('node:sqlite'), assert = require('node:assert/strict');
  const oud = process.env.RTG_OPSLAG_BLOKKEN;
  t.after(() => { if (oud === undefined) delete process.env.RTG_OPSLAG_BLOKKEN; else process.env.RTG_OPSLAG_BLOKKEN = oud; });
  process.env.RTG_OPSLAG_BLOKKEN = '1';
  const kv = new DatabaseSync(':memory:'); t.after(() => kv.close()); bloktabellen(kv);
  const a = blokwereld(kv), b = blokwereld(kv), blokken = () => kv.prepare('SELECT naam FROM kv_blok ORDER BY naam').all().map(r => r.naam);
  const lees = w => w.lees.get('facturen').val.json;
  const lijst = bloklijst(8000); let json = JSON.stringify(lijst), ver = 1;
  a.up.run('facturen', a.T(json), ver);
  assert.ok(blokken().length > 5); assert.equal(lees(b), json); assert.equal(lees(a), json);

  // Een regel erbij vooraan schrijft hooguit twee blokken; de rest blijft staan.
  const voor = new Set(blokken()); lijst.unshift({ id: 'nieuw' }); json = JSON.stringify(lijst);
  a.up.run('facturen', a.T(json), ++ver);
  assert.ok(blokken().filter(x => !voor.has(x)).length <= 2);
  assert.equal(lees(b), json);

  // Het andere proces schrijft op wat er NU ligt, ook als zijn geheugen ouder is.
  lijst.push({ id: 'van-b' }); json = JSON.stringify(lijst); b.up.run('facturen', b.T(json), ++ver);
  assert.equal(lees(a), json);

  // Terugrollen: de eigen, niet vastgelegde stand geldt daarna nergens als basis.
  const stand = blokken(); kv.exec('BEGIN');
  a.up.run('facturen', a.T(JSON.stringify(lijst.slice(4000))), ver + 1); kv.exec('ROLLBACK');
  assert.deepEqual(blokken(), stand); assert.equal(lees(a), json);
  lijst.splice(10, 3); json = JSON.stringify(lijst); a.up.run('facturen', a.T(json), ++ver);
  assert.equal(lees(b), json); assert.equal(lees(blokwereld(kv)), json);

  // Code die geen blokken kent, stopt op de inhoudsopgave en leest haar niet als lijst.
  assert.throws(() => JSON.parse(Buffer.from(kv.prepare('SELECT val FROM kv').get().val.slice(1), 'base64').toString()), SyntaxError);

  // Uitgezet: de eerstvolgende schrijf legt weer een geheel neer, zonder resten.
  process.env.RTG_OPSLAG_BLOKKEN = '0';
  assert.equal(lees(b), json, 'lezen kan altijd');
  a.up.run('facturen', a.T(json), ++ver);
  assert.equal(blokken().length, 0); assert.equal(lees(b), json);
  process.env.RTG_OPSLAG_BLOKKEN = '1'; a.up.run('facturen', a.T(json), ++ver); assert.ok(blokken().length);
  a.weg.run('facturen', ++ver); assert.equal(blokken().length, 0, 'wissen laat geen gegevens achter');
  assert.equal(b.lees.get('facturen').deleted, 1);
});

test('blokken: een ontbrekend, verkort of vreemd blok geeft een fout en nooit een halve lijst', t => {
  const { DatabaseSync } = require('node:sqlite'), assert = require('node:assert/strict');
  const oud = process.env.RTG_OPSLAG_BLOKKEN;
  t.after(() => { if (oud === undefined) delete process.env.RTG_OPSLAG_BLOKKEN; else process.env.RTG_OPSLAG_BLOKKEN = oud; });
  process.env.RTG_OPSLAG_BLOKKEN = '1';
  for (const kapot of ["DELETE FROM kv_blok WHERE rowid=2", "UPDATE kv_blok SET val='k' || 'eA==' WHERE rowid=2", "UPDATE kv_blok SET val='zz' WHERE rowid=2",
    "UPDATE kv SET val='k' || '" + Buffer.from('#rtg-blokken:9:[]').toString('base64') + "'"]) {
    const kv = new DatabaseSync(':memory:'); bloktabellen(kv);
    const a = blokwereld(kv); a.up.run('payIdem', a.T(JSON.stringify(bloklijst(8000))), 1);
    kv.exec(kapot);
    assert.throws(() => blokwereld(kv).lees.get('payIdem'), Error, kapot);
    assert.throws(() => blokwereld(kv).up.run('payIdem', a.T('[]'), 2), Error, 'en er wordt niets overheen geschreven');
    kv.close();
  }
});
