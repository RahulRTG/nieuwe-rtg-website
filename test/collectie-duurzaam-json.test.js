'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..');
const laad = "const d=require('./server/db');d.load();const contract={collectieProef:'kaart',collectieBon:'lijst'};";

test('JSON-collectiecommit overleeft SIGKILL en verloren writes wijzigen geheugen noch schijf', t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-collectie-json-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const env = { ...process.env, RTG_STORE: 'json', RTG_DATA_DIR: map,
    RTG_SAVE_MS: '3600000', DATABASE_URL: '', PG_URL: '', REDIS_URL: '',
    RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test' };
  const draai = (code, verraad = '') => spawnSync(process.execPath, ['-e', laad + code], {
    cwd: ROOT, env: { ...env, RTG_VERRAAD: verraad }, encoding: 'utf8', timeout: 15000
  });
  const maak = "d.bewerkCollectie(contract,s=>{if(s.collectieProef.id)return s.collectieProef.id;" +
    "s.collectieProef.id='een';s.collectieBon.push({id:'een'});return 'een'},{duurzaam:true});";
  const eerste = draai(maak + "process.kill(process.pid,'SIGKILL');");
  assert.equal(eerste.signal, 'SIGKILL', eerste.stderr);
  const lees = () => {
    const r = draai("console.log(JSON.stringify({proef:d.db.data.collectieProef,bon:d.db.data.collectieBon}));process.exit(0);");
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout.trim().split('\n').at(-1));
  };
  const verwacht = { proef: { id: 'een' }, bon: [{ id: 'een' }] };
  assert.deepEqual(lees(), verwacht);
  const bevestiging = draai("const assert=require('node:assert/strict');const r=d.saveDuurzaam();" +
    "assert.equal(r.duurzaam,true);assert.equal(r.bevestigbaar,true);assert.equal(r.stand,null);process.exit(0);");
  assert.equal(bevestiging.status, 0, bevestiging.stderr);
  for (const verraad of ['schrijf-verloren', 'schrijf-faalt']) {
    const r = draai("const assert=require('node:assert/strict');const voor=JSON.stringify(d.db.data);" +
      "assert.throws(()=>d.bewerkCollectie(contract,s=>{s.collectieProef.id='fout';s.collectieBon.push({id:'fout'})},{duurzaam:true}));" +
      "assert.equal(JSON.stringify(d.db.data),voor);" +
      // Ook een aanwezige bon mag bij een verloren noop-write niet slagen.
      "assert.throws(()=>d.bewerkCollectie(contract,s=>s.collectieProef.id,{duurzaam:true}));process.exit(0);", verraad);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(lees(), verwacht);
  }
  const replay = draai(maak + "process.kill(process.pid,'SIGKILL');");
  assert.equal(replay.signal, 'SIGKILL', replay.stderr);
  assert.deepEqual(lees(), verwacht);
  const onzeker = draai("const assert=require('node:assert/strict'),fs=require('node:fs'),o=require('./server/db/opslag');" +
    "const open=fs.openSync;fs.openSync=function(f){if(f===o.DATA_DIR)throw Error('directory faalt');return open.apply(this,arguments)};" +
    "try{assert.throws(()=>d.bewerkCollectie(contract,s=>{s.collectieProef.id='twee';s.collectieBon.push({id:'twee'})},{duurzaam:true}),e=>e.snapshotZichtbaar===true)}finally{fs.openSync=open}" +
    "assert.equal(d.db.data.collectieProef.id,'twee');assert.equal(d.db.data.collectieBon.length,2);" +
    "assert.equal(JSON.parse(fs.readFileSync(o.DB_FILE,'utf8')).collectieBon.length,2);" +
    "d.bewerkCollectie(contract,s=>{assert.equal(s.collectieProef.id,'twee');assert.equal(s.collectieBon.length,2)},{duurzaam:true});" +
    "process.kill(process.pid,'SIGKILL');");
  assert.equal(onzeker.signal, 'SIGKILL', onzeker.stderr);
  assert.deepEqual(lees(), { proef: { id: 'twee' }, bon: [{ id: 'een' }, { id: 'twee' }] });
});
