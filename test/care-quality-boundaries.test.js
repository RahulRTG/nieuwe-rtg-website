'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const plain = x => JSON.parse(JSON.stringify(x));
function laad(file, seams = {}) {
  const full = path.join(root, file);
  const mod = { exports: {} };
  const localRequire = id => Object.hasOwn(seams, id) ? seams[id] :
    require(id.startsWith('.') ? path.resolve(path.dirname(full), id) : id);
  vm.runInThisContext('(function(require,module,exports){' + fs.readFileSync(full, 'utf8') + '\n})', { filename: full })(localRequire, mod, mod.exports);
  return mod.exports;
}
function wereld(extra = {}) {
  const rows = { careIntake: [], careBoekingen: [], careAanbieders: [] };
  const a = { id: 'a', naam: 'SYNTHETISCHE KLINIEK', supplierCode: 'S1', behandelaars: [] };
  const b = { id: 'b', naam: 'SYNTHETISCHE BEHANDELING', behandelaarId: 'p', tijden: ['10:00','11:00'], duurMin: 30, prijs: 10 };
  a.behandelingen = [b]; rows.careAanbieders.push(a);
  const notes = [], payments = [];
  const ctx = {
    demoAanbod: true, // deze fixture toetst deling; persoonlijke bevoegdheid heeft eigen tegenproeven
    opslag: { bak: n => rows[n] || (rows[n] = []), kijk: n => rows[n] || [], zetBak: (n,v) => { rows[n]=v; } },
    save() {}, crypto, schoon: x => String(x || ''), notify: (key,note) => notes.push({key,note}),
    zorgMee: () => null, zorgVoor: () => null, nu: () => new Date().toISOString(),
    vandaag: () => '2090-01-01', INTAKE_DAGEN: 90, lijsten() {},
    aanbiederVan: id => id === a.id ? a : null, behandelingVan: () => b,
    intakeActief: (key,id) => rows.careIntake.find(i => i.key===key && i.aanbiederId===id && i.status==='actief' && i.vervaltOp >= '2026-01-01'),
    intakesleutel: require('../server/kern/care/intakesleutel')({haalSleutel: () => Buffer.alloc(32,7)}),
    betaalZaak: async o => { payments.push(o); return {ok:true, betaaldCenten:o.centen}; }
  };
  Object.assign(ctx, extra);
  Object.assign(ctx, require('../server/kern/care/leden')(ctx));
  const zaak = require('../server/kern/care/zaak')(ctx);
  const sess = {key:'user-1',tier:'rtg'};
  const deel = tekst => ctx.careIntakeDeel(sess.key, a.id, tekst || 'SYNTHETISCHE CONTEXT');
  const boek = () => ctx.careBoek(sess,'Test', {aanbiederId:a.id,behandelingId:b.id,datum:'2090-01-01',tijd:'10:00'}).boeking;
  const lees = actor => zaak.careAgenda('S1','2090-01-01',actor).afspraken[0]?.intake;
  return {rows,ctx,zaak,sess,deel,boek,lees,notes,payments};
}
async function gedeeld() {
  const w = wereld(); w.deling = w.deel(); w.boeking=w.boek();
  assert.equal((await w.ctx.careBetaal(w.sess,w.boeking.ref)).ok,true);
  assert.equal(w.lees(),'SYNTHETISCHE CONTEXT');
  return w;
}
test('de echte agenda projecteert medische inhoud alleen voor de actuele toegewezen professional', async()=>{
  let geldig=true;
  const persoonseis=require('../server/kern/persoonseis')({sleutelLid:id=>'account-'+id,
    identiteitVan:()=>({geverifieerd:true}),vakbewijsHeeft:()=>({ok:geldig})});
  const w=wereld({demoAanbod:false,persoonseis});
  w.rows.careAanbieders[0].behandelaars=[{id:'p',lid:7}];
  w.deel();const bk=w.boek();await w.ctx.careBetaal(w.sess,bk.ref);
  assert.equal(w.lees({manager:true,role:'eigenaar'}),undefined);
  assert.equal(w.lees({lid:8,manager:true}),undefined);
  assert.equal(w.lees({lid:7}),'SYNTHETISCHE CONTEXT');
  geldig=false;assert.equal(w.lees({lid:7}),undefined);
});
test('intrekken sluit de leveranciersprojectie; nieuwe toestemming heropent geen oude kopie',async()=>{
  const w=await gedeeld();
  assert.equal(w.ctx.careIntakeStop('ander',w.deling.intake.id).status,404);
  assert.equal(w.lees(),'SYNTHETISCHE CONTEXT');
  assert.equal(w.ctx.careIntakeStop(w.sess.key,w.deling.intake.id).ok,true);
  assert.equal(w.lees(),null);
  w.deel('NIEUWE CONTEXT');
  assert.equal(w.lees(),null);
});
test('verlopen toestemming sluit de leveranciersprojectie',async()=>{
  const w=await gedeeld(); w.rows.careIntake[0].vervaltOp='2000-01-01';
  assert.equal(w.lees(),null);
});
test('bijwerken van de intake maakt oude inhoud niet opnieuw raadpleegbaar',async()=>{
  const w=await gedeeld(); w.deel('BIJGEWERKT');
  assert.equal(w.lees(),null);
});
test('boekingen zonder herkomst worden niet aan een latere toestemming gekoppeld',async()=>{
  const w=await gedeeld(); delete w.rows.careBoekingen[0].intakeId;
  assert.equal(w.lees(),null);
});
test('andere aanbieder krijgt geen afspraken of intake',async()=>{
  const w=await gedeeld(); assert.equal(w.zaak.careAgenda('S2','2090-01-01').status,409);
});
test('intrekking blijft gelden na opnieuw opbouwen uit geserialiseerde domeindata',async()=>{
  const w=await gedeeld(); w.ctx.careIntakeStop(w.sess.key,w.deling.intake.id);
  const snapshot=JSON.parse(JSON.stringify(w.rows));
  const next=wereld(); Object.assign(next.rows,snapshot);
  assert.equal(next.lees(),null);
});
test('legacy toestemming krijgt bij bijwerken een nieuwe versie',async()=>{
  const w=wereld(); w.deel(); delete w.rows.careIntake[0].versie;
  const bk=w.boek(); await w.ctx.careBetaal(w.sess,bk.ref);
  assert.equal(w.lees(),'SYNTHETISCHE CONTEXT');
  w.deel('BIJGEWERKT'); assert.equal(w.lees(),null);
});
test('betaalomschrijving bevat geen aanbieder of behandeling',async()=>{
  const w=await gedeeld(); assert.equal(w.payments[0].oms,'Reservering '+w.boeking.ref);
});
test('pakketbetalingen bevatten alleen een referentie, geen naam of behandeltype',async()=>{
  const rows={carePakketBoekingen:[{ref:'P1',key:'user-1',naam:'SYNTHETISCHE MEDISCHE CONTEXT',codenaam:'Test',at:new Date().toISOString(),verdeling:{zorgCode:'S1',hotelCode:'S2',zorgCenten:100,hotelCenten:100}}],careBoekingen:[]};
  const calls=[];
  const pay=require('../server/kern/care/pakketbetaal')({
    opslag:{kijk:n=>rows[n]},nu:()=>new Date().toISOString(),save(){},notify(){},
    betaalZaak:async o=>{calls.push(o); return {ok:true, betaaldCenten:o.centen};}
  });
  assert.equal((await pay.carePakketBetaal({key:'user-1'},'P1',null,{pakketVan:()=>null,nachtprijsVan:()=>0})).ok,true);
  assert.equal(calls.length,2);
  assert.ok(calls.every(o=>o.oms==='Pakket P1'));
});
function schrijver(naam) {
  const db={data:{notifications:{},meldingVoorkeur:{}}}, sse=[], push=[];
  const deps={db,save(){},crypto,DEMO:false,bus:{publish:(kind,n)=>sse.push(n.data)},
    kern:{},sseToCustomer:(dest,event,n)=>sse.push(n),sendPush:(dest,n)=>push.push(n),sendPushToUser:(id,n)=>push.push(n)};
  const factory=laad('server/opzet/'+naam+'.js',{
    '../lib/verraad':{sla:()=>false},
    './push':()=>({sendPush:deps.sendPush,sendPushToUser:deps.sendPushToUser})
  });
  return {db,sse,push,api:factory(deps)};
}
const inhoud={scope:'care',title:'SYNTHETISCHE KLINIEK',body:'SYNTHETISCHE METING',icon:'zorg',url:'/diagnose/123',extra:{waarde:42},tag:'diagnose'};
for(const naam of ['meldingen','meldaan']) test(naam+': minimale projectie voor opslag, SSE en push',()=>{
  const w=schrijver(naam); const fn=w.api.notify || w.api.meldLid;
  fn('user-1',inhoud);
  const n=w.db.data.notifications['user-1'][0];
  assert.equal(n.title,'RTG'); assert.equal(n.body,'Er staat een nieuw bericht voor u klaar.');
  assert.deepEqual(Object.keys(n).sort(),['at','body','icon','id','read','scope','title'].sort());
  assert.equal(w.sse.length,1); assert.equal(w.push.length,2);
  assert.ok([...w.sse,...w.push].every(x=>JSON.stringify(x)===JSON.stringify(n)));
  assert.equal(inhoud.title,'SYNTHETISCHE KLINIEK','bronobject niet wijzigen');
});
test('zorgmeldingen mogen niet naar een hele pas worden uitgezonden',()=>{
  const w=schrijver('meldingen'); w.api.notify.broadcast('rtg',inhoud);
  assert.equal(Object.keys(w.db.data.notifications).length,0);
  assert.equal(w.sse.length,0); assert.equal(w.push.length,0);
});
for(const naam of ['meldingen','meldaan']) test(naam+': voorkeur en niet-zorginhoud behouden',()=>{
  const w=schrijver(naam); const fn=w.api.notify || w.api.meldLid;
  w.db.data.meldingVoorkeur['user-1']={care:false}; fn('user-1',inhoud);
  assert.equal(w.db.data.notifications['user-1'],undefined); assert.equal(w.push.length,0);
  fn('user-1',{scope:'reizen',title:'Vertrek',body:'Poort 2'});
  assert.equal(w.db.data.notifications['user-1'][0].body,'Poort 2');
});

