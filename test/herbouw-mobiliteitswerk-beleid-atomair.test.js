'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const schoon=(v,n)=>String(v??'').trim().slice(0,n);
function fixture(data){
  const db={data},saves=[];
  const opslag=require('../server/kern/mobiliteit/opslag')({db});
  const p=require('../server/kern/mobiliteit/reisbeleid')({db,opslag,save:()=>saves.push(structuredClone(db.data)),schoon,nu:()=> '2026-12-12T12:00:00.000Z',findSupplier:code=>['A','B'].includes(code)?{code}:null});
  return {db,saves,p};
}
const bestaand=()=>({org:'A',gemaakt:'eerder',maxPrijs:10000,goedkeuringVanaf:500,budgetPerMaand:90000,van:'08:00',tot:'18:00',dagen:[1,2],steden:['Ibiza'],kostenplaatsen:['OPS'],ritsoorten:['direct'],gewijzigd:'eerder',door:'Baas'});
const ongeldig=[
  {maxPrijs:999,goedkeuringVanaf:-1},
  {maxPrijs:999,budgetPerMaand:100000001},
  {maxPrijs:999,dagen:[3,4],van:'20:00',tot:'10:00'},
  {maxPrijs:999,dagen:[3,4],van:'geen tijd'},
  {maxPrijs:999,tot:'25:00'}
];
test('400 op fresh, lege kaart en bestaande frozen A+B: nul writes en geen initializer',()=>{
  for(const initial of [{},{mobBeleid:{}},{mobBeleid:{B:{org:'B',maxPrijs:70}}},{mobBeleid:{A:bestaand(),B:{org:'B',maxPrijs:70}}}]){
    const f=fixture(initial),before=structuredClone(initial);freeze(initial);
    for(const body of ongeldig){assert.equal(f.p.beleidZet('A',body,'Andere actor').status,400,JSON.stringify(body));assert.deepEqual(f.db.data,before);assert.equal(f.saves.length,0);}
    assert.equal(f.p.beleidZet('ONBEKEND',{maxPrijs:1}).status,404);assert.deepEqual(f.db.data,before);assert.equal(f.saves.length,0);
  }
});
test('ongeldig gedeeltelijk venster wordt pas tegen de kandidaat getoetst; bestaande referenties blijven gelijk',()=>{
  for(const body of[{maxPrijs:999,van:'19:00'},{maxPrijs:999,tot:'07:00'}]){
    const f=fixture({mobBeleid:{A:bestaand(),B:{org:'B',maxPrijs:70}}}),kaart=f.db.data.mobBeleid,beleid=kaart.A,before=structuredClone(f.db.data);freeze(f.db.data);
    assert.equal(f.p.beleidZet('A',body).status,400);assert.strictEqual(f.db.data.mobBeleid,kaart);assert.strictEqual(kaart.A,beleid);assert.deepEqual(f.db.data,before);assert.equal(f.saves.length,0);
  }
});
test('geldig beleid publiceert één kandidaat en bewaart de bestaande bedragen-/vensterregels',()=>{
  const old=bestaand(),other={org:'B',maxPrijs:70},kaart=freeze({A:old,B:other}),f=fixture({mobBeleid:kaart});
  const r=f.p.beleidZet('A',{maxPrijs:999.6,goedkeuringVanaf:0,van:null,tot:'',dagen:[2,2,1],steden:[' Nieuw '],kostenplaatsVerplicht:false},'Nieuwe manager');
  assert.equal(r.ok,true);assert.equal(f.saves.length,1);assert.notStrictEqual(f.db.data.mobBeleid,kaart);assert.notStrictEqual(f.db.data.mobBeleid.A,old);assert.strictEqual(f.db.data.mobBeleid.B,other);
  assert.deepEqual(old,bestaand());assert.equal(r.beleid.maxPrijs,1000);assert.equal(r.beleid.goedkeuringVanaf,0);assert.equal(r.beleid.budgetPerMaand,90000);assert.equal(r.beleid.van,null);assert.equal(r.beleid.tot,null);assert.deepEqual(r.beleid.dagen,[1,2]);assert.equal(f.db.data.mobBeleid.A.gemaakt,'eerder');
  const fresh=fixture({});assert.equal(fresh.p.beleidZet('A',{maxPrijs:10}).ok,true);assert.equal(fresh.saves.length,1);assert.equal(fresh.db.data.mobBeleid.A.maxPrijs,10);
});


/* Deze aanvullingen gebruiken gewone, wijzigbare brondata. De oorspronkelijke
   frozen-proeven blijven hierboven exact behouden, maar kunnen in een module
   zonder strict mode een stil mislukte eigenschapswijziging niet aantonen. */
