#!/usr/bin/env node
'use strict';
/* Bind de CI-meting aan de exacte bron; dit geeft geen productievrijgave. */
const fs=require('node:fs'), cp=require('node:child_process'), crypto=require('node:crypto');
const dir='.release/appbewijs'; fs.mkdirSync(dir,{recursive:true});
const report={schema:'rtg-app-measurement-run-v1',commit:process.env.CANDIDATE_SHA,runner:process.env.WORKFLOW_SHA,
  scope:'Geisoleerde appmetingen; geen productie- of onafhankelijke vrijgave.',status:'INCOMPLETE',files:[],steps:{}};
try {
  const start=JSON.parse(fs.readFileSync(dir+'/start.json'));
  Object.assign(report,{startedAt:start.startedAt,node:start.node});
  if(start.commit!==report.commit||cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==report.commit)throw Error('Andere checkout');
  const gate=require('./lib/stempel').eisSchoneBoom('appbewijs');
  if(!gate.ok)throw Error(gate.reden);
  const steps=JSON.parse(process.env.STEP_OUTCOMES);
  for(const name of ['taken','rollen','objecten','waarheid','bevoegd','bediening','versheid'])report.steps[name]=steps[name]?.outcome||'missing';
  const names=['VOLTOOIPROEF.json','ROLPROEF.json','IDOR.json','LIEGRONDE.json','BEVOEGD.json','APPWERKT.json',require('./lib/bewijsraakvlak').REGISTER];
  for(const name of names){
    try {
      const bytes=fs.readFileSync(name), value=JSON.parse(bytes), stamp=value.stempel;
      const measured=/^[0-9a-f]{7,40}$/.test(stamp?.commit||'')
        ? cp.execFileSync('git',['rev-parse','--verify',stamp.commit+'^{commit}'],{encoding:'utf8'}).trim() : null;
      const fresh=measured===report.commit&&stamp.boomVuil===false&&Date.parse(stamp.op)>=Date.parse(start.startedAt);
      const dest=dir+'/'+(fresh?'registers':'niet-gekwalificeerd');fs.mkdirSync(dest,{recursive:true});fs.writeFileSync(dest+'/'+name,bytes);
      report.files.push({name,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),fresh});
    }catch(e){report.files.push({name,fresh:false,error:e.message});}
  }
  const apps=JSON.parse(fs.readFileSync('APPWERKT.json'));
  const expectedRows=require('./appwerkt').rijen();
  const key=r=>JSON.stringify([r.app,r.functie,r.ingang]);
  const expected=expectedRows.length, measuredKeys=apps.regels.map(key).sort();
  const complete=expected>0&&new Set(measuredKeys).size===expected&&
    JSON.stringify(measuredKeys)===JSON.stringify(expectedRows.map(key).sort());
  report.apps={expected,measured:apps.regels.length,statuses:apps.telling};
  if(Object.values(report.steps).every(x=>x==='success')&&report.files.every(x=>x.fresh)&&
    complete&&apps.regels.every(r=>r.status==='BEWEZEN'))report.status='PASS';
}catch(e){report.error=e.message;}
report.finishedAt=new Date().toISOString();fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));if(report.status!=='PASS')process.exitCode=1;
