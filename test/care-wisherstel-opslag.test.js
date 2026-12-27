/* Echte wegwerpopslag: gesloten poort, sluiten vóór commit en verloren bevestiging ná schrijven. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const init = `const assert=require('node:assert/strict');const d=require('./server/db');d.load();
const {notify}=require('./server/opzet/meldingen')({db:d.db,save:d.save,DEMO:false});
const bedrading=require('./server/opzet/fluister-opslag')({db:d.db,save:d.save});
const k=require('./server/kern/fluister')({db:d.db,save:d.save,notify,...bedrading,acties:{},schoon:(v,n)=>typeof v==='string'?v.slice(0,n):''});`;
function omgeving(t, store) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-synthetic-wisontvangst-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, RTG_STORE: store, RTG_DATA_DIR: dir, RTG_SAVE_MS: '3600000',
    DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test' };
  const draai = code => {
    const r = spawnSync(process.execPath, ['-e', init + '(async()=>{' + code + '})().catch(e=>{console.error(e);process.exit(1)});'],
      { cwd: ROOT, env, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 0, r.stderr); return r;
  };
  draai(`d.bewerkCollectie({fluister:'kaart',notifications:'kaart'},s=>{
    s.fluister={'user-17':{weetjes:[{tekst:'EERSTE'},{tekst:'TWEEDE'}],focus:{},gesprek:[]},'user-18':{weetjes:[{tekst:'ANDERE'}],focus:{},gesprek:[]}};
    s.notifications={'user-17':[{scope:'fluister',body:'SYNTHETISCH'}],'user-18':[{scope:'fluister',body:'ANDERE'}]};
  },{duurzaam:true});process.exit(0);`);
  return draai;
}
for (const store of ['json', 'sqlite']) {
  test(store + ': onzekere wisontvangst overleeft herstart; herbevestiging behoudt later werk en meldingen', t => {
    const draai = omgeving(t, store);
    const storing = store === 'json' ? `const fs=require('node:fs'),o=require('./server/db/opslag'),open=fs.openSync;
      fs.openSync=function(f){if(f===o.DATA_DIR)throw Error('SYNTHETISCH');return open.apply(this,arguments)};
      const herstel=()=>{fs.openSync=open};` : `const sql=require('./server/db/sqlite'),schrijf=sql.saveSqlite;
      sql.saveSqlite=function(...a){const uit=schrijf.apply(this,a);if(a[3]===true)throw Error('SYNTHETISCH');return uit};
      const herstel=()=>{sql.saveSqlite=schrijf};`;
    const r = draai(`${storing}let r;try{r=await k.fluisterVergeet('user-17','alles')}finally{herstel()}
      assert.equal(r.opslagUitkomst,'onzeker');assert.match(r.wisOntvangst,/^[a-f0-9-]{36}$/);
      console.log('ONTVANGST:'+r.wisOntvangst);process.exit(0);`);
    const id = r.stdout.match(/ONTVANGST:([a-f0-9-]{36})/)[1];
    draai(`assert.equal(d.db.data.fluister['user-17'].wisOntvangst,'${id}');
      k.fluisterOnthoud('user-17','NIEUW');
      d.db.data.notifications['user-17'].push({scope:'fluister',body:'NIEUWE-MELDING'});
      const r=await k.fluisterVergeet('user-17','bevestig',null,'${id}');
      assert.deepEqual(r,{ok:true,herbevestigd:true});
      assert.equal(d.db.data.fluister['user-17'].weetjes[0].tekst,'NIEUW');
      assert.equal(d.db.data.notifications['user-17'][0].body,'NIEUWE-MELDING');process.exit(0);`);
    draai(`assert.equal(d.db.data.fluister['user-17'].weetjes[0].tekst,'NIEUW');
      assert.equal(d.db.data.notifications['user-17'][0].body,'NIEUWE-MELDING');
      assert.equal(d.db.data.fluister['user-18'].weetjes[0].tekst,'ANDERE');
      assert.equal((await k.fluisterVergeet('user-18','bevestig',null,'${id}')).status,409);
      const v=k.fluisterProfiel('user-17').wisVersie;
      await k.fluisterVergeet('user-17',0,v);
      assert.equal((await k.fluisterVergeet('user-17','bevestig',null,'${id}')).status,409);process.exit(0);`);
  });
  test(store + ': verloren write zonder ontvangst na herstart geeft geen bevestiging en wist niet alsnog', t => {
    const draai = omgeving(t, store);
    const storing = store === 'json' ? `const fs=require('node:fs'),open=fs.openSync;
      fs.openSync=function(f){if(String(f).endsWith('.tmp'))throw Error('SYNTHETISCH');return open.apply(this,arguments)};`
      : `const sql=require('./server/db/sqlite');sql.saveSqlite=()=>{throw Error('SYNTHETISCH')};`;
    const r = draai(`${storing}const r=await k.fluisterVergeet('user-17','alles');
      assert.equal(r.opslagUitkomst,'onzeker');console.log('ONTVANGST:'+r.wisOntvangst);process.exit(0);`);
    const id = r.stdout.match(/ONTVANGST:([a-f0-9-]{36})/)[1];
    draai(`assert.equal((await k.fluisterVergeet('user-17','bevestig',null,'${id}')).status,409);
      assert.deepEqual(d.db.data.fluister['user-17'].weetjes.map(w=>w.tekst),['EERSTE','TWEEDE']);
      assert.equal(d.db.data.notifications['user-17'][0].body,'SYNTHETISCH');process.exit(0);`);
  });
  test(store + ': gesloten herstelpoort bevestigt niets en verandert niets', t => {
    const draai = omgeving(t, store);
    draai(`const r=await k.fluisterVergeet('user-17','alles');assert.equal(r.ok,true);
      k.fluisterOnthoud('user-17','LATER');const voor=JSON.stringify(d.db.data);d.db.writable=false;
      const c=await k.fluisterVergeet('user-17','bevestig',null,r.wisOntvangst);
      assert.equal(c.status,503);assert.equal(c.ok,undefined);assert.equal(JSON.stringify(d.db.data),voor);process.exit(0);`);
  });
  test(store + ': verloren write in hetzelfde proces kan actueel worden bevestigd zonder opnieuw te wissen', t => {
    const draai = omgeving(t, store);
    const storing = store === 'json' ? `const fs=require('node:fs'),open=fs.openSync;
      fs.openSync=function(f){if(String(f).endsWith('.tmp'))throw Error('SYNTHETISCH');return open.apply(this,arguments)};
      const herstel=()=>{fs.openSync=open};`
      : `const sql=require('./server/db/sqlite'),schrijf=sql.saveSqlite;sql.saveSqlite=()=>{throw Error('SYNTHETISCH')};
      const herstel=()=>{sql.saveSqlite=schrijf};`;
    draai(`${storing}let r;try{r=await k.fluisterVergeet('user-17','alles')}finally{herstel()}
      assert.equal(r.opslagUitkomst,'onzeker');
      k.fluisterOnthoud('user-17','LATER');
      assert.deepEqual(await k.fluisterVergeet('user-17','bevestig',null,r.wisOntvangst),{ok:true,herbevestigd:true});
      assert.equal(d.db.data.fluister['user-17'].weetjes[0].tekst,'LATER');process.exit(0);`);
    draai(`assert.equal(d.db.data.fluister['user-17'].weetjes[0].tekst,'LATER');
      assert.deepEqual(JSON.parse(JSON.stringify(d.db.data.notifications['user-17'])),[]);process.exit(0);`);
  });

}
