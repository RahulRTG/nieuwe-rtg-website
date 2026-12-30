'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const maak = require('../server/kern/rechterhand/reisconcept');
const OP = '2026-12-29T10:00:00.000Z', ID = 'RW-123456789A';
function fixture() {
  let state = { fluister: { a: { concepten: [{ id: ID, eigenaar: 'a', versie: 2, gewijzigd: OP,
    waarden: { bestemming: 'Rome', reizigers: 7, dagen: 4, budgetPP: 800, nachten: true } }] } }, lifestyle: {} }, serial = 0;
  const bewaar = maak({ rid: () => 'reis-' + ++serial, nu: () => OP, bewerkCollectie: (contract, fn, opties) => {
    assert.deepEqual(contract, { fluister: 'kaart', lifestyle: 'kaart' }); assert.equal(opties.duurzaam, true);
    const kopie = structuredClone(state), r = fn(kopie); state = kopie; return r;
  } });
  return { bewaar, state: () => state, ref: { id: ID, versie: 2 } };
}
test('bronbezit, exacte versie en verlopen concepten begrenzen de overdracht', async () => {
  const f = fixture();
  assert.equal((await f.bewaar('b', { concept: f.ref })).status, 404);
  assert.equal((await f.bewaar('a', { concept: { ...f.ref, versie: 1 } })).status, 409);
  f.state().fluister.a.concepten[0].gewijzigd = '2026-12-27T00:00:00Z';
  assert.equal((await f.bewaar('a', { concept: f.ref })).status, 404);
  assert.deepEqual(f.state().lifestyle, {});
});
test('herhaling gebruikt hetzelfde werkstuk, ook na vergeten; verwijderen maakt geen nieuwe reis', async () => {
  const f = fixture(), r = await f.bewaar('a', { concept: f.ref, naam: 'Vervalst', reizigers: 100 });
  assert.equal(r.reis.naam, 'Reis naar Rome');
  assert.equal(r.reis.voorbereiding.waarden.duureenheid, 'nachten');
  assert.equal(r.reis.voorbereiding.waarden.reizigers, 7);
  delete f.state().fluister.a;
  assert.equal((await f.bewaar('a', { concept: f.ref })).reis.id, r.reis.id);
  assert.equal((await f.bewaar('a', { concept: { ...f.ref, versie: 3 } })).status, 409);
  f.state().lifestyle.a.reizen = [];
  assert.equal((await f.bewaar('a', { concept: f.ref })).status, 410);
  assert.equal(f.state().lifestyle.a.reizen.length, 0);
});
test('Edge en Rahul krijgen alleen de toegestane bronprojectie, met huidige toegang', async () => {
  const f = fixture(), r = await f.bewaar('a', { concept: f.ref });
  r.reis.notitie = 'Prive notitie'; r.reis.documenten.push({ houder: 'Prive houder' });
  const levens = require('../server/kern/levensdossier').opCollectie(f.state().lifestyle).voor('rechterhand');
  const domeinen = require('../server/kern/stuur/menscontext-opzoek').maakContextDomeinen();
  domeinen.meld(require('../server/kern/rechterhand/reisboek-context')(levens));
  const ref = { soort: 'reisboek', id: r.reis.id };
  const lees = sessie => require('../server/kern/stuur/menscontext-ref').canoniekeVerwijzing(ref, domeinen.voor(sessie));
  const eigen = lees({ key: 'a', tier: 'lifestyle' });
  assert.equal(eigen.stand, 'CANONIEK');
  assert.equal(eigen.object.velden.reizigers, 7);
  assert.equal(eigen.object.velden.duureenheid, 'nachten');
  assert.doesNotMatch(JSON.stringify(eigen.object), /Prive/);
  assert.notEqual(lees({ key: 'b', tier: 'lifestyle' }).stand, 'CANONIEK');
  assert.notEqual(lees({ key: 'a', tier: 'rtg' }).stand, 'CANONIEK');
  f.state().lifestyle.a.reizen = [];
  assert.notEqual(lees({ key: 'a', tier: 'lifestyle' }).stand, 'CANONIEK');
});
test('reis en ontvangst overleven SIGKILL; een verloren write bevestigt niets', t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-widget-reis-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const env = { ...process.env, RTG_STORE: 'json', RTG_DATA_DIR: map, RTG_SAVE_MS: '3600000',
    DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', NODE_ENV: 'test' };
  const pre = "const assert=require('node:assert/strict'),d=require('./server/db');d.load();";
  const run = (s, verraad = '') => spawnSync(process.execPath, ['-e', pre + s], {
    cwd: path.join(__dirname, '..'), env: { ...env, RTG_VERRAAD: verraad }, encoding: 'utf8', timeout: 20000 });
  const bron = fixture().state().fluister;
  let r = run('d.bewerkCollectie({fluister:"kaart"},s=>Object.assign(s.fluister,' + JSON.stringify(bron) + '),{duurzaam:true});process.exit(0)');
  assert.equal(r.status, 0, r.stderr);
  const actie = "const bewaar=require('./server/kern/rechterhand/reisconcept')({bewerkCollectie:d.bewerkCollectie,rid:()=> 'reis-een',nu:()=>" + JSON.stringify(OP) + '});';
  r = run(actie + '(async()=>{const r=await bewaar("a",{concept:{id:"' + ID + '",versie:2}});assert.equal(r.status,503);assert.equal(d.db.data.lifestyle?.a,undefined);process.exit(0)})()', 'schrijf-verloren');
  assert.equal(r.status, 0, r.stderr);
  r = run(actie + '(async()=>{const r=await bewaar("a",{concept:{id:"' + ID + '",versie:2}});assert.equal(r.status,200);process.kill(process.pid,"SIGKILL")})()');
  assert.equal(r.signal, 'SIGKILL', r.stderr);
  r = run(actie + '(async()=>{const r=await bewaar("a",{concept:{id:"' + ID + '",versie:2}});assert.equal(r.herhaald,true);assert.equal(r.reis.id,"reis-een");assert.equal(d.db.data.lifestyle.a.reizen.length,1);process.exit(0)})()');
  assert.equal(r.status, 0, r.stderr);
  const schrijf = "const schrijf=require('./server/kern/rechterhand/reisboek-schrijf')({rid:()=> 'item-een',nu:()=>" + JSON.stringify(OP) + ",schoon:(v,n)=>String(v||'').slice(0,n),isDatum:()=>false},d.bewerkCollectie);";
  const nieuw = 'await schrijf("reisZet","b",{naam:"Eigen reis",aanmaakVerzoek:"rb-abcdef0123456789abcdef0123456789"})';
  r = run(schrijf + '(async()=>{const r=' + nieuw + ';assert.equal(r.status,200);process.kill(process.pid,"SIGKILL")})()');
  assert.equal(r.signal, 'SIGKILL', r.stderr);
  r = run('(async()=>{assert.equal(d.db.data.lifestyle.b.reizen.length,1);assert.equal(d.db.data.lifestyle.b.reizen[0].aanmaakVerzoek,"rb-abcdef0123456789abcdef0123456789");process.exit(0)})()');
  assert.equal(r.status, 0, r.stderr);
  const item = 'await schrijf("reisItem","a",{reisId:"reis-een",lijst:"programma",tekst:"Wandeling",aanmaakVerzoek:"rb-0123456789abcdef0123456789abcdef"})';
  r = run(schrijf + '(async()=>{const r=' + item + ';assert.equal(r.status,503);assert.equal(d.db.data.lifestyle.a.reizen[0].programma.length,0);process.exit(0)})()', 'schrijf-verloren');
  assert.equal(r.status, 0, r.stderr);
  r = run(schrijf + '(async()=>{const r=' + item + ';assert.equal(r.status,200);process.kill(process.pid,"SIGKILL")})()');
  assert.equal(r.signal, 'SIGKILL', r.stderr);
  r = run(schrijf + '(async()=>{assert.equal(d.db.data.lifestyle.a.reizen[0].programma[0].tekst,"Wandeling");assert.equal(d.db.data.lifestyle.a.reizen[0].programma[0].aanmaakVerzoek,"rb-0123456789abcdef0123456789abcdef");const r=await schrijf("reisWeg","a",{id:"reis-een"});assert.equal(r.status,200);process.kill(process.pid,"SIGKILL")})()');
  assert.equal(r.signal, 'SIGKILL', r.stderr);
  r = run(actie + '(async()=>{const r=await bewaar("a",{concept:{id:"' + ID + '",versie:2}});assert.equal(r.status,410);assert.equal(d.db.data.lifestyle.a.reizen.length,0);process.exit(0)})()');
  assert.equal(r.status, 0, r.stderr);
});


