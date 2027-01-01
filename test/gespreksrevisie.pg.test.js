/* Echte PostgreSQL-dossiercommit. Actorselectie is een fixture; dit bewijst
   opslagconcurrentie en geen volledige HTTP-sessie- of modelkwalificatie. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const { randomUUID }=require('node:crypto');
const url=process.env.DATABASE_URL || process.env.PG_URL;
const skip=require('./infra').vereist('pg',!!url,'Gespreksrevisie vereist PostgreSQL');
test('wisrevisie blijft gelden bij stale caches en gelijktijdige PostgreSQL-schrijvers', { skip,timeout:60000 }, async t=> {
  const iso=await require('./lib/living-world-pg-database')(url);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-gesprek-pg-'));
  Object.assign(process.env,{ DATABASE_URL:iso.url,PG_URL:'',RTG_DATA_DIR:dir,NODE_ENV:'test',RTG_MAGNAAT_TEST:'1' });
  const store=require('../server/pg').maakPg({ url:iso.url,merge3:require('../server/db/merge').merge3,
    kluis:require('../server/kluis'),log:{ warn() {} } });
  await store.schema();
  const accounts=require('../server/accounts'); accounts.init(); await accounts.startPostgres();
  const S=require('../server/accounts/state'), tx=require('../server/accounts/transactie');
  const context=require('../server/db/verzoekcontext'), gebonden=require('../server/accounts/gebonden');
  let raw={}, chain=Promise.resolve(), user, wacht=null;
  const db={}; Object.defineProperty(db,'data',{ get:()=>context.dataVoor(raw),set:v=>{ if(!context.zetWortel(v)) raw=v; } });
  const state={ db,getExternCb:()=>null,getRuweData:()=>raw,setRuweData:v=>{ raw=v; } };
  const slot=fn=>{ const r=chain.then(fn,fn); chain=r.catch(()=>{}); return r; };
  const grens=require('../server/db/postgres-verzoeken')({ store:'postgres',db,state,motor:()=>store,slot,basisKlaar:()=>true });
  grens.gestart();
  const web=require('../server/web'),app=web(); app.use(grens.middleware()); app.use(web.json());
  app.post('/seed',async(_req,res)=>{
    tx.begin(); user=await accounts.createUser({ email:'gesprek@proef.test',password:'synthetic-123',realName:'Proef',tier:'rtg' });
    accounts.saveMemberState(user.id,{ conversation:[{ from:'rahul',text:'SYNTHETISCH-GEWIST',channel:'assistent' }] });
    db.data.bewijs=[{ kind:'gespreksrevisie-fixture' }]; context.noteerSave();
    res.json({ ok:true });
  });
  app.post('/wis',async(_req,res)=>{
    const r=require('../server/kern/ai/draad')({ accounts,broadcastSync() {} })(user,{ ok:true });
    if(wacht) await wacht(); res.status(r.status || 200).json(r);
  });
  app.post('/schrijf',async(req,res)=>{
    accounts.saveMemberState(user.id,req.body);
    if(wacht) await wacht(); res.json({ ok:true });
  });
  const srv=await new Promise(r=>{ const s=app.listen(0,'127.0.0.1',()=>r(s)); });
  const post=async(p,b={})=>fetch('http://127.0.0.1:'+srv.address().port+p,{ method:'POST',headers:{ 'Content-Type':'application/json' },body:JSON.stringify(b) });
  const row=async()=> (await store.pool.query('SELECT id,member_state FROM users WHERE id=$1',[user.id])).rows[0];
  const herstel=async()=>{ await accounts.startPostgres(); await grens.herstelNu(); };
  const oudNode=process.env.NODE_ENV; process.env.NODE_ENV='production';
  try {
    assert.equal((await post('/seed')).status,200);
    const oud=accounts.getMemberState(user.id), oudeRij=await row();
    await t.test('de echte wiseigenaar commit de nieuwe revisie; oud dossier wordt geweigerd',async()=>{
      assert.equal((await post('/wis')).status,200);
      const na=await row(), md=JSON.parse(gebonden.lees('member_state',na));
      assert.deepEqual(md.conversation,[]); assert.match(md.aiGesprekVersie,/^[a-f0-9-]{36}$/);
      assert.equal((await post('/schrijf',oud)).status,409);
      assert.equal((await row()).member_state,na.member_state);
    });
    await t.test('een achterlopende lokale cache mag de PostgreSQL-wisrevisie niet vervangen',async()=>{
      const na=await row();
      S.db.prepare('UPDATE users SET member_state=? WHERE id=?').run(oudeRij.member_state,user.id);
      assert.equal((await post('/wis')).status,409);
      assert.equal((await row()).member_state,na.member_state);
      await herstel();
    });
    await t.test('een onafhankelijke PostgreSQL-verbinding wint vóór de oude dossiercommit',async()=>{
      const gestart=Promise.withResolvers(), hervat=Promise.withResolvers();
      wacht=async()=>{ gestart.resolve(); await hervat.promise; };
      const md=accounts.getMemberState(user.id), oudSchrijven=post('/schrijf',{ ...md,voorkeur:'oude-aanvraag' });
      await gestart.promise;
      const nieuwe={ ...md,conversation:[],aiGesprekVersie:randomUUID() };
      const verzegeld=gebonden.zegel('member_state',user.id,JSON.stringify(nieuwe));
      const client=await store.pool.connect();
      try { await client.query('UPDATE users SET member_state=$1 WHERE id=$2',[verzegeld,user.id]); }
      finally { client.release(); hervat.resolve(); wacht=null; }
      assert.equal((await oudSchrijven).status,409);
      assert.equal((await row()).member_state,verzegeld);
      await herstel(); assert.deepEqual(accounts.getMemberState(user.id),nieuwe);
    });
  } finally {
    process.env.NODE_ENV=oudNode;
    grens.stop(); await new Promise(r=>{ srv.close(r);srv.closeAllConnections(); });
    await accounts.flushBijAfsluiten(); await store.sluit(); S.db.close();
    await iso.close(); fs.rmSync(dir,{ recursive:true,force:true });
  }
});
