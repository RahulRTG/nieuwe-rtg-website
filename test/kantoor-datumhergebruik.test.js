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
  assert.equal(teller.mock.callCount(),calls+1,'een gewijzigde tijd wordt opnieuw ingedeeld');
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
