'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test('recepten: harde modelgrens en herkomst van het resultaat, niet van de provider', async t => {
  const oud = process.env.RTG_AI_UIT;
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  const routes = new Map(); let calls = 0;
  require('../server/routes/supplier/events/keuken/recepten')({
    app: { post: (url, ...handlers) => routes.set(url, handlers.at(-1)) },
    supplierAuth() {}, save() {}, logActivity() {}, eventsZaak: { ALT_IDEE: {} },
    anthropic: { messages: { create: async () => { calls++; throw Error('provider niet beschikbaar'); } } }
  });
  const menu = { id: 'soep', name: 'Soep', sectie: 'warm' };
  const req = { body: { itemId: 'soep', soort: 'recept' }, supplier: { name: 'Keuken', menu: [menu] } };
  const vraag = async url => { let out; await routes.get('/api/supplier/menu/' + url)(req, {json: x => { out = x; }}); return out; };
  process.env.RTG_AI_UIT = '1';
  assert.equal((await vraag('recipe')).ai, false);
  for (const soort of ['recept', 'bereiding', 'allergenen', 'pairing']) {
    req.body = { itemId: 'soep', soort, opnieuw: true };
    const out = await vraag('kennis');assert.equal(out.ai, false);assert.equal(out.bron, 'keukenregels');
    req.body.opnieuw = false;assert.equal((await vraag('kennis')).ai, false);
  }
  assert.equal(calls, 0, 'zelfs een geinjecteerde provider blijft buiten bereik');
  req.body = { itemId: 'soep', soort: 'recept' };
  menu.recept = 'Door de chef gewijzigde huisreceptuur';
  const gewijzigd = await vraag('kennis');assert.equal(gewijzigd.ai, null);assert.equal(gewijzigd.bron, 'opgeslagen-herkomst-onbekend');
  assert.equal(gewijzigd.tekst, menu.recept, 'eigen recept niet overschrijven');
  delete process.env.RTG_AI_UIT;
  assert.equal((await vraag('recipe')).ai, false, 'providerstoring blijft regels, geen AI-label');
  assert.equal(calls, 1);
});

test('dagelijkse MEP blijft een afvinkbare regelplanning zonder provider', async t => {
  const oud = process.env.RTG_AI_UIT;
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  process.env.RTG_AI_UIT = '1';
  const routes = new Map(); let calls = 0, saves = 0;
  require('../server/routes/supplier/events/mep')(require('./fixture-routeinterfaces')({
    app: { post: (url, ...handlers) => routes.set(url, handlers.at(-1)) }, supplierAuth() {}, crypto,
    weekdagFactor: () => [1, 'normaal'], ordersVanZaak: () => [],
    save: () => saves++, logActivity() {}, sseToSupplier() {},
    anthropic: { messages: { create: async () => { calls++; throw Error('verboden'); } } }
  }));
  const req = { body: {}, actor: { name: 'Kok' }, supplier: {
    code: 'ZAAK', dailyMeps: {}, tables: [{ id: 't1', seats: 24 }], menu: [{ id: 'soep', name: 'Soep', station: 'warm' }]
  } };
  let result; const res = { json: x => { result = x; } };
  await routes.get('/api/supplier/mep/daily')(req, res);
  assert.equal(result.ai, false);
  assert.equal(result.plan.herkomst.bron, 'mep-regelplanning');
  const plan = result.plan;
  assert.ok(plan.tasks.length > 0);
  req.body = { date: plan.date, taskId: plan.tasks[0].id };
  routes.get('/api/supplier/mep/daily/done')(req, res);
  assert.equal(plan.tasks[0].done, true);
  assert.equal(calls, 0);
  assert.equal(saves, 2);
});

test('boekhoudregels werken met verboden provider en houden managementgrens', async t => {
  const oud = process.env.RTG_AI_UIT;
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  process.env.RTG_AI_UIT = '1';
  const routes = new Map(); let calls = 0;
  require('../server/routes/supplier/financien')({
    app: { post: (url, ...handlers) => routes.set(url, handlers.at(-1)) }, supplierAuth() {},
    LANDEN: { nl: { naam: 'Nederland' } }, financeVoor: () => ({ land: 'nl' }),
    zaakAbonnement: { verkoopafspraak: { afspraakVan: () => null } },   // geen afspraak, dus geen commissieregel
    cannedBoekhouder: () => 'Eigen cijfers', boekhoudkennis: {
      genreProfiel: () => ({ label: 'Zaak' }),
      adviezen: () => ({ genre: 'Zaak', adviezen: [], omzet: 10, btw: 0, loon: 0, netto: 10 })
    }, anthropic: { messages: { create: async () => { calls++; throw Error('verboden'); } } }
  });
  const req = { body: { question: 'Mijn cijfers?' }, actor: { manager: true }, supplier: {} };
  let result, status = 200;
  const res = { status: x => { status = x; return res; }, json: x => { result = x; } };
  for (const url of ['/api/supplier/accountant', '/api/supplier/accountant/adviezen']) {
    await routes.get(url)(req, res);
    assert.equal(result.ai, false);
    assert.equal(result.bron, 'boekhoudregels');
    req.actor.manager = false;
    await routes.get(url)(req, res);
    assert.equal(status, 403);
    req.actor.manager = true;
  }
  assert.equal(calls, 0);
});

