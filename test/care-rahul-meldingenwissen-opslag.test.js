/* Herladen uit de echte JSON/SQLite-opslag na normale afronding en na SIGKILL, plus een verloren schrijfactie. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const init = `const assert=require('node:assert/strict');const d=require('./server/db');d.load();
const {notify}=require('./server/opzet/meldingen')({db:d.db,save:d.save,DEMO:false});
const wisVastleggen=require('./server/lib/duurzaam')({bijeen:d.bijeen,save:d.save,bron:'wisproef'}).antwoord;
const k=require('./server/kern/fluister')({db:d.db,save:d.save,notify,wisVastleggen,acties:{},schoon:(v,n)=>typeof v==='string'?v.slice(0,n):''});`;
for (const store of ['json', 'sqlite']) for (const wat of ['alles', 0]) for (const stop of ['afronding', 'SIGKILL']) {
  test(store + ': gewiste meldingen blijven weg na ' + stop + ', wis=' + wat, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-synthetic-meldingenwis-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const env = { ...process.env, RTG_STORE: store, RTG_DATA_DIR: dir, RTG_SAVE_MS: '3600000',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test' };
    function draai(code, signaal) {
      const r = spawnSync(process.execPath, ['-e', init + '(async()=>{' + code + '})().catch(e=>{console.error(e);process.exit(1)});'],
        { cwd: ROOT, env, encoding: 'utf8', timeout: 20000 });
      if (signaal) assert.equal(r.signal, signaal, r.stderr);
      else assert.equal(r.status, 0, r.stderr);
    }
    draai(`d.bewerkCollectie({fluister:'kaart',notifications:'kaart'},s=>{
      s.fluister={'user-17':{weetjes:[{tekst:'SYNTHETISCH-PRIVE'}],focus:{},gesprek:[],geseind:{}},'user-18':{weetjes:[{tekst:'ANDER'}],focus:{}}};
      s.notifications={'user-17':[{scope:'fluister',body:'SYNTHETISCH-PRIVE'},{scope:'care',body:'ZORG'}],
        'user-18':[{scope:'fluister',body:'ANDER'}],rtg:[{scope:'nieuws',body:'ALGEMEEN',broadcast:true}]};
    },{duurzaam:true});process.exit(0);`);
    draai(`assert.equal((await k.fluisterVergeet('user-17',${JSON.stringify(wat)},k.fluisterProfiel('user-17').wisVersie)).ok,true);
      ${stop === 'SIGKILL' ? "process.kill(process.pid,'SIGKILL');" : 'await d.flushBijAfsluiten();process.exit(0);'}`, stop === 'SIGKILL' ? stop : null);
    draai(`assert.deepEqual(JSON.parse(JSON.stringify(d.db.data.notifications['user-17'])),[{scope:'care',body:'ZORG'}]);
      assert.deepEqual(JSON.parse(JSON.stringify(d.db.data.notifications['user-18'])),[{scope:'fluister',body:'ANDER'}]);
      assert.equal(d.db.data.notifications.rtg[0].body,'ALGEMEEN');
      assert.doesNotMatch(JSON.stringify(d.db.data.fluister['user-17']),/SYNTHETISCH-PRIVE/);
      assert.equal(d.db.data.fluister['user-18'].weetjes[0].tekst,'ANDER');process.exit(0);`);
  });
}
for (const store of ['json', 'sqlite']) for (const ingang of ['kern', 'gesprek']) {
  test(store + ': verloren write bevestigt geen wisactie via ' + ingang + '; herstart en retry behouden grens', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-synthetic-wisfout-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const env = { ...process.env, RTG_STORE: store, RTG_DATA_DIR: dir, RTG_SAVE_MS: '3600000',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test' };
    function draai(code, extra = {}) {
      const r = spawnSync(process.execPath, ['-e', init + '(async()=>{' + code + '})().catch(e=>{console.error(e);process.exit(1)});'],
        { cwd: ROOT, env: { ...env, ...extra }, encoding: 'utf8', timeout: 20000 });
      assert.equal(r.status, 0, r.stderr);
    }
    draai(`d.bewerkCollectie({fluister:'kaart',notifications:'kaart'},s=>{
      s.fluister={'user-17':{weetjes:[{tekst:'SYNTHETISCH-PRIVE'}],focus:{},gesprek:[]}};
      s.notifications={'user-17':[{scope:'fluister',body:'SYNTHETISCH-PRIVE'}]};
    },{duurzaam:true});process.exit(0);`);
    const opdracht = ingang === 'kern' ? "k.fluisterVergeet('user-17','alles')" : "require('./server/ai-context').metBroncontrole(() => true, () => k.fluisterZeg('user-17','Testlid','vergeet alles'))";
    draai(`const r=await ${opdracht};assert.equal(r.status,503);assert.notEqual(r.ok,true);assert.equal(r.antwoord,undefined);process.exit(0);`, { RTG_VERRAAD: 'schrijf-verloren' });
    draai(`assert.equal(d.db.data.notifications['user-17'][0].body,'SYNTHETISCH-PRIVE');
      assert.equal(d.db.data.fluister['user-17'].weetjes[0].tekst,'SYNTHETISCH-PRIVE');
      assert.equal((await ${opdracht}).ok,true);process.exit(0);`);
    draai(`assert.deepEqual(JSON.parse(JSON.stringify(d.db.data.notifications['user-17'])),[]);
      assert.deepEqual(JSON.parse(JSON.stringify(d.db.data.fluister['user-17'].weetjes)),[]);process.exit(0);`);
  });
}
for (const store of ['json', 'sqlite']) {
  test(store + ': retry na verloren write in hetzelfde proces wist geen volgend weetje', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-synthetic-wisretry-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const env = { ...process.env, RTG_STORE: store, RTG_DATA_DIR: dir, RTG_SAVE_MS: '3600000',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test' };
    function draai(code, extra = {}) {
      const r = spawnSync(process.execPath, ['-e', init + '(async()=>{' + code + '})().catch(e=>{console.error(e);process.exit(1)});'],
        { cwd: ROOT, env: { ...env, ...extra }, encoding: 'utf8', timeout: 20000 });
      assert.equal(r.status, 0, r.stderr);
    }
    draai(`d.bewerkCollectie({fluister:'kaart',notifications:'kaart'},s=>{
      s.fluister={'user-17':{weetjes:[{tekst:'EERSTE'},{tekst:'TWEEDE'}],focus:{},gesprek:[]}};
      s.notifications={'user-17':[{scope:'fluister',body:'SYNTHETISCH'}]};
    },{duurzaam:true});process.exit(0);`);
    draai(`const versie=k.fluisterProfiel('user-17').wisVersie;
      assert.equal(typeof versie,'string');
      assert.equal((await k.fluisterVergeet('user-17',0,versie)).status,503);
      assert.equal(d.db.data.fluister['user-17'].weetjes[0].tekst,'TWEEDE','de bestaande schrijver heeft de werkversie al veranderd');
      const voor=JSON.stringify(d.db.data.fluister['user-17']);
      assert.equal((await k.fluisterVergeet('user-17',0,versie)).status,409);
      assert.equal(JSON.stringify(d.db.data.fluister['user-17']),voor);
      process.exit(0);`, { RTG_VERRAAD: 'schrijf-verloren' });
    draai(`assert.deepEqual(d.db.data.fluister['user-17'].weetjes.map(w=>w.tekst),['EERSTE','TWEEDE']);
      const versie=k.fluisterProfiel('user-17').wisVersie;
      assert.equal((await k.fluisterVergeet('user-17',0,versie)).ok,true);
      assert.equal((await k.fluisterVergeet('user-17',0,versie)).status,409);process.exit(0);`);
    draai(`assert.deepEqual(d.db.data.fluister['user-17'].weetjes.map(w=>w.tekst),['TWEEDE']);process.exit(0);`);
  });
}
