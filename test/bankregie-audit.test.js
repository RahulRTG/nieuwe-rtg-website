'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
function setup(t) {
  const p=require('./lib/audit-rijen-fixture')(t,{bankregie:{ledenAan:false},kantoorAudit:[]});
  const bank=require('../server/kern/bankregie').maakBankregie(p);
  const {audit}=require('../server/kern/afdelingen/bewaking')({save:p.save,d:()=>p.db.data,
    crypto:require('node:crypto'),nu:Date.now,functies:{}});
  return {...p,bank,audit};
}
test('bankbesluit wacht op auditbelofte en bewaart besluit plus echte audit',async t=>{
  const p=setup(t);let vrij,klaar=false;
  const wacht=new Promise(r=>{vrij=r;});
  const belofte=p.bank.bankLedenZet({aan:true,audit:async()=>{await wacht;return p.audit('synthetische tester','bank live');}});
  belofte.then(()=>{klaar=true;},()=>{klaar=true;});await new Promise(setImmediate);
  const teVroegKlaar=klaar,voorAudit=p.lees('bankregie').ledenAan;
  vrij();const r=await belofte;
  assert.equal(teVroegKlaar,false,'geen bevestiging vóór audit');assert.equal(voorAudit,false,'geen eigen commit vóór audit');
  assert.equal(r.ok,true);assert.equal(p.lees('bankregie').ledenAan,true);
  assert.equal(p.lees('kantoorAudit').filter(x=>x.wat==='bank live').length,1);
});
for(const async of [false,true]) test('auditfout '+(async?'async':'sync')+' wordt geen succes; noodfallback blijft actief',async t=>{
  const p=setup(t),fout=new Error('synthetische auditfout');
  await assert.rejects(p.bank.bankNoodMeld({reden:'synthetische storing',audit:()=>{
    if(!async)throw fout;const geweigerd=Promise.reject(fout);geweigerd.catch(()=>{});return geweigerd;
  }}),e=>e===fout);
  assert.equal(p.bank.bankClearing().nood,true);assert.equal(p.bank.bankClearing().eigen,false);
  assert.equal(p.bank.bankClearing().kaart,true);
  // Geen rollbackclaim: bijeen kan de reeds gemuteerde noodstand opslaan.
});
test('expliciet auditfoutantwoord wordt geen succesvol bankantwoord',async t=>{
  const p=setup(t),fout={status:503,error:'synthetisch auditbewijs ontbreekt'};
  const r=await p.bank.bankLedenZet({aan:true,audit:async()=>fout});
  assert.equal(r.status,503);assert.equal(r.error,fout.error);assert.notEqual(r.ok,true);
});

for(const [naam,invoer] of [
  ['rente voor ongeldige roodlimiet',{spaarrenteBp:175,roodLimietEuro:-1}],
  ['eerste tarief voor ongeldig tweede tarief',{tarieven:{sepaUitCenten:25,spoedCenten:-1}}],
  ['walletplafond voor ongeldig puntenplafond',{walletPlafondEuro:6000,puntenPlafondEuro:6000}]
]) test('ongeldige bankinstellingen wijzigen geen eerdere velden: '+naam,async t=>{
  const p=setup(t),voor=JSON.stringify(p.db.data.bankregie);
  const r=await p.bank.bankInstellingenZet(invoer);
  assert.equal(r.status,400);
  assert.equal(JSON.stringify(p.db.data.bankregie),voor,'geweigerde invoer mag ook geen gedeeltelijke bankinstelling of defaults bewaren');
  p.save();
  assert.equal(JSON.stringify(p.lees('bankregie')),voor,'een latere save neemt geen afgewezen deelwijziging mee');
});

test('bankinstellingen wachten op audit en worden samen duurzaam bevestigd',async t=>{
  const p=setup(t);let vrij,klaar=false;
  const {DatabaseSync}=require('node:sqlite'),exec=DatabaseSync.prototype.exec,modes=[];
  t.mock.method(DatabaseSync.prototype,'exec',function(sql){
    if(sql==='COMMIT')modes.push(this.prepare('PRAGMA synchronous').get().synchronous);
    return exec.call(this,sql);
  });
  const wacht=new Promise(r=>{vrij=r;});
  const belofte=Promise.resolve(p.bank.bankInstellingenZet({spaarrenteBp:175,
    audit:async()=>{await wacht;return p.audit('synthetische tester','bankinstelling bevestigd');}}));
  belofte.then(()=>{klaar=true;},()=>{klaar=true;});await new Promise(setImmediate);
  const teVroeg=klaar,voorAudit=p.lees('bankregie').spaarrenteBp;
  vrij();const r=await belofte;
  assert.equal(teVroeg,false,'bankinstellingen bevestigen niet voordat hun audit is bewaard');
  assert.equal(voorAudit,undefined,'geen afzonderlijke instellingcommit vóór audit');
  assert.equal(r.ok,true);assert.equal(p.lees('bankregie').spaarrenteBp,175);
  assert.equal(p.lees('kantoorAudit').filter(x=>x.wat==='bankinstelling bevestigd').length,1);
  assert.deepEqual(modes,[2],'instelling en audit delen één bevestigde FULL-commit');
});

test('een volledig geldige bankopdracht bewaart alle velden en behoudt overige tarieven',async t=>{
  const p=setup(t);p.db.data.bankregie.tarieven={sepaUitCenten:10,spoedCenten:20,passenCenten:30};p.save();
  const r=await p.bank.bankInstellingenZet({spaarrenteBp:175,roodLimietEuro:21,
    tarieven:{sepaUitCenten:55},walletPlafondEuro:6000,puntenPlafondEuro:1000});
  assert.equal(r.ok,true);
  const b=p.lees('bankregie');
  assert.deepEqual([b.spaarrenteBp,b.roodLimietCenten,b.walletPlafondCenten,b.puntenTegoedMaxCenten],
    [175,2100,600000,100000]);
  assert.deepEqual(b.tarieven,{sepaUitCenten:55,spoedCenten:20,passenCenten:30});
});