test('keukencoach wisselt modelcache voor regels bij strikt uitschakelen', async t => {
  const oud = process.env.RTG_AI_UIT;
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  delete process.env.RTG_AI_UIT;
  const routes = new Map(); let calls = 0;
  const order = { ref: '1', status: 'nieuw', at: new Date().toISOString(), items: [] };
  require('../server/routes/supplier/events/keuken/coach')(require('./fixture-routeinterfaces')({
    app: { post: (url, ...handlers) => routes.set(url, handlers.at(-1)) },
    supplierAuth() {},
    talen: { taalVan: () => 'nl' }, ordersVanZaak: () => [order], sectiesForOrder: () => ['warm'],
    eventsZaak: { coachRules: () => ['Regeltaak'],
      coachBeurt: require('../server/kern/events/coachgeheugen')({ crypto }) }, anthropic: { messages: { create: async () => {
      calls++; return { content: [{ text: '["Modeltaak"]' }] };
    } } }
  }));
  const vraag = async () => {
    let antwoord;
    await routes.get('/api/supplier/kitchen/coach')({ body: {}, supplier: { code: 'ZAAK' } }, { json: x => { antwoord = x; } });
    return antwoord;
  };
  assert.equal((await vraag()).ai, true);
  process.env.RTG_AI_UIT = '1';
  const regels = await vraag();
  assert.equal(regels.ai, false);
  assert.equal(regels.bron, 'keukencoach-regels');
  assert.deepEqual(regels.lines, ['Regeltaak']);
  assert.equal((await vraag()).cached, true);
  assert.equal(calls, 1);
});

test('strikt draaiboek kan zonder provider worden opgeslagen en afgevinkt', async t => {
  const oud = process.env.RTG_AI_UIT;
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  process.env.RTG_AI_UIT = '1';
  const routes = new Map(); let calls = 0, saves = 0;
  require('../server/routes/supplier/events/planning')({
    app: { post: (url, ...handlers) => routes.set(url, handlers.at(-1)) }, supplierAuth() {},
    managerOnly: () => true, eventsZaak: { fallbackRunsheet: () => [{ id: 'taak', text: 'Dek de tafel', done: false }], sortRunsheet() {} },
    save: () => saves++, logActivity() {}, sseToSupplier() {},
    anthropic: { messages: { create: async () => { calls++; throw Error('verboden'); } } }
  });
  const event = { id: 'avond', name: 'Avond' };
  const req = { body: { id: 'avond' }, actor: { name: 'Kok' }, supplier: { code: 'ZAAK', events: [event] } };
  let result; const res = { json: x => { result = x; } };
  await routes.get('/api/supplier/event/runsheet/ai')(req, res);
  assert.equal(result.ai, false);
  assert.equal(event.runsheet[0].herkomst.bron, 'draaiboek-regels');
  req.body.itemId = 'taak';
  routes.get('/api/supplier/event/runsheet/done')(req, res);
  assert.equal(event.runsheet[0].done, true);
  assert.equal(event.runsheet[0].doneBy, 'Kok');
  assert.equal(calls, 0);
  assert.equal(saves, 2);
});

test('keukencoach herberekent na gewijzigde aantallen op dezelfde bon', async () => {
  const routes = new Map();
  const supplier = { code: 'ZAAL', menu: [{ id: 'a', name: 'Ramen', station: 'keuken', sectie: 'warm' }] };
  const at = new Date(Date.now() - 3 * 60000).toISOString();
  const orders = ['1', '2'].map(ref => ({ ref, pickup: ref, status: 'nieuw', at,
    items: [{ id: 'a', name: 'Ramen', qty: 1 }], secties: {} }));
  const sectiesForOrder = () => ['warm'];
  const events = require('../server/kern/events').maakEvents({ crypto, sectiesForOrder });
  require('../server/routes/supplier/events/keuken/coach')(require('./fixture-routeinterfaces')({
    app: { post: (url, ...handlers) => routes.set(url, handlers.at(-1)) },
    supplierAuth() {}, eventsZaak: events,
    talen: { taalVan: () => 'nl' }, ordersVanZaak: () => orders, sectiesForOrder
  }));
  const vraag = async () => {
    let antwoord;
    await routes.get('/api/supplier/kitchen/coach')({ body: {}, supplier }, { json: x => { antwoord = x; } });
    return antwoord;
  };
  assert.ok((await vraag()).lines.some(x => /Maak 2× Ramen/.test(x)));
  orders[0].items[0].qty = 3;
  const nieuw = await vraag();
  assert.ok(nieuw.lines.some(x => /Maak 4× Ramen/.test(x)), JSON.stringify(nieuw));
  assert.equal((await vraag()).cached, true, 'ongewijzigde inhoud kan wel worden hergebruikt');
});

