'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const {startServer,stop,elevateTier} = require('./helper');
function client(request) {
  const window = {addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,make)=>make}};
  vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window,AbortController});
  const data = window.RTGWidgetData, module = data.definition()({session:{unchanged:()=>true},request});
  return {data,module,read:id=>module.actions['desktop.widget.read'].run({id,fresh:true})};
}
test('domeinprojecties lezen echte eigen data en behouden de Lifestyle-poort', {timeout:90000}, async t => {
  const srv = await startServer({env:{RTG_AI_UIT:'1'}});
  async function post(url,body={},token) {
    const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    const j=await r.json(); if (!r.ok) throw Object.assign(new Error(j.error||'request-failed'),{status:r.status}); return j;
  }
  const modules=[];
  try {
    async function member(name) {return post('/api/auth/register',{name,email:name+Date.now()+'@widgets.test',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});}
    const own=await member('eigen'), other=await member('ander'), office=await post('/api/office/login',{code:'RTG-OFFICE'});
    await elevateTier(srv.base,own.token,'lifestyle',office.token);
    const calls=[];
    const a=client((url,body)=>{calls.push(url);return post(url,body,own.token);}), b=client((url,body)=>post(url,body,other.token));
    modules.push(a.module,b.module);
    await post('/api/member/rechterhand/maison/taak',{wat:'Eigen huis voorbereiden',dag:'2027-01-03'},own.token);
    await post('/api/member/rechterhand/cellier/zet',{naam:'Eigen kelder',kleur:'rood',aantal:2},own.token);
    await post('/api/home/onderhoud/meld',{titel:'Eigen raam herstellen',plek:'Woonkamer'},own.token);
    await post('/api/gedachten/zet',{tekst:'Mijn eigen gedachte'},own.token);
    for (const id of a.data.overviewIds.filter(id=>a.data.sourceKind(id)==='member')) await t.test(id,async()=>{
      const response=await a.read(id), projection=a.data.overview(id,response);
      assert.ok(Array.isArray(projection.rows)); assert.ok(projection.rows.length<=3);
      const again=await a.read(id);
      assert.deepEqual(a.data.overview(id,again),projection,'preview verandert de broninhoud niet');
    });
    assert.equal(a.data.overview('maison',await a.read('maison')).rows[0].title,'Eigen huis voorbereiden');
    assert.equal(a.data.overview('maison',await a.read('maison')).rows[0].status,'openTask');
    assert.equal(a.data.overview('cellier',await a.read('cellier')).rows[0].title,'Eigen kelder');
    assert.equal(a.data.overview('gedachten',await a.read('gedachten')).rows[0].title,'Mijn eigen gedachte');
    assert.equal(b.data.overview('gedachten',await b.read('gedachten')).rows.length,0);
    assert.equal(b.data.overview('onderhoud',await b.read('onderhoud')).rows.length,0);
    await assert.rejects(b.read('maison'),e=>e.status===403);
    assert.equal(calls.some(path=>/\/(zet|klaar|weg|af|meet|schenk|stuur)$/.test(path)),false);
  } finally {modules.forEach(m=>m.destroy());await stop(srv);}
});
test('onvolledige bron is geen leeg overzicht, vreemde velden worden niet getoond',()=>{
  const f=client(()=>Promise.reject(new Error('unexpected network')));
  for(const id of f.data.overviewIds) assert.throws(()=>f.data.overview(id,{}),/invalid-widget-data/,id);
  const view=f.data.overview('maison',{taken:[{wat:'<script>ongeldige markup</script>',klaar:false,telefoon:'privé',geheim:'niet projecteren'}]});
  assert.equal(view.rows[0].title,'<script>ongeldige markup</script>');
  assert.equal(JSON.stringify(view).includes('privé'),false);
  assert.throws(()=>f.data.overview('maison',{taken:[{wat:'Taak'}]}),/invalid-widget-state/);
  assert.throws(()=>f.data.overview('cellier',{flessen:[{naam:{html:'x'}}]}),/invalid-widget-field/);
  assert.throws(()=>f.data.overview('voeding',{week:[{}]}),/invalid-widget-data/);
  f.module.destroy();
});