test('Reisbeleid: geweigerde wijziging bewaart mutable A+B, venster en metadata', () => {
  const verzoeken = [...ongeldig, { maxPrijs: 999, van: '19:00' }, { maxPrijs: 999, tot: '07:00' }];
  for (const body of verzoeken) {
    const kaart = { A: bestaand(), B: { org: 'B', maxPrijs: 70, door: 'B-manager' } };
    const initial = { mobBeleid: kaart }, f = fixture(initial), voor = structuredClone(initial);
    const a = kaart.A, b = kaart.B, dagen = a.dagen;
    assert.equal(Object.isFrozen(a), false, 'de productcode moet echt in deze bron kunnen schrijven');
    const r = f.p.beleidZet('A', body, 'Andere actor');
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.deepEqual(f.db.data, voor, 'ook eerdere velden, dagen, door en gewijzigd blijven gelijk');
    assert.strictEqual(f.db.data, initial);
    assert.strictEqual(f.db.data.mobBeleid, kaart);
    assert.strictEqual(kaart.A, a);
    assert.strictEqual(kaart.B, b);
    assert.strictEqual(a.dagen, dagen);
    assert.equal(f.saves.length, 0);
  }
});

test('Reisbeleid: geweigerde eerste aanvraag initialiseert geen mutable beleidskaart of organisatie', () => {
  const bronnen = [() => ({}), () => ({ mobBeleid: {} }),
    () => ({ mobBeleid: { B: { org: 'B', maxPrijs: 70 } } })];
  for (const maak of bronnen) {
    for (const org of ['A', 'ONBEKEND']) {
      const initial = maak(), hadKaart = Object.hasOwn(initial, 'mobBeleid');
      const kaart = initial.mobBeleid, voor = structuredClone(initial), f = fixture(initial);
      const r = f.p.beleidZet(org, { maxPrijs: 999, goedkeuringVanaf: -1 }, 'Andere actor');
      assert.equal(r.status, org === 'A' ? 400 : 404);
      assert.deepEqual(f.db.data, voor);
      assert.equal(Object.hasOwn(f.db.data, 'mobBeleid'), hadKaart, 'een weigering maakt geen kaart aan');
      assert.strictEqual(f.db.data.mobBeleid, kaart, 'een aanwezige kaart wordt niet vervangen');
      assert.equal(f.saves.length, 0);
    }
  }
});

/* Alleen geweigerde verzoeken: geen uitspraak over een geldige wijziging of
   migratie van een corrupt register. Ook een foutvorm blijft bij haar eigenaar. */
for (const [naam, maakWaarde] of [
  ['undefined', () => undefined], ['null', () => null], ['lege lijst', () => []],
  ['gevulde lijst', () => [{ org: 'B', maxPrijs: 70 }]], ['getal', () => 7],
  ['tekst', () => 'onvolledig'], ['boolean', () => false]
]) {
  test('Reisbeleid: weigering normaliseert aanwezige bronvorm ' + naam + ' niet', () => {
    for (const org of ['A', 'ONBEKEND']) {
      const waarde = maakWaarde(), initial = { mobBeleid: waarde };
      const f = fixture(initial), voor = structuredClone(initial);
      const r = f.p.beleidZet(org, { maxPrijs: 999, goedkeuringVanaf: -1 }, 'Andere actor');
      assert.equal(r.status, org === 'A' ? 400 : 404);
      assert.deepEqual(f.db.data, voor, 'afwijzen herstelt of initialiseert geen opgeslagen bronvorm');
      assert.strictEqual(f.db.data, initial);
      assert.equal(Object.hasOwn(f.db.data, 'mobBeleid'), true);
      assert.strictEqual(f.db.data.mobBeleid, waarde, 'geen vervangende lege kaart');
      assert.equal(f.saves.length, 0);
    }
  });
}

test('Reisbeleid: opslagvoorlezing onderscheidt afwezig en foutvorm zonder initialisatie', () => {
  for (const initial of [{}, { mobBeleid: undefined }, { mobBeleid: null },
    { mobBeleid: [] }, { mobBeleid: {} }, { mobBeleid: { A: bestaand() } }]) {
    const db = { data: initial }, voor = structuredClone(initial);
    const opslag = require('../server/kern/mobiliteit/opslag')({ db });
    const r = opslag.kijk('mobBeleid');
    const aanwezig = Object.hasOwn(initial, 'mobBeleid');
    assert.equal(r.aanwezig, aanwezig);
    assert.equal(r.geldig, !aanwezig || !!(initial.mobBeleid && !Array.isArray(initial.mobBeleid)));
    assert.strictEqual(r.waarde, initial.mobBeleid);
    assert.deepEqual(db.data, voor);
    assert.throws(() => opslag.kijk('onbekendeCollectie'), /niet in het register/);
    assert.deepEqual(db.data, voor, 'ook een onbekende collectienaam maakt niets aan');
  }
});

