'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const tijdzone = require('../server/kern/tijdzone');
const maak = () => require('../server/kern/kantoor/metrics-week')({ invoices:()=>[], fondsAfdrachten:()=>[], muntOntvangsten:()=>[] });
test('herhaald kantooroverzicht hergebruikt alleen de ongewijzigde opgeslagen transactietijd', t => {
  const origineel = tijdzone.datumVan;
  const teller = t.mock.method(tijdzone, 'datumVan', at => origineel(at));
  const orders = Array.from({length:600},(_,i)=>({supplierCode:'Z'+i%5,total:1,
    paidAt:new Date(Date.parse('2026-03-29T01:00:00Z')+i*1000).toISOString()}));
  const m=maak(), nu=Date.parse('2026-03-29T12:00:00Z');
  const a=m.weekEnStats(orders,[],[],nu);
  assert.equal(a.stats.omzetVandaag,600);
  const calls=teller.mock.callCount();
  assert.deepEqual(m.weekEnStats(orders,[],[],nu),a);
  assert.equal(teller.mock.callCount(),calls,'ongewijzigde opgeslagen tijden hoeven niet opnieuw door de kalenderomzetting');
  assert.deepEqual(m.weekEnStats(orders.map(o=>({...o})),[],[],nu),a);
  assert.equal(teller.mock.callCount(),calls,'een nieuwe bronrij met dezelfde opgeslagen tijd heeft dezelfde kalenderdag');
  orders[0].paidAt='2026-03-28T12:00:00Z'; orders[1].total=6;
  const b=m.weekEnStats(orders,[],[],nu);
  assert.equal(b.stats.omzetVandaag,604); assert.equal(b.stats.omzetWeek,null,'de verplaatste transactie maakt een te kleine daggroep; de privacygrens blijft dicht');
  assert.equal(teller.mock.callCount(),calls,'ook een gewijzigde tijd gebruikt de bestaande daggrenzen');
  orders[0].paidAt='rommel';
  assert.equal(m.weekEnStats(orders,[],[],nu).stats.omzetWeek,604);
  assert.equal(m.weekEnStats(orders,[],[],nu+86400000).stats.omzetVandaag,0);
});
test('vervangende rijen en bewerkbare Date-invoer behouden hun actuele kalenderdag',()=>{
  const m=maak(), nu=Date.parse('2026-10-25T12:00:00Z');
  const at=new Date('2026-10-25T01:00:00Z');
  const orders=Array.from({length:5},(_,i)=>({at,supplierCode:'Z'+i,total:1}));
  assert.equal(m.weekEnStats(orders,[],[],nu).stats.omzetVandaag,5);
  at.setUTCDate(24);
  assert.equal(m.weekEnStats(orders,[],[],nu).stats.omzetVandaag,0);
  const vervang=orders.map(o=>({...o,at:'2026-10-25T12:00:00Z'}));
  assert.equal(m.weekEnStats(vervang,[],[],nu).stats.omzetVandaag,5);
});


test('duizenden transactietijden vereisen hooguit acht kalendergrenzen per overzicht', t => {
  const origineel = tijdzone.datumVan;
  const teller = t.mock.method(tijdzone, 'datumVan', at => origineel(at));
  const orders = Array.from({length:6000},(_,i)=>({supplierCode:'Z'+i%5,total:1,
    paidAt:new Date(Date.parse('2026-03-29T01:00:00Z')+i*1000).toISOString()}));
  const m=maak(), nu=Date.parse('2026-03-29T12:00:00Z');
  assert.equal(m.weekEnStats(orders,[],[],nu).stats.omzetVandaag,6000);
  assert.ok(teller.mock.callCount()<=8,'kalenderomzetting blijft begrensd bij meer dan 4096 transactietijden');
  const voor=teller.mock.callCount();
  const nieuw=orders.map(o=>({...o}));nieuw[0].total=6;
  assert.equal(m.weekEnStats(nieuw,[],[],nu).stats.omzetVandaag,6005);
  assert.ok(teller.mock.callCount()-voor<=8,'een nieuwe bronlezing herhaalt geen kalenderomzetting per transactie');
});

for (const [dag,eerste,volgende] of [
  ['2026-03-29','2026-03-28T23:00:00.000Z','2026-03-29T22:00:00.000Z'],
  ['2026-10-25','2026-10-24T22:00:00.000Z','2026-10-25T23:00:00.000Z']
]) test('kantoor groepeert de echte huisdag '+dag+' rond beide middernachten',()=>{
  const start=Date.parse(eerste), eind=Date.parse(volgende), nu=Date.parse(dag+'T12:00:00Z');
  const tijden=[start-1,start,start+1,eind-1,eind,eind+1];
  const orders=tijden.flatMap((at,j)=>Array.from({length:5},(_,i)=>({supplierCode:'Z'+i,total:j+1,at:new Date(at).toISOString()})));
  const m=maak(), r=m.weekEnStats(orders,[],[],nu);
  assert.equal(r.stats.omzetVandaag,45,'alleen de drie momenten binnen de huisdag tellen mee');
  assert.equal(r.stats.omzetWeek,50,'de vorige dag telt mee, de volgende dag nog niet');
  assert.equal(r.week.at(-2).omzet,5);
  const morgen=m.weekEnStats(orders,[],[],eind+3600000);
  assert.equal(morgen.stats.omzetVandaag,55,'na de dagwissel telt het nieuwe venster');
  assert.equal(morgen.week.at(-2).omzet,45);
});
