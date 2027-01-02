/* Herhaalde rijlezingen behouden dezelfde bewaakte identiteit met één
   cachevraag. Dit telt werk, niet machineafhankelijke milliseconden. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createRequire}=require('node:module');
test('een reeds bewaakte rij vraagt zijn cache eenmaal en blijft mutaties aanwijzen',()=>{
 const kaarten=[];
 class GeteldeKaart extends WeakMap {
  constructor(){super();this.vragen=0;kaarten.push(this);}
  get(k){this.vragen++;return super.get(k);}
  has(k){this.vragen++;return super.has(k);}
 }
 const file=path.join(__dirname,'../server/db/mutatietracker.js'),module={exports:{}};
 vm.runInNewContext(fs.readFileSync(file,'utf8'),{module,require:createRequire(file),Object,WeakMap:GeteldeKaart},{filename:file});
 const tracker=module.exports,data=tracker.bewaak({regels:[{id:1,waarde:'A'}]});
 const regels=data.regels,rij=regels[0];
 const rijkaart=kaarten.find(k=>WeakMap.prototype.get.call(k,tracker.ruw(rij))===rij);
 assert.ok(rijkaart,'de gemeten kaart bevat de echte rijproxy');
 rijkaart.vragen=0;
 for(let i=0;i<100;i++)assert.equal(regels[0],rij);
 assert.equal(rijkaart.vragen,100,'herhaalde rijlezing doet slechts een cachevraag');
 rij.waarde='B';assert.equal(data.regels[0].waarde,'B');
 assert.equal(tracker.snapshot().length,1);assert.equal(tracker.snapshot()[0].collectie,'regels');
 data.regels[0]={id:1,waarde:'C'};assert.notEqual(data.regels[0],rij);
 assert.equal(data.regels[0].waarde,'C');assert.equal(rij.waarde,'B');
});
