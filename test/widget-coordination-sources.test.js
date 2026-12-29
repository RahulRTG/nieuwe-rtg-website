/* Regie mag bronuitval of ongeldige details nooit als bevestigd leeg tonen.
   Alleen expliciet herproberen leest een mislukte bron opnieuw. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function fixture(request) {
  const models = [], statuses = [], window = {
    RTGCoordinationView(_, m) { models.push(m); },
    RTGCoordinationEdge() { return { sync() {}, clear() {} }; }
  };
  const document = { createElement: () => ({ appendChild() {}, contains: () => true }) };
  const sandbox = vm.createContext({ window, document, AbortController });
  for (const f of ['module-sdk', 'modules/coordination']) vm.runInContext(fs.readFileSync(
    path.join(__dirname, '../public/shared/interface', f + '.js'), 'utf8'), sandbox);
  const instance = window.RTGModuleSDK.catalog()[0].create({ request,
    setStatus: (text, tone) => statuses.push({ text, tone }),
    events: { publish() {} }, actions: { run() { return Promise.resolve(); } } });
  instance.mount({ appendChild() {} });
  return { instance, models, statuses, async refresh() {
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
