/* Migratiecommit weigert verouderde toestemming, bewaart actuele wijzigingen en
   bevestigt pas na duurzame commit plus herlezing. Uitsluitend synthetisch. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const row=()=>({id:'i',key:'synthetisch-lid',aanbiederId:'a',status:'actief',versie:1,vervaltOp:'2099-01-01',medisch:'SYNTHETISCH'});
function wereld(extra={}) {
 const db={data:{careIntake:[row()]},writable:true};let writes=0;
 const opslag=require('../server/kern/care/opslag')({db});
 const poort=require('../server/db/collectie-bewerken')({store:'json',db,save(){throw Error('geen gewone save');},
  saveDuurzaam(){writes++;if(extra.schrijf)return extra.schrijf();return {duurzaam:true};}});
 const kluisje=require('../server/kern/care/intakesleutel')({haalSleutel:()=>Buffer.alloc(32,43)});
 const werk=require('../server/kern/care/intakecommit')({opslag,kluisje,store:'json',bewerkCollectie:extra.poort?extra.poort(poort,db):poort});
 return {db,werk,writes:()=>writes};
}
test('commit gebruikt duurzame poort, herleest en is met hetzelfde plan herhaalbaar',async()=>{
 const w=wereld(),bron=structuredClone(w.db.data.careIntake),p=w.werk.plan(bron);
 bron[0].medisch='VERANDERD';p.rapport.omgezet=999;
 assert.equal(p.kandidaat,undefined);
 assert.deepEqual(await p.toepassen(),{ok:true,herhaald:false,omgezet:1,bevestigd:true});
 assert.equal(w.writes(),2);assert.equal(w.db.data.careIntake[0].migratieGeblokkeerd,true);
 assert.ok(!JSON.stringify(w.db.data).includes('SYNTHETISCH"'));
 assert.deepEqual(await p.toepassen(),{ok:true,herhaald:true,omgezet:1,bevestigd:true});assert.equal(w.writes(),4);
});
test('iedere tussentijdse bronwijziging stopt zonder overschrijven of save',async()=>{
 for(const wijzig of [r=>r[0].status='gestopt',r=>r[0].versie++,r=>r[0].medisch='NIEUW',r=>r.push({...row(),id:'twee'}),r=>r.pop()]) {
  const w=wereld(),p=w.werk.plan(w.db.data.careIntake);wijzig(w.db.data.careIntake);
  const actueel=structuredClone(w.db.data);const r=await p.toepassen();
  assert.equal(r.code,'BRON_GEWIJZIGD');assert.deepEqual(w.db.data,actueel);assert.equal(w.writes(),0);
 }
});
test('verdwenen collectie wordt niet opnieuw aangemaakt',async()=>{
 const w=wereld(),p=w.werk.plan(w.db.data.careIntake);delete w.db.data.careIntake;
 assert.equal((await p.toepassen()).code,'BRON_ONTBREEKT');assert.equal(Object.hasOwn(w.db.data,'careIntake'),false);
});
test('wijziging tussen commit en herlezing blijft staan en geeft geen succes',async()=>{
 const w=wereld({poort:(p,db)=>{let n=0;return (type,werk,o)=>{
  if(++n===2)db.data.careIntake[0].status='gestopt';return p(type,werk,o);
 };}}),p=w.werk.plan(w.db.data.careIntake),r=await p.toepassen();
 assert.equal(r.code,'NACONTROLE_VERSCHIL');assert.equal(r.fase,'controle');
 assert.equal(w.db.data.careIntake[0].status,'gestopt');assert.equal(w.db.data.careIntake[0].migratieGeblokkeerd,true);
 assert.equal((await p.toepassen()).code,'BRON_GEWIJZIGD');
});
test('schrijffout blijft fout; providerinhoud wordt niet gerapporteerd',async()=>{
 const w=wereld({schrijf(){throw Error('SYNTHETISCH-GEHEIM');}}),bron=structuredClone(w.db.data),p=w.werk.plan(w.db.data.careIntake);
 const r=await p.toepassen();assert.equal(r.code,'OPSLAG_ONBEVESTIGD');assert.deepEqual(w.db.data,bron);
 assert.ok(!JSON.stringify(r).includes('GEHEIM'));
});
test('onzekere zichtbare commit blijft geblokkeerd en kan opnieuw worden bevestigd',async()=>{
 let fout=true;const w=wereld({schrijf(){if(fout)throw Object.assign(Error('sync'),{snapshotZichtbaar:true});return {duurzaam:true};}});
 const p=w.werk.plan(w.db.data.careIntake);assert.equal((await p.toepassen()).code,'OPSLAG_ONBEVESTIGD');
 assert.equal(w.db.data.careIntake[0].migratieGeblokkeerd,true);fout=false;
 assert.equal((await p.toepassen()).herhaald,true);
});
test('niet-uitgevoerde callback en ongeldige JSON-bron kunnen geen succes opleveren',async()=>{
 const w=wereld({poort:()=>()=>({ok:true})});assert.equal((await w.werk.plan([row()]).toepassen()).code,'POORT_ONBEVESTIGD');
 for(const bron of [[{...row(),get extra(){throw Error('geen getter');}}],[{...row(),extra:undefined}],null])
  assert.equal(w.werk.plan(bron).code,'ONGELDIGE_BRON');
});

test('ongekwalificeerde opslag wordt geweigerd en ook niet-Error fouten blijven gesloten',async()=>{
 for(const store of [undefined,'postgres','memory'])
  assert.throws(()=>require('../server/kern/care/intakecommit')({store}),/niet gekwalificeerd/);
 const w=wereld({poort:()=>()=>{throw null;}});
 assert.equal((await w.werk.plan([row()]).toepassen()).code,'OPSLAG_ONBEVESTIGD');
});

test('ontvangst bevat geen brongegevens en bevestigt na verlies van het plan',async()=>{
 const w=wereld(),p=w.werk.plan(w.db.data.careIntake);
 assert.equal((await p.toepassen()).ok,true);
 const ontvangsten=w.db.data.careIntakeMigraties;
 assert.deepEqual(Object.keys(ontvangsten),[p.ontvangstId]);
 assert.deepEqual(Object.keys(ontvangsten[p.ontvangstId]).sort(),['kandidaatHash','omgezet','versie']);
 assert.equal(JSON.stringify(ontvangsten).includes('synthetisch'),false);
 assert.equal(JSON.stringify(ontvangsten).includes('SYNTHETISCH'),false);
 assert.deepEqual(await w.werk.herstel(p.ontvangstId),{ok:true,herhaald:true,omgezet:1,bevestigd:true});
});
test('ontvangst herstelt nooit gegevens na intrekking, wijziging of verwijdering',async()=>{
 for(const wijzig of [w=>w.db.data.careIntake[0].status='gestopt',w=>w.db.data.careIntake=[],w=>delete w.db.data.careIntake]) {
  const w=wereld(),p=w.werk.plan(w.db.data.careIntake);await p.toepassen();wijzig(w);
  const voor=structuredClone(w.db.data),writes=w.writes();
  assert.equal((await w.werk.herstel(p.ontvangstId)).code,'NACONTROLE_VERSCHIL');
  assert.deepEqual(w.db.data,voor);assert.equal(w.writes(),writes);
 }
});
test('ontbrekende, beschadigde en ongeldige ontvangst geeft geen bevestiging',async()=>{
 const w=wereld(),p=w.werk.plan(w.db.data.careIntake);
 assert.equal((await w.werk.herstel(p.ontvangstId)).code,'ONTVANGST_ONTBREEKT');
 await p.toepassen();w.db.data.careIntakeMigraties[p.ontvangstId].omgezet=-1;
 assert.equal((await w.werk.herstel(p.ontvangstId)).code,'ONTVANGST_VERSCHIL');
 assert.equal((await p.toepassen()).code,'ONTVANGST_VERSCHIL');
 for(const id of [null,{},'__proto__','constructor',''])
  assert.equal((await w.werk.herstel(id)).code,'ONGELDIGE_ONTVANGST');
});
test('onzekere commit bewaart ontvangst samen met kandidaat; herstel vereist duurzaamheid',async()=>{
 let fail=true;const w=wereld({schrijf(){if(fail)throw Object.assign(Error('sync'),{snapshotZichtbaar:true});return {duurzaam:true};}});
 const p=w.werk.plan(w.db.data.careIntake);
 assert.equal((await p.toepassen()).ok,false);
 assert.equal(Object.hasOwn(w.db.data.careIntakeMigraties,p.ontvangstId),true);
 assert.equal((await w.werk.herstel(p.ontvangstId)).code,'OPSLAG_ONBEVESTIGD');
 fail=false;assert.equal((await w.werk.herstel(p.ontvangstId)).bevestigd,true);
});
