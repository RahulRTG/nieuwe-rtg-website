'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');

for (const store of ['json', 'sqlite'])
test(store + ': echte zakelijke broker herstelt preview en ontvangst na harde herstart', t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-workos-broker-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const env = { ...process.env, RTG_STORE: store, RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '',
    REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test', RTG_SAVE_MS: '3600000' };
  const draai = code => spawnSync(process.execPath, ['-e', `
    const assert=require('node:assert/strict'),h=require('./test/lib/experience-workos-local')();
    const stand=()=>JSON.stringify({tenants:h.data.tenants,werkruimtes:h.data.werkruimtes,experiencePlatform:h.data.experiencePlatform});
    const klaar=uit=>process.stdout.write(JSON.stringify(uit)+'\\n',()=>process.kill(process.pid,'SIGKILL'));
    (async()=>{${code}})().catch(e=>{console.error(e);process.exit(1)});
  `], { cwd: path.join(__dirname, '..'), env, encoding: 'utf8', timeout: 20000 });
  const lees = r => {
    assert.equal(r.signal, 'SIGKILL', r.stderr + r.stdout);
    return JSON.parse(r.stdout.trim().split('\n').at(-1));
  };
  const p = lees(draai(`
    await h.bewerk({tenants:'kaart',werkruimtes:'kaart'},v=>{
      v.tenants.T={org:'T',werkruimtes:['W'],contract:{pakket:'proef',apiPerUur:100}};
      v.werkruimtes.W={code:'W',leden:{L:{id:'L',naam:'Pia',rtgKey:'user-42',status:'actief',rollen:[{id:'projectleider'}]}}};
    },{duurzaam:true});
    const uit=await h.preview();assert.equal(uit.status,200);assert.equal(uit.body.ok,true);
    assert.equal(h.data.werkruimtes.W.taken,undefined);
    klaar(uit.body.preview);
  `));
  const body = JSON.stringify({ previewId: p.id, idempotencyKey: 'workos-local-001', confirmed: true });
  // Verse opslaginstantie: geen herinnering aan de preview of het plan in RAM.
  const teruggerold = lees(draai(`
    const b=${body};assert.ok(h.data.werkruimtes.W.handelplannen[${JSON.stringify(p.parameters.planId)}]);
    assert.equal((await h.execute({...b,confirmed:false})).body.code,'CONFIRMATION_REQUIRED');
    assert.equal(h.data.werkruimtes.W.taken,undefined);
    const voor=stand();
    h.fouten.naBroker=true;
    await assert.rejects(h.execute(b),/Testfout na brokerafronding/);
    assert.equal(stand(),voor);
    assert.equal(h.experience.evidence('user-42').evidence.length,0);
    klaar({stand:voor});
  `));
  // Geen latere succesvolle commit mag een onvolledige terugrol verhullen.
  const geslaagd = lees(draai(`
    assert.equal(stand(),${JSON.stringify(teruggerold.stand)});
    const uit=await h.execute(${body});assert.equal(uit.body.ok,true);assert.equal(uit.body.replay,false);
    klaar(uit.body);
  `));
  // Na succes en SIGKILL moet dezelfde ontvangst uit de schijf komen.
  const herhaald = lees(draai(`
    const uit=await h.execute(${body});assert.equal(uit.status,200);assert.equal(uit.body.replay,true);
    const w=h.data.werkruimtes.W;
    assert.equal(Object.keys(w.taken).length,1);assert.equal(w.actiebonnen.length,1);
    assert.equal(w.journaal.length,1);assert.deepEqual(w.handelplannen,{});
    const bewijs=h.leesRuwBewijs();
    assert.equal(h.experience.evidence('user-42').evidence.length,0);
    assert.equal(bewijs.evidence.length,1);assert.equal(bewijs.integrity.valid,true);
    assert.equal(bewijs.evidence[0].result.actiebon.id,w.actiebonnen[0].id);
    assert.equal(h.data.tenants.T.contract.teller.n,4);
    const inzage=await h.bewijs();assert.equal(inzage.status,200);assert.equal(inzage.body.evidence.length,1);
    const http=await require('./test/lib/experience-workos-http')(h);
    const stuur=require('./server/kern/stuur').maakStuur({crypto:require('node:crypto'),app:{}});
    const viaRahul=()=>stuur.stuurRoep({socket:{localPort:http.port},get:()=> 'Bearer '+http.token},
      '/api/experience/evidence',{werkruimte:'W',world:'work'},{wereld:'member'});
    const herlezen=await viaRahul();
    assert.equal(herlezen.status,200,'Rahul moet de werkbon na harde herstart kunnen teruglezen.');
    assert.equal(herlezen.antwoord.evidence.length,1);
    assert.equal(herlezen.antwoord.evidence[0].result.actiebon.id,w.actiebonnen[0].id);
    await h.bewerk('werkruimtes',ws=>{ws.W.leden.L.rollen=[]},{duurzaam:true});
    const nee=await h.execute(${body});assert.equal(nee.status,403);assert.equal(nee.body.evidence,undefined);
    const geenBewijs=await h.bewijs();assert.equal(geenBewijs.status,403);assert.equal(geenBewijs.body.evidence,undefined);
    const geenRahulBewijs=await viaRahul();assert.equal(geenRahulBewijs.status,403);
    assert.equal(geenRahulBewijs.antwoord.evidence,undefined);await http.close();
    klaar(uit.body);
  `));
  assert.equal(herhaald.evidence.id, geslaagd.evidence.id);
  assert.equal(herhaald.actiebon.id, geslaagd.actiebon.id);
  const ingetrokken = lees(draai(`
    const uit=await h.execute(${body});assert.equal(uit.status,403);assert.equal(uit.body.evidence,undefined);
    const inzage=await h.bewijs();assert.equal(inzage.status,403);assert.equal(inzage.body.evidence,undefined);
    assert.equal(h.data.werkruimtes.W.actiebonnen.length,1);klaar({ok:true});
  `));
  assert.equal(ingetrokken.ok, true);
});