test('Reisboek-verzoekverwijzingen zijn begrensd en blijven bij het eigen bronrecord',()=>{
  const leden={};let serial=0;
  const boek=require('../server/kern/rechterhand/reisboek')({save:()=>{},rid:()=>String(++serial),nu:()=>OP,schoon:(v,n)=>String(v||'').slice(0,n),isDatum:()=>false,L:k=>leden[k]||(leden[k]={reizen:[]})});
  for(const aanmaakVerzoek of [null,12,'rb-kort','x'.repeat(1000),{}])assert.equal(boek.reisZet('a',{naam:'Fout',aanmaakVerzoek}).status,400);
  assert.deepEqual(leden,{});
  const v='rb-0123456789abcdef0123456789abcdef';
  const a=boek.reisZet('a',{naam:'Eigen',aanmaakVerzoek:v}).reis,b=boek.reisZet('b',{naam:'Ander',aanmaakVerzoek:v}).reis;
  assert.notEqual(a.id,b.id);assert.equal(boek.reizen('a').reizen.length,1);assert.equal(boek.reizen('a').reizen[0].id,a.id);
  assert.equal(boek.reisItem('a',{reisId:b.id,lijst:'programma',tekst:'Niet van mij',aanmaakVerzoek:v}).status,404);
  assert.equal(boek.reisItem('a',{reisId:a.id,lijst:'programma',tekst:'Fout',aanmaakVerzoek:'ongeldig'}).status,400);assert.equal(a.programma.length,0);
  assert.equal(boek.reisItem('a',{reisId:a.id,lijst:'programma',tekst:'Eigen item',aanmaakVerzoek:v}).item.aanmaakVerzoek,v);
  boek.reisZet('a',{id:a.id,naam:'Gewijzigd',aanmaakVerzoek:'rb-abcdef0123456789abcdef0123456789'});assert.equal(a.aanmaakVerzoek,v);
  const oud=boek.reisZet('a',{naam:'Zonder verwijzing'}).reis;assert.equal(Object.hasOwn(oud,'aanmaakVerzoek'),false);
});
