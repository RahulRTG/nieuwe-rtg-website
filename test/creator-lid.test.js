'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-creator-lid-'));
process.env.RTG_DATA_DIR = map;
process.env.NODE_ENV = 'test';
process.env.RTG_MAGNAAT_TEST = '1';
const accounts = require('../server/accounts');
accounts.init();
const maakLid = require('../server/kern/creator-lid');
const a=accounts.createUserSync({email:'maker-een@voorbeeld.test',password:'geheim123',tier:'rtg'});
const b=accounts.createUserSync({email:'maker-twee@voorbeeld.test',password:'geheim123',tier:'rtg'});
accounts.saveMemberState(a.id,{onverwant:{notitie:'Dit mag niet in een creator-export staan'}});
const body = extra => ({idem:crypto.randomUUID(),titel:'Eerste keramiekserie',uitgangssituatie:'Nog geen serie afgerond.',
  meeteenheid:'werken',uitgangswaarde:0,uitgangsbronref:'Eigen atelierlog',uitgangsdatum:'2026-01-01T00:00:00.000Z',
  richting:'minstens',streefwaarde:3,capaciteitUren:12,...extra});
const acteur = u => ({accountId:u.id});
test.after(()=>fs.rmSync(map,{recursive:true,force:true}));

test('een lid zonder zaak bewaart een private proeflus in bestaande versleutelde accountopslag',async()=>{
  const k=maakLid({accounts,crypto}), r=await k.zetDoel(a,body(),acteur(a));
  assert.equal(r.ok,true);
  const md=accounts.getMemberState(a.id);
  assert.equal(md.onverwant.notitie,'Dit mag niet in een creator-export staan');
  assert.equal(md.creatorWerkruimte.groei.doelen[0].eigenaar,a.codename);
  assert.equal(md.creatorWerkruimte.groei.doelen[0].door.soort,'lid');
  const o=k.overzicht(a);
  assert.equal(o.prive,true); assert.equal(o.publiceren,false); assert.equal(o.financien,false);
  assert.equal(k.overzicht(b).groei.doelen.length,0);
  assert.equal(md.suppliers,undefined); assert.equal(md.supplier,undefined);
  const e=k.exportGroei(a,acteur(a));
  assert.ok(!JSON.stringify(e).includes('Dit mag niet'));
  assert.equal((await k.zetDoel(a,body(),acteur(b))).status,403);
});

test('de echte accounttransactie bewaart idem en versies na een nieuwe processtart',async()=>{
  const k=maakLid({accounts,crypto}), invoer=body({titel:'Herstartproef'});
  const r=await k.zetDoel(a,invoer,acteur(a));
  const uitvoer=execFileSync(process.execPath,['-e',
    "const accounts=require('./server/accounts'); accounts.init(); const k=require('./server/kern/creator-lid')({accounts,crypto:require('node:crypto')}); const a=accounts.getUserById(JSON.parse(process.argv[1])); k.zetDoel(a,JSON.parse(process.argv[2]),{accountId:a.id}).then(r=>console.log(JSON.stringify(r)));",
    JSON.stringify(a.id),JSON.stringify(invoer)],{cwd:path.join(__dirname,'..'),env:process.env,encoding:'utf8'});
  const herhaald=JSON.parse(uitvoer.trim().split('\n').at(-1));
  assert.equal(herhaald.herhaald,true);
  assert.deepEqual(herhaald.ontvangst,r.ontvangst);
});

test('herhaald lezen en exporteren verandert geen member_state, ook niet bij een leeg dossier',()=>{
  const k=maakLid({accounts,crypto});
  for(const u of [a,b]) {
    const voor=accounts.getMemberState(u.id), verzegeld=accounts.getUserById(u.id).member_state;
    for(let i=0;i<3;i++){k.overzicht(u);k.exportGroei(u,acteur(u));}
    assert.deepEqual(accounts.getMemberState(u.id),voor);
    assert.equal(accounts.getUserById(u.id).member_state,verzegeld,'zelfs de versleutelde kolom is niet opnieuw geschreven');
  }
});

test('conditionele mislukte accountmutatie bevestigt niets en vervuilt geen ander dossier',async()=>{
  const broken={...accounts,wijzigMemberState(){throw new Error('proefopslag');}};
  const k=maakLid({accounts:broken,crypto}), voor=accounts.getMemberState(b.id);
  assert.equal((await k.zetDoel(b,body(),acteur(b))).status,503);
  assert.deepEqual(accounts.getMemberState(b.id),voor);
});

test('ledenroutes gebruiken bestaande auth en sessieaccount, niet een account uit de body',async()=>{
  const routes=new Map(), auth=()=>{};
  require('../server/routes/creator')({app:{post(p,m,h){assert.equal(m,auth);routes.set(p,h);}},auth,accounts,crypto});
  async function roep(p,req){
    const r={statusCode:200,status(s){this.statusCode=s;return this;},set(){return this;},json(b){this.body=b;return this;}};
    await routes.get('/api/creator/'+p)(req,r,e=>{throw e;}); return r;
  }
  assert.equal((await roep('overzicht',{session:{}})).statusCode,403);
  const r=await roep('doel',{session:{account:{id:b.id}},body:body({accountId:a.id,supplierCode:'MAKER'})});
  assert.equal(r.statusCode,200);
  assert.equal(r.body.groei.doelen[0].eigenaar,b.codename);
  const exp=await roep('export',{session:{account:{id:b.id}},body:{accountId:a.id}});
  assert.equal(exp.body.eigenaar,b.codename);
  assert.equal(routes.has('/api/creator/publiceren'),false);
  assert.equal(routes.has('/api/creator/betalen'),false);
});
