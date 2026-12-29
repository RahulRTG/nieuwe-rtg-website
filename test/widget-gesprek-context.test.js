'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){let token='lid-a',denied=false;const contexts=[],urls=[],events={},document={title:'Berichten'};
 const window={location:{href:'https://rtg.test/apps/comm.html'},localStorage:{getItem(){if(denied)throw new Error('opslag dicht');return token;}},
  history:{replaceState(a,b,url){urls.push(url);}},RTGAdaptief:{context(c){contexts.push(c);}},addEventListener(e,fn){events[e]=fn;}};
 vm.runInNewContext(fs.readFileSync('public/apps/comm-context.js','utf8'),{window,document,URL});
 return {api:window.RTGCommContext,document,contexts,urls,events,setToken(t){token=t;},deny(){denied=true;}};
}
test('gesprekscontext draagt alleen de actuele verwijzing en herroept die bij sessiewisseling',()=>{
 const h=setup(),id='gsp_0123456789abcdef';h.api.zet({id,titel:'Mijn gesprek',berichten:['Geheime inhoud'],deelnemers:['Persoon'],concept:'Eigen concept'});
 assert.equal(h.contexts.at(-1).object.id,id);assert.equal(h.urls.at(-1),'/apps/comm.html?gesprek='+id);assert.doesNotMatch(JSON.stringify(h.contexts),/Geheime inhoud|Persoon|Eigen concept/);
 h.setToken('lid-b');h.events.storage();assert.equal(h.api.sessieActueel(),false);assert.equal(h.contexts.at(-1).object,null);assert.equal(h.document.title,'Berichten');
 h.api.zet({id,titel:'Oud antwoord'});assert.equal(h.contexts.at(-1).object,null);
});
test('bronkanalen en ontoegankelijke browseropslag krijgen geen verzonnen gespreksidentiteit',()=>{
 const h=setup();h.api.zet({id:'bron:overheid',titel:'Officiële post'});assert.equal(h.contexts.at(-1).object,null);assert.equal(h.urls.length,0);
 h.deny();assert.doesNotThrow(()=>h.api.publiceer());assert.equal(h.api.sessieActueel(),false);assert.equal(h.contexts.at(-1).object,null);
});
