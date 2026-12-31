/* Een auditprojectie bewaart haar snapshot, geen cacheverwijzingen naar
   reeds verzamelde rijobjecten. Vastgehouden rijen behouden hun identiteit. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),path=require('node:path');
test('dode rijverwijzingen verdwijnen na GC; snapshot en vastgehouden rij blijven gelijk',()=>{
 const code=`
 const assert=require('node:assert/strict'),P=require('./server/db/audit-projectie'),p=P();
 const rows=Array.from({length:4096},(_,i)=>({nr:i+1,tekst:JSON.stringify({nr:i+1,tekst:'rij-'+i})}));
 const image=p.volgende(null,rows,1),list=p.lijst(image,false),held=list[0];
 for(let i=0;i<list.length;i++)void list[i];
 const tick=()=>new Promise(r=>setImmediate(r));
 (async()=>{
  for(let i=0;i<5;i++){await tick();global.gc();await tick();}
  let dead=0;for(const page of image.paginas)for(const ref of P.proef.kaart(page).values())if(!ref.deref())dead++;
  assert.equal(dead,0,'dode rijverwijzingen horen niet in de paginacache te blijven');
  assert.equal(list[0],held);assert.equal(list.length,4096);
  for(let i=0;i<list.length;i++)assert.equal(JSON.stringify(list[i]),rows[i].tekst);
  // Een nieuwe lezing kan een verzamelde rij vervangen voordat de oude
  // opruimcallback zijn beurt krijgt. Die callback mag de nieuwe rij niet wissen.
  void list[1024];
  for(const n of [2048,2304,2560,2816,3072])void list[n];
  await tick();global.gc();
  const replacement=list[1024];
  await tick();
  for(const n of [2048,2304,2560,2816,3072])void list[n];
  assert.equal(list[1024],replacement,'oude opruimcallback bewaart een nieuwere rijverwijzing');
  const tail=p.volgende(null,rows.slice(0,127),1),old=p.lijst(tail,false),kept=old[0];
  const next=p.volgende(tail,rows.slice(127,1024),1),current=p.lijst(next,false);
  for(let i=0;i<current.length;i++)void current[i];
  for(let i=0;i<5;i++){await tick();global.gc();await tick();}
  assert.equal(current[0],kept,'sluiten van de staart behoudt levende rij-identiteit');
  assert.equal(old[0],kept,'de oude snapshot houdt zijn eigen levende rij');
  assert.equal(old.length,127);assert.equal(current.length,1024);
  for(let i=0;i<current.length;i++)assert.equal(JSON.stringify(current[i]),rows[i].tekst);
 })().catch(e=>{console.error(e);process.exitCode=1;});`;
 const r=spawnSync(process.execPath,['--expose-gc','-e',code],{cwd:path.join(__dirname,'..'),env:{...process.env,NODE_ENV:'test'},encoding:'utf8',timeout:20000});
 assert.equal(r.status,0,r.stderr+'\n'+r.stdout);
});