for (const deur of ['recipe', 'kennis']) test('keuken weigert intrekking zonder receptterugval, opslag of audit: ' + deur, async t => {
  const oud = process.env.RTG_AI_UIT; process.env.RTG_AI_UIT = '0';
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  const routes = new Map(); let saves = 0, audits = 0;
  require('../server/routes/supplier/events/keuken/recepten')({
    app: { post: (url, ...handlers) => routes.set(url, handlers.at(-1)) }, supplierAuth() {},
    save() { saves++; }, logActivity() { audits++; }, eventsZaak: { ALT_IDEE: {} },
    anthropic: { messages: { create: async () => { throw Object.assign(new Error('Ingetrokken'), { code: 'AI_BEVOEGDHEID_INGETROKKEN' }); } } }
  });
  const m = { id: 'soep', name: 'Soep', sectie: 'warm' };
  const req = { body: { itemId: m.id, soort: 'recept', opnieuw: true }, supplier: { code: 'ZAAK', name: 'Keuken', menu: [m] } };
  const res = { code: 200, status(n) { this.code = n; return this; }, json(b) { this.body = b; return this; } };
  await routes.get('/api/supplier/menu/' + deur)(req, res);
  assert.equal(res.code, 403); assert.equal(saves, 0); assert.equal(audits, 0);
  assert.equal(m.recept, undefined); assert.equal(m.kennis?.recept, undefined); assert.equal(m.kennisHerkomst, undefined);
});

for (const [moduleNaam, route] of [
  ['catering', '/event/allergy/alt'], ['catering', '/event/mep'],
  ['mep', '/mep/daily'], ['planning', '/event/runsheet/ai'],
  ['keuken/coach', '/kitchen/coach']
]) test('horeca stopt intrekking vóór opslag, cache en vervolgacties: ' + route, async t => {
  const oud = process.env.RTG_AI_UIT; process.env.RTG_AI_UIT = '0';
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  const routes = new Map(), effecten = []; let modelCalls = 0;
  const supplier = { code: 'ZAAK', name: 'Keuken', dailyMeps: {}, tables: [{ seats: 24 }],
    agent: { auto: true, partnerCode: 'PARTNER' },
    menu: [{ id: 'soep', name: 'Soep', station: 'warm', allergens: ['gluten'] }],
    events: [{ id: 'avond', name: 'Avond', date: '2027-01-02', time: '18:00', capacity: 24,
      catering: { mode: 'menu', itemIds: ['soep'] }, allergies: [{ id: 'allergie', allergen: 'gluten', count: 1 }] }] };
  const orders = [{ ref: '1', status: 'nieuw', at: new Date().toISOString(), items: [{ id: 'soep', name: 'Soep', qty: 1 }] }];
  const sectiesForOrder = () => ['warm'];
  const events = require('../server/kern/events').maakEvents({ crypto, sectiesForOrder });
  const echteBeurt = events.coachBeurt;
  events.coachBeurt = (...args) => { const beurt = echteBeurt(...args); return { ...beurt,
    bewaar(value) { effecten.push('cache'); return beurt.bewaar(value); } }; };
  const kern = require('./fixture-routeinterfaces')({
    app: { post: (url, ...handlers) => routes.set(url, handlers.at(-1)) },
    supplierAuth() {}, managerOnly: () => true, crypto, sectiesForOrder,
    talen: { taalVan: () => 'nl' }, weekdagFactor: () => [1, 'normaal'], ordersVanZaak: () => orders,
    eventsZaak: { ...events, ALT_IDEE: require('../server/kern/events').ALT_IDEE },
    save() { effecten.push('opslag'); }, logActivity() { effecten.push('audit'); },
    sseToSupplier() { effecten.push('sync'); }, agentVoorstel() { effecten.push('inkoop'); },
    anthropic: { messages: { create: async () => { modelCalls++; throw Object.assign(new Error('PRIVE-INTREKKING'),
      { code: 'AI_BEVOEGDHEID_INGETROKKEN' }); } } }
  });
  require('../server/routes/supplier/events/' + moduleNaam)(kern);
  const voor = structuredClone(supplier);
  const req = { body: { id: 'avond', allergyId: 'allergie' }, actor: { name: 'Kok', manager: true }, supplier };
  const res = { code: 200, status(n) { this.code = n; return this; }, json(b) { this.body = b; return this; } };
  await routes.get('/api/supplier' + route)(req, res);
  assert.equal(modelCalls, 1, 'de proef bereikte de modelwacht');
  assert.equal(res.code, 403); assert.deepEqual(effecten, []);
  assert.deepEqual(supplier, voor); assert.doesNotMatch(JSON.stringify(res.body), /PRIVE|Soep|Avond/);
});