test('Reisbeleid: geldige invoer op een verkeerde kaart vraagt herstel zonder bronverlies', () => {
  for (const waarde of [undefined, null, [], [{ org: 'B', maxPrijs: 70 }], 7, 'onvolledig', false]) {
    const initial = { mobBeleid: waarde }, f = fixture(initial), voor = structuredClone(initial);
    const r = f.p.beleidZet('A', { maxPrijs: 999, dagen: [1, 2], van: '08:00', tot: '18:00' }, 'Manager');
    assert.equal(r.status, 409);
    assert.match(r.error, /herstel/);
    assert.deepEqual(f.db.data, voor);
    assert.strictEqual(f.db.data.mobBeleid, waarde);
    assert.equal(f.saves.length, 0);
    assert.equal(f.p.beleidZet('ONBEKEND', { maxPrijs: 999 }).status, 404);
    assert.deepEqual(f.db.data, voor);
    assert.equal(f.saves.length, 0);
  }
});

test('Reisbeleid: verkeerde eigen organisatierij blijft herstelwerk, ook als invoer haar zou vervangen', () => {
  const rijen = [undefined, null, [], 7, 'onvolledig', false, {}, { org: 'B' },
    { org: 'A', dagen: 'maandag' }, { org: 'A', steden: 'Ibiza' },
    { org: 'A', kostenplaatsen: {} }, { org: 'A', ritsoorten: 'direct' }];
  for (const rij of rijen) {
    const b = { org: 'B', maxPrijs: 70 }, kaart = { A: rij, B: b };
    const initial = { mobBeleid: kaart }, f = fixture(initial), voor = structuredClone(initial);
    const ongeldigVerzoek = f.p.beleidZet('A', { maxPrijs: 999, goedkeuringVanaf: -1 });
    assert.equal(ongeldigVerzoek.status, 400, 'een invoerfout wordt niet tot herstelopdracht gemaakt');
    const geldigVerzoek = f.p.beleidZet('A', { maxPrijs: 999, dagen: [], steden: [], kostenplaatsen: [], ritsoorten: [] });
    assert.equal(geldigVerzoek.status, 409);
    assert.match(geldigVerzoek.error, /herstel/);
    assert.equal(f.p.beleidZet('ONBEKEND', { maxPrijs: 999 }).status, 404);
    assert.deepEqual(f.db.data, voor);
    assert.strictEqual(f.db.data.mobBeleid, kaart);
    assert.equal(Object.hasOwn(kaart, 'A'), true);
    assert.strictEqual(kaart.A, rij);
    assert.strictEqual(kaart.B, b);
    assert.equal(f.saves.length, 0);
  }
});

test('Reisbeleid: nieuwe geldige organisatie naast B publiceert eenmaal en behoudt B exact', () => {
  const b = { org: 'B', maxPrijs: 70, bronnotitie: 'bestaande afspraak' };
  const kaart = { B: b }, initial = { mobBeleid: kaart }, f = fixture(initial);
  const voor = structuredClone(initial);
  const r = f.p.beleidZet(' a ', { maxPrijs: 999.6, dagen: [2, 1, 2],
    kostenplaatsVerplicht: true, kostenplaatsen: [' OPS '], ritsoorten: ['direct'] }, 'Nieuwe manager');
  assert.equal(r.ok, true);
  assert.equal(f.saves.length, 1);
  assert.deepEqual(kaart, voor.mobBeleid, 'de oude kaart en andere organisatie blijven intact');
  assert.notStrictEqual(f.db.data.mobBeleid, kaart);
  assert.strictEqual(f.db.data.mobBeleid.B, b);
  assert.equal(r.beleid.org, 'A');
  assert.equal(r.beleid.maxPrijs, 1000);
  assert.deepEqual(r.beleid.dagen, [1, 2]);
  assert.deepEqual(r.beleid.kostenplaatsen, ['OPS']);
  assert.deepEqual(r.beleid.ritsoorten, ['direct']);
  assert.equal(r.beleid.kostenplaatsVerplicht, true);
  assert.equal(r.beleid.door, 'Nieuwe manager');
  assert.deepEqual(f.saves[0], f.db.data, 'save ziet de volledige gecontroleerde kandidaat');
});