test('nieuwe boeking bewaart geen medische inhoud, uitsluitend de actuele bronverwijzing', async()=>{
  const w=wereld({zorgMee:()=>({medisch:'SYNTHETISCH-PROFIEL'}),zorgVoor:()=>({medisch:'SYNTHETISCH-PROFIEL'})});
  w.deel();const antwoord=w.boek();await w.ctx.careBetaal(w.sess,antwoord.ref);
  const opgeslagen=w.rows.careBoekingen[0];
  assert.equal(antwoord.intake,'SYNTHETISCHE CONTEXT');
  assert.equal(antwoord.zorg.medisch,'SYNTHETISCH-PROFIEL');
  assert.equal(opgeslagen.intake,undefined,'geen tweede versleutelde kopie in de boekingsadministratie');
  assert.equal(opgeslagen.zorg,undefined,'geen leesbaar medisch profiel in de boekingsadministratie');
  assert.equal(opgeslagen.zorgGedeeld,true);
  assert.equal(opgeslagen.intakeId,w.rows.careIntake[0].id);
  assert.equal(w.lees(),'SYNTHETISCHE CONTEXT');
});
test('legacy platte intake wordt niet langs een geldige toestemming gepubliceerd',async()=>{
  const w=await gedeeld();w.rows.careIntake[0].medisch='LEGACY-PLAT';
  assert.equal(w.lees(),null);
});
test('agenda leest de oorspronkelijke intake, niet een achtergebleven boekingskopie',async()=>{
  const w=await gedeeld();const b=w.rows.careBoekingen[0];
  b.intake=w.ctx.intakesleutel.sluit('OUDE KOPIE','boeking|'+b.id);
  assert.equal(w.lees(),'SYNTHETISCHE CONTEXT');
});

