/* Regie mag bronuitval of ongeldige details nooit als bevestigd leeg tonen.
   Alleen expliciet herproberen leest een mislukte bron opnieuw. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function fixture(request) {
  let edge; const opened = [], models = [], statuses = [], window = {
    RTGCoordinationView(_, m) { models.push(m); },
    RTGCoordinationEdge(options) { edge = options; return { sync() {}, clear() {} }; }
  };
  const document = { createElement: () => ({ appendChild() {}, contains: () => true }) };
  const sandbox = vm.createContext({ window, document, AbortController });
  for (const f of ['module-sdk', 'modules/coordination']) vm.runInContext(fs.readFileSync(
    path.join(__dirname, '../public/shared/interface', f + '.js'), 'utf8'), sandbox);
  const instance = window.RTGModuleSDK.catalog()[0].create({ request, open: (...args) => opened.push(args),
    setStatus: (text, tone) => statuses.push({ text, tone }),
    events: { publish() {} }, actions: { run() { return Promise.resolve(); } } });
  instance.mount({ appendChild() {} });
  return { instance, models, statuses, opened, selected: () => edge.selected(), async refresh() {
    await instance.actions['coordination.refresh'].run(); return models.at(-1);
  } };
}
test('twee onbereikbare bronnen worden nooit als een leeg bevestigd overzicht getoond', async () => {
  const f = fixture(() => Promise.reject(new Error('offline'))), m = await f.refresh();
  assert.ok(m.error); assert.deepEqual(Array.from(m.missingSources), ['Service', 'Privékantoor']);
  assert.equal(f.statuses.at(-1).text, 'Niet beschikbaar'); f.instance.destroy();
});
test('een ontbrekende bron blijft zichtbaar naast een geslaagde lege bron, en herstel wist de waarschuwing', async () => {
  let fail = true;
  const f = fixture(url => url === '/api/service/mijn' ? Promise.resolve({ zaken: [] }) :
    fail ? Promise.reject(new Error('offline')) : Promise.resolve({ regiebeelden: [] }));
  let m = await f.refresh(); assert.equal(m.error, null);
  assert.deepEqual(Array.from(m.missingSources), ['Privékantoor']);
  assert.equal(f.statuses.at(-1).text, 'Onvolledig overzicht');
  fail = false; m = await f.refresh(); assert.equal(m.missingSources.length, 0);
  assert.equal(f.statuses.at(-1).text, 'Alles rustig'); f.instance.destroy();
});
test('ongeldige bronantwoorden en mislukte zaakdetails zijn onvolledig', async () => {
  for (const service of [{}, { zaken: [{ id: 'a', stand: 'nieuw' }] }]) {
    const f = fixture(url => Promise.resolve(url === '/api/service/mijn' ? service :
      url === '/api/service/zaak' ? { zaak: {} } : { regiebeelden: [] }));
    const m = await f.refresh(); assert.deepEqual(Array.from(m.missingSources), ['Service']);
    assert.notEqual(f.statuses.at(-1).text, 'Alles rustig'); f.instance.destroy();
  }
});
test('een weergavewissel blijft een ontbrekende bron tonen zonder een verzoeklus te starten', async () => {
  let calls = 0;
  const f = fixture(() => { calls++; return Promise.reject(new Error('denied')); });
  await f.refresh(); assert.equal(calls, 2);
  f.instance.render('workspace', { active: true }); f.instance.render('focus', { active: true });
  await new Promise(resolve => setImmediate(resolve)); assert.equal(calls, 2);
  assert.ok(f.models.at(-1).error);
  await f.refresh(); assert.equal(calls, 4); f.instance.destroy();
});

function view(id, domain='service') {
 const type=domain==='service'?'service-case':'concierge-case';
 return {schemaVersion:1,readOnly:true,ownsSourceData:false,id:domain+':'+type+':'+id,
 source:{domain,type,id,version:'v1'},kind:domain==='service'?'service':'concierge',phase:{id:'triage'},title:id};
}
test('een verkeerd zaakdetail en verwisselde domeinprojecties worden niet gepubliceerd',async()=>{
 for(const returned of [view('b'),view('a','bureau'),{...view('a'),kind:'concierge'}]) {
  const f=fixture(url=>Promise.resolve(url==='/api/service/mijn'?{zaken:[{id:'a'}]}:
   url==='/api/service/zaak'?{zaak:{regiebeeld:returned}}:{regiebeelden:[]}));
  const m=await f.refresh();assert.equal(m.items.length,0);assert.deepEqual(Array.from(m.missingSources),['Service']);f.instance.destroy();
 }
 const f=fixture(url=>Promise.resolve(url==='/api/service/mijn'?{zaken:[]}:{regiebeelden:[view('a')]}));
 const m=await f.refresh();assert.equal(m.items.length,0);assert.deepEqual(Array.from(m.missingSources),['Privékantoor']);f.instance.destroy();
});
test('een expliciete bronfout met lege lijsten wordt niet Alles rustig',async()=>{
 for(const failure of [{ok:false},{error:'niet beschikbaar'}]) {
  const f=fixture(url=>Promise.resolve(url==='/api/service/mijn'?{...failure,zaken:[]}:{...failure,regiebeelden:[]}));
  const m=await f.refresh();assert.ok(m.error);assert.equal(f.statuses.at(-1).text,'Niet beschikbaar');f.instance.destroy();
 }
});
test('verdwenen selectie kiest geen andere zaak; herstel en expliciet kiezen blijven mogelijk',async()=>{
 let views=[view('a','bureau'),view('b','bureau')];
 const f=fixture(url=>Promise.resolve(url==='/api/service/mijn'?{zaken:[]}:{regiebeelden:views}));
 await f.refresh();assert.equal(f.selected().source.id,'a');
 views=[view('b','bureau')];let m=await f.refresh();assert.equal(f.selected(),null);assert.equal(m.selectedId,'bureau:concierge-case:a');
 assert.equal(f.instance.actions['coordination.open-source'].run({id:'b',kind:'concierge'}),false);assert.equal(f.opened.length,0);
 views=[view('a','bureau'),view('b','bureau')];await f.refresh();assert.equal(f.selected().source.id,'a');
 views=[view('b','bureau')];await f.refresh();f.instance.handle({closest:()=>({dataset:{rtgCoordinationAction:'select',rtgCoordinationId:'bureau:concierge-case:b'}})});
 assert.equal(f.selected().source.id,'b');f.instance.actions['coordination.open-source'].run({id:'b',kind:'concierge'});assert.equal(f.opened.length,1);f.instance.destroy();
});
