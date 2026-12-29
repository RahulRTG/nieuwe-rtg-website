'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {startServer,stopHard} = require('./helper');

test('Care: actuele deling, neutrale uitgangen en intrekking over HTTP en een procesherstart', async t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-care-consent-'));
  let srv, lid, supplier;
  t.after(async()=>{if(srv)await stopHard(srv.child);fs.rmSync(dir,{recursive:true,force:true});});
  const api=async(pad,body,token)=>{
    const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});
    return {status:r.status,body:await r.json()};
  };
  async function start(){
    srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,DEMO_SUPPLIER:'ZENITH',RTG_EXTERNE_AI_UIT:'1'}});
    lid=(await api('login',{tier:'rtg'})).body.token;
    supplier=(await api('supplier/login',{username:'rahul',password:'Imran'})).body.token;
    assert.ok(lid && supplier);
  }
  await start();
  const datum=new Date(Date.now()+86400000).toISOString().slice(0,10);
  const aanbieders=(await api('care',{},lid)).body.aanbieders;
  const a=aanbieders.find(a=>a.id==='zenith'), b=a.behandelingen[0];
  const deling=await api('care/intake/deel',{aanbiederId:a.id,medisch:'SYNTHETISCHE-INHOUD-ALLEEN-ZORG'},lid);
  assert.equal(deling.status,200);
  await api('zorgprofiel/zet',{allergenen:['SYNTHETISCH'],medisch:'SYNTHETISCH-PROFIEL',delen:true},lid);
  const boek=await api('care/boek',{aanbiederId:a.id,behandelingId:b.id,datum,tijd:b.tijden[0]},lid);
  assert.equal(boek.status,200);
  const ref=boek.body.boeking.ref;
  assert.equal((await api('care/betaal',{ref},lid)).status,200);
  const agenda=async()=>{
    const r=await api('supplier/care/agenda',{datum},supplier);
    assert.equal(r.status,200);return r.body.afspraken.find(x=>x.ref===ref);
  };
  assert.equal((await agenda()).intake,'SYNTHETISCHE-INHOUD-ALLEEN-ZORG');
  assert.equal((await agenda()).zorg.medisch,'SYNTHETISCH-PROFIEL');
  const regels=(await api('pay/overzicht',{},lid)).body.geschiedenis.filter(x=>x.oms==='Reservering '+ref);
  assert.equal(regels.length,1);
  assert.equal((await api('care/intake/stop',{id:deling.body.intake.id},lid)).status,200);
  assert.equal((await agenda()).intake,null);
  await stopHard(srv.child);srv=null;
  await start();
  assert.equal((await agenda()).intake,null,'intrekking blijft na procesherstart gelden');
  await api('care/intake/deel',{aanbiederId:a.id,medisch:'NIEUWE-SYNTHETISCHE-INHOUD'},lid);
  assert.equal((await agenda()).intake,null,'opnieuw delen heropent geen oude boekingskopie');
  await api('zorgprofiel/zet',{allergenen:[],medisch:'',delen:false},lid);
  assert.equal((await agenda()).zorg,null,'intrekking van het profiel bereikt de bestaande afspraak');
});