test('bronverwijzing zonder exacte revisie blijft gesloten',async()=>{
  const w=await gedeeld();const b=w.rows.careBoekingen[0];
  b.intakeVersie='1';assert.equal(w.lees(),null);
  delete b.intakeVersie;assert.equal(w.lees(),null);
});
test('tweede boeking verwijst naar dezelfde intake zonder extra medische opslag',async()=>{
  const w=await gedeeld();const b=w.ctx.careBoek(w.sess,'Test',{
    aanbiederId:'a',behandelingId:'b',datum:'2090-01-01',tijd:'11:00'});
  assert.equal(b.ok,true);assert.equal(w.rows.careIntake.length,1);
  assert.equal(w.rows.careBoekingen.length,2);
  for(const rij of w.rows.careBoekingen){
    assert.equal(rij.intakeId,w.deling.intake.id);
    assert.equal(rij.intake,undefined);assert.equal(rij.zorg,undefined);
  }
  w.ctx.careIntakeStop(w.sess.key,w.deling.intake.id);
  await w.ctx.careBetaal(w.sess,b.boeking.ref);
  assert.ok(w.zaak.careAgenda('S1','2090-01-01').afspraken.every(x=>x.intake===null));
});

test('betaalantwoord geeft ook uit legacyboekingen geen medische inhoud door',async()=>{
  const w=wereld();w.deel();const b=w.boek();const rij=w.rows.careBoekingen[0];
  rij.zorg={medisch:'LEGACY-PROFIEL'};rij.intake='LEGACY-CONTEXT';
  const r=await w.ctx.careBetaal(w.sess,b.ref);
  assert.equal(r.ok,true);assert.equal(r.boeking.paid,true);
  assert.equal(r.boeking.zorg,undefined);assert.equal(r.boeking.intake,undefined);
  assert.equal(r.boeking.intakeId,undefined);assert.equal(r.boeking.intakeVersie,undefined);
  assert.equal(rij.zorg.medisch,'LEGACY-PROFIEL','projectie vernietigt geen historische bron');
});

