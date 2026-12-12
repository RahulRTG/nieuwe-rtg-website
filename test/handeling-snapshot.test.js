'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');

test('werkcommandoplan blijft verbruikt na zichtbare JSON-snapshot zonder directorybevestiging', t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-handeling-snapshot-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const env = { ...process.env, RTG_STORE: 'json', RTG_DATA_DIR: map, RTG_SAVE_MS: '3600000',
    DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test' };
  const draai = code => spawnSync(process.execPath, ['-e', code], {
    cwd: path.join(__dirname, '..'), env, encoding: 'utf8', timeout: 15000 });
  const r = draai(`
    const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
    const d=require('./server/db');d.load();
    const o=require('./server/db/opslag'),routes={};
    const w=d.db.data.werkProef={code:'werk-a',taken:{},leden:{}};
    const g={w,l:{id:'lid-a',naam:'Codenaam'},rechten:['project']};
    require('./server/bedrijf/handeling')({
      app:{post:(pad,fn)=>routes[pad]=fn},kern:{bijeen:d.bijeen},save:d.save,crypto,
      schoon:(v,n)=>String(v||'').slice(0,n),nu:()=>new Date().toISOString(),
      rid:n=>crypto.randomBytes(n).toString('hex'),werkPoort:()=>g,
      eigenVeld:(obj,k)=>Object.hasOwn(obj,k)?obj[k]:undefined,
      zetWie:(ruimte,obj,k,v)=>{obj[k]=v},log(){}
    });
    async function vraag(pad,body){
      let fout; const res={code:200,status(n){this.code=n;return this},json(b){this.body=b;return this}};
      await routes[pad]({body},res,e=>{fout=e});return {res,fout};
    }
    (async()=>{
      const p=await vraag('/api/bedrijf/handeling/plan',{bedoeling:'maak taak Controleer contract'});
      assert.equal(p.fout,undefined);const plan=p.res.body.plan;
      const body={planId:plan.id,bevestiging:plan.bevestiging};
      const open=fs.openSync;
      fs.openSync=function(f){if(f===o.DATA_DIR)throw Error('directory faalt');return open.apply(this,arguments)};
      let uit;try{uit=await vraag('/api/bedrijf/handeling/doe',body)}finally{fs.openSync=open}
      assert.equal(uit.fout.snapshotZichtbaar,true);assert.equal(uit.res.body,undefined);
      assert.equal(Object.keys(w.taken).length,1);assert.equal(w.handelplannen[plan.id],undefined);
      assert.equal(w.actiebonnen.length,1);
      assert.deepEqual(JSON.parse(fs.readFileSync(o.DB_FILE,'utf8')).werkProef,w);
      const nog=await vraag('/api/bedrijf/handeling/doe',body);
      assert.equal(nog.res.code,404);assert.equal(Object.keys(w.taken).length,1);
      const bon=await vraag('/api/bedrijf/handeling/bonnen',{planId:plan.id});
      assert.equal(bon.res.body.bonnen.length,1);
      process.kill(process.pid,'SIGKILL');
    })().catch(e=>{console.error(e);process.exit(1)});
  `);
  assert.equal(r.signal, 'SIGKILL', r.stderr);
  const gelezen = draai(`const d=require('./server/db');d.load();console.log(JSON.stringify(d.db.data.werkProef));process.exit(0)`);
  assert.equal(gelezen.status, 0, gelezen.stderr);
  const w = JSON.parse(gelezen.stdout.trim().split('\n').at(-1));
  assert.equal(Object.keys(w.taken).length, 1);
  assert.deepEqual(w.handelplannen, {}); assert.equal(w.actiebonnen.length, 1);
});

for (const store of ['json', 'sqlite']) {
  test(store + ': ongeldige commandoretour schrijft geen mutatie vóór afwijzing', t => {
    const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-commandoretour-'));
    t.after(() => fs.rmSync(map, { recursive: true, force: true }));
    const env = { ...process.env, RTG_STORE: store, RTG_DATA_DIR: map, RTG_SAVE_MS: '3600000',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test' };
    const draai = code => spawnSync(process.execPath, ['-e', code], {
      cwd: path.join(__dirname, '..'), env, encoding: 'utf8', timeout: 15000 });
    const r = draai(`
      const assert=require('node:assert/strict'),d=require('./server/db');d.load();
      const maak=require('./server/bedrijf/handeling-commit');
      const w=d.db.data.werkProef={taken:{}};
      (async()=>{
        for(const soort of ['geen antwoord','promise']) {
          let fout,verzonden=false;
          const res={status(){return this},json(){verzonden=true;return this}};
          const route=maak({bijeen:d.bijeen})((req,r,onthoud)=>{
            onthoud(w);w.taken.nieuw={titel:'mag niet blijven'};d.save();
            if(soort==='promise'){r.json({ok:true});return Promise.resolve()}
          });
          await route({},res,e=>{fout=e});
          assert.ok(fout);assert.equal(verzonden,false);assert.deepEqual(w,{taken:{}});
        }
        process.kill(process.pid,'SIGKILL');
      })().catch(e=>{console.error(e);process.exit(1)});
    `);
    assert.equal(r.signal, 'SIGKILL', r.stderr);
    const gelezen = draai(`const d=require('./server/db');d.load();console.log(JSON.stringify(d.db.data.werkProef));process.exit(0)`);
    assert.equal(gelezen.status, 0, gelezen.stderr);
    assert.deepEqual(JSON.parse(gelezen.stdout.trim().split('\n').at(-1)), { taken: {} });
  });
}
