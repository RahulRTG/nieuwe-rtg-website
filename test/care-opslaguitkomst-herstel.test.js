/* Echte wegwerpopslag: gesloten poort, sluiten vóór commit en verloren bevestiging ná schrijven. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const init = `const assert=require('node:assert/strict');const d=require('./server/db');d.load();
const {notify}=require('./server/opzet/meldingen')({db:d.db,save:d.save,DEMO:false});
const wisVastleggen=require('./server/lib/duurzaam')({bijeen:d.bijeen,save:d.save,schrijfbaar:()=>d.db.writable,bron:'wisproef'}).antwoord;
const k=require('./server/kern/fluister')({db:d.db,save:d.save,notify,wisVastleggen,acties:{},schoon:(v,n)=>typeof v==='string'?v.slice(0,n):''});`;
function omgeving(t, store) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-synthetic-wisuitkomst-'));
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
  test(store + ': gesloten wispoort verandert geheugen en meldingen niet; alleen expliciete nieuwe opdracht na herstel', t => {
    const draai = omgeving(t, store);
    draai(`const voor=JSON.stringify(d.db.data);const versie=k.fluisterProfiel('user-17').wisVersie;
      d.db.writable=false;
      const r=await k.fluisterVergeet('user-17',0,versie);
      assert.equal(r.status,503);assert.equal(r.opslagUitkomst,'niet-uitgevoerd');assert.equal(r.ok,undefined);
      assert.equal(JSON.stringify(d.db.data),voor);
      d.db.writable=true;assert.equal(JSON.stringify(d.db.data),voor);
      assert.equal((await k.fluisterVergeet('user-17',0,versie)).ok,true);process.exit(0);`);
    draai(`assert.deepEqual(d.db.data.fluister['user-17'].weetjes.map(w=>w.tekst),['TWEEDE']);
      assert.equal(d.db.data.fluister['user-18'].weetjes[0].tekst,'ANDERE');
      assert.equal(d.db.data.notifications['user-18'][0].body,'ANDERE');process.exit(0);`);
  });
  test(store + ': opslag die na markeren van de bundel sluit geeft geen valse bevestiging', t => {
    const draai = omgeving(t, store);
    draai(`await assert.rejects(d.bijeen(()=>{d.save();d.db.writable=false},{duurzaam:true}),/commit is niet vastgelegd/);
      assert.equal(d.saveDuurzaam().afgewezen,true);process.exit(0);`);
    draai(`assert.deepEqual(d.db.data.fluister['user-17'].weetjes.map(w=>w.tekst),['EERSTE','TWEEDE']);process.exit(0);`);
  });
  test(store + ': schrijven gevolgd door bevestigingsfout meldt onzeker; herstel overschrijft later werk niet', t => {
    const draai = omgeving(t, store);
    const storing = store === 'json' ? `const fs=require('node:fs'),o=require('./server/db/opslag');
      const open=fs.openSync;fs.openSync=function(f){if(f===o.DATA_DIR)throw Error('SYNTHETISCHE-PRIVE-FOUT');return open.apply(this,arguments)};
      const herstel=()=>{fs.openSync=open};` : `const sql=require('./server/db/sqlite'),schrijf=sql.saveSqlite;
      sql.saveSqlite=function(...a){const uit=schrijf.apply(this,a);if(a[3]===true)throw Error('SYNTHETISCHE-PRIVE-FOUT');return uit};
      const herstel=()=>{sql.saveSqlite=schrijf};`;
    const r = draai(`const versie=k.fluisterProfiel('user-17').wisVersie;${storing}
      let r;try{r=await k.fluisterVergeet('user-17',0,versie)}finally{herstel()}
      assert.equal(r.status,503);assert.equal(r.opslagUitkomst,'onzeker');assert.equal(r.ok,undefined);
      assert.doesNotMatch(JSON.stringify(r),/SYNTHETISCHE-PRIVE-FOUT|Dit is niet vastgelegd/);
      assert.deepEqual(d.db.data.fluister['user-17'].weetjes.map(w=>w.tekst),['TWEEDE']);
      k.fluisterOnthoud('user-17','LATER');
      assert.equal((await k.fluisterVergeet('user-17',0,versie)).status,409);
      assert.deepEqual(d.db.data.fluister['user-17'].weetjes.map(w=>w.tekst),['TWEEDE','LATER']);process.exit(0);`);
    assert.doesNotMatch(r.stderr, /SYNTHETISCHE-PRIVE-FOUT/, 'geen ruwe inhoud in deze opslagfoutlogs');
    draai(`assert.deepEqual(d.db.data.fluister['user-17'].weetjes.map(w=>w.tekst),['TWEEDE','LATER']);
      assert.equal(d.db.data.fluister['user-18'].weetjes[0].tekst,'ANDERE');
      assert.deepEqual(JSON.parse(JSON.stringify(d.db.data.notifications['user-17'])),[]);
      process.exit(0);`);
  });
}