test('een geannuleerde afspraak wordt niet betaald, afgerond of weer geboekt', async()=>{
  const w=wereld(),bk=w.boek();
  assert.equal((await w.ctx.careAnnuleer(w.sess.key,bk.ref)).ok,true);
  assert.equal((await w.ctx.careBetaal(w.sess,bk.ref)).status,409);
  assert.equal(w.payments.length,0,'er is niets afgeschreven');
  assert.equal(w.zaak.careAfronden('S1',bk.ref,null,{lid:7}).status,409);
  assert.equal(w.rows.careBoekingen[0].status,'geannuleerd');
});
test('geannuleerd terwijl de betaling liep: het slot gaat niet terug naar deze afspraak', async()=>{
  let w;w=wereld({betaalZaak:async o=>{w.rows.careBoekingen[0].status='geannuleerd';return {ok:true,betaaldCenten:o.centen};}});
  const bk=w.boek();await w.ctx.careBetaal(w.sess,bk.ref);
  assert.equal(w.rows.careBoekingen[0].status,'geannuleerd');
  assert.equal(w.rows.careBoekingen[0].paid,true,'wat betaald is blijft zichtbaar');
});
test('een intake van na het boeken hoort bij die afspraak; een nieuwe versie schuift niet mee en dat staat erbij', async()=>{
  const w=wereld(),bk=w.boek();await w.ctx.careBetaal(w.sess,bk.ref);
  assert.ok(!w.lees());w.deel('EERST');assert.equal(w.lees(),'EERST');
  assert.doesNotMatch(w.notes.at(-1).note.body,/vorige versie/);
  w.deel('DAARNA');assert.ok(!w.lees());
  assert.match(w.notes.at(-1).note.body,/2090-01-01 hoort nog de vorige versie/);
});
