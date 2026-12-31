'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const read = file => fs.readFileSync('public/shared/interface/' + file, 'utf8');
const registry = { window: {} };
vm.runInNewContext(read('world-widget-data.js'), registry);
const catalog = JSON.parse(read('world-widget-catalog.json')).apps;
const apps = catalog.filter(app => registry.window.RTGWidgetData.supports(app.id));
function fixture(app, identity) {
  const requests = [], events = {}, windowEvents = {}, moments = []; let visible = true, focused = false, interval, surface;
  const children = [];
  const node = () => ({ setAttribute() {}, remove() { const i = children.indexOf(this); if (i >= 0) children.splice(i, 1); } });
  const root = { isConnected: true, dataset: {}, classList: { add() {} }, contains: () => focused, querySelector: () => null,
    getClientRects: () => visible ? [{}] : [], appendChild: n => children.push(n), addEventListener() {}, removeEventListener() {} };
  let content = '';
  Object.defineProperty(root, 'textContent', { get: () => content, set: value => { content = value; children.length = 0; } });
  const d = { documentElement: { lang: 'nl' }, hidden: false,
    addEventListener: (key, fn) => { events[key] = fn; }, removeEventListener: key => { delete events[key]; } };
  const w = { RTGEdgeMoment: { meld: m => moments.push(m) }, RTGDesktopUI: { el: node, key: n => n }, RTGWidgetCopy: key => key, RTGWidgetData: registry.window.RTGWidgetData,
    RTGWidgetSurfaces: (_, __, options) => { surface = options; return { copy: node, open: node, button: (_, click) => ({ ...node(), click }),
      render: j => { root.textContent = j.content; } }; },
    setInterval: fn => { interval = fn; return 1; }, clearInterval: () => { interval = null; },
    addEventListener: (key, fn) => { windowEvents[key] = fn; }, removeEventListener: key => { delete windowEvents[key]; } };
  if(identity)w.RTGDs={sessie:identity};
  vm.runInNewContext(read('world-widget-live.js'), { window: w, document: d, Intl, Date });
  const owner = w.RTGWidgetLive(app, root, { state: {}, compact: true, run: () => new Promise((resolve, reject) => requests.push({ resolve, reject })) });
  return { root, d, events, windowEvents, requests, children, owner, moments, action: (name, args) => surface.run(name, args), poll: () => interval && interval(), offset: delta => surface.offset(delta),
    visibility: v => { visible = v; }, focus: v => { focused = v; } };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
test('alle geregistreerde live-widgetbronnen volgen hetzelfde herstelcontract', async t => {
  assert.equal(apps.length, 188, 'bij een nieuwe bron breidt de getoetste uitrol expliciet uit');
  for (const app of apps) await t.test(app.id, async () => {
    const f = fixture(app);
    f.requests[0].resolve({ content: 'Eigen gegevens', widgetReadAt: Date.now() }); await tick();
    f.poll(); f.focus(true); f.requests[1].reject(new Error('offline')); await tick();
    assert.equal(f.root.dataset.state, 'stale'); assert.equal(f.root.textContent, 'Eigen gegevens');
    const retained = f.children.slice();
    f.poll(); assert.equal(f.requests.length, 2, 'geen verversing tijdens actieve bediening');
    f.focus(false); f.visibility(false); f.poll(); assert.equal(f.requests.length, 2, 'verborgen widgets doen geen periodieke verzoeken');
    f.visibility(true); f.windowEvents.online(); assert.equal(f.requests.length, 3);
    f.requests[2].reject(new Error('nog offline')); await tick();
    assert.deepEqual(f.children, retained, 'geen stapeling van waarschuwingen of herstelknoppen');
    f.children.at(-1).click(); f.requests[3].resolve({ content: 'Nieuwe gegevens', widgetReadAt: Date.now() }); await tick();
    assert.equal(f.root.dataset.state, 'ready'); assert.equal(f.root.textContent, 'Nieuwe gegevens');
    assert.equal(f.children.length, 1, 'alleen actuele tijdstempel; geen oude foutmelding');
    f.poll(); f.focus(true); f.requests[4].reject(Object.assign(new Error('revoked'), { status: 403 })); await tick();
    assert.equal(f.root.dataset.state, 'locked'); assert.equal(f.root.textContent, '', 'rechtenintrekking wist oude inhoud ook bij focus');
    f.owner.destroy(); assert.equal(f.events.visibilitychange, undefined); assert.equal(f.windowEvents.online, undefined);
  });
});
test('achtergrondtab wacht, hervatten leest opnieuw, late antwoorden na destroy blijven buiten de surface', async () => {
  const f = fixture(apps[0]);
  f.requests[0].resolve({ content: 'Eerste inhoud', widgetReadAt: Date.now() }); await tick();
  f.d.hidden = true; f.poll(); assert.equal(f.requests.length, 1);
  f.d.hidden = false; f.events.visibilitychange(); assert.equal(f.requests.length, 2);
  f.owner.destroy(); f.requests[1].resolve({ content: 'Te laat', widgetReadAt: Date.now() }); await tick();
  assert.equal(f.root.textContent, 'Eerste inhoud');
});

test('een andere agendaweek erft geen gegevens of versheidsclaim uit de vorige week', async () => {
  const f = fixture(apps.find(app => app.id === 'agenda'));
  f.requests[0].resolve({ content: 'Afspraak vorige week', widgetReadAt: Date.now() }); await tick();
  f.offset(7); f.requests[1].reject(new Error('offline')); await tick();
  assert.equal(f.root.dataset.state, 'error'); assert.equal(f.root.textContent, '');
  f.owner.destroy();
});

test('de overige catalogusdeuren claimen geen live gegevens en starten geen bronverzoek', () => {
  const doors = catalog.filter(app => !registry.window.RTGWidgetData.supports(app.id));
  assert.equal(doors.length + apps.length, catalog.length);
  for (const app of doors) {
    const f = fixture(app);
    assert.equal(f.root.dataset.state, 'capability', app.id);
    assert.equal(f.root.dataset.widgetLive, 'false', app.id);
    f.poll(); f.windowEvents.online(); f.events.visibilitychange();
    assert.equal(f.requests.length, 0, app.id + ': geen verzonnen live-bron');
    f.owner.destroy();
  }
});

test('mail en gesprekken houden hun eigen aandachtbron; overige widgetveranderingen blijven zichtbaar', async () => {
  for (const id of ['rtmail', 'comm', 'agenda']) {
    const f = fixture(apps.find(app => app.id === id));
    f.requests[0].resolve({ content: 'Begin', widgetReadAt: Date.now() }); await tick();
    f.poll(); f.requests[1].resolve({ content: 'Veranderd', widgetReadAt: Date.now() }); await tick();
    assert.equal(f.moments.length, id === 'agenda' ? 1 : 0, id);
    f.owner.destroy();
  }
});

test('alle bronpreviews wissen bij sessiewissel direct, ook tijdens invoer en bij een laat antwoord', async () => {
 for (const app of apps) {
  const f=fixture(app);
  f.requests[0].resolve({content:'Privébron',widgetReadAt:Date.now()});await tick();
  f.poll();f.focus(true);f.windowEvents.storage({key:'rtg_member_token'});
  assert.equal(f.root.textContent,'',app.id);assert.equal(f.root.dataset.state,'guest');
  f.requests[1].resolve({content:'Oude sessie',widgetReadAt:Date.now()});await tick();
  assert.equal(f.root.textContent,'',app.id);f.owner.destroy();
  assert.equal(f.windowEvents.storage,undefined);assert.equal(f.windowEvents['rtf-session-changed'],undefined);
 }
});

test('actie-intrekking wist direct en een eerder leesantwoord kan de inhoud niet terugplaatsen', async () => {
 for (const status of [401,403]) {
  const f=fixture(apps.find(app=>app.id==='notities'));
  f.requests[0].resolve({content:'Privétaak',widgetReadAt:Date.now()});await tick();
  f.poll();f.focus(true);
  const action=f.action('desktop.task.check',{});await tick();
  f.requests[2].reject(Object.assign(new Error('revoked'),{status}));
  await assert.rejects(action,/revoked/);
  assert.equal(f.root.textContent,'');assert.equal(f.root.dataset.state,status===403?'locked':'guest');
  f.requests[1].resolve({content:'Laat privéantwoord',widgetReadAt:Date.now()});await tick();
  assert.equal(f.root.textContent,'');f.owner.destroy();
 }
});
test('een late actieweigering uit de vorige sessie wist de nieuwe sessie niet', async () => {
 const f=fixture(apps.find(app=>app.id==='notities'));
 f.requests[0].resolve({content:'Oud',widgetReadAt:Date.now()});await tick();
 const action=f.action('desktop.task.inspect',{});await tick();
 f.windowEvents.storage({key:'rtg_member_token'});f.poll();
 f.requests[2].resolve({content:'Nieuwe eigenaar',widgetReadAt:Date.now()});await tick();
 f.requests[1].reject(Object.assign(new Error('old-denial'),{status:403}));
 await assert.rejects(action,/old-denial/);assert.equal(f.root.textContent,'Nieuwe eigenaar');f.owner.destroy();
});

test('sessiewissel voordat de actie start voorkomt uitvoering met een andere identiteit', async () => {
 const f=fixture(apps.find(app=>app.id==='notities'));
 f.requests[0].resolve({content:'Eigen taak',widgetReadAt:Date.now()});await tick();
 const action=f.action('desktop.task.check',{});
 f.windowEvents.storage({key:'rtg_member_token'});
 await assert.rejects(action,/widget-action-expired/);
 assert.equal(f.requests.length,1,'geen actie naar de nieuwe sessie');f.owner.destroy();
});

test('alle bronpreviews behouden focus bij opslagruis en weigeren late inhoud na gemiste sessiewissel',async()=>{
 for(const app of apps){
  let identity='first';const f=fixture(app,()=>identity);
  f.requests[0].resolve({content:'Eigen bron',widgetReadAt:Date.now()});await tick();f.focus(true);
  f.windowEvents.storage({type:'storage',key:'app_session_settings'});f.windowEvents.pageshow({type:'pageshow'});
  assert.equal(f.root.textContent,'Eigen bron',app.id);
  f.focus(false);f.poll();identity='second';
  f.requests[1].resolve({content:'Oude identiteit',widgetReadAt:Date.now()});await tick();
  assert.equal(f.root.textContent,'',app.id);assert.equal(f.root.dataset.state,'guest');
  f.poll();f.requests[2].resolve({content:'Nieuwe bron',widgetReadAt:Date.now()});await tick();
  assert.equal(f.root.textContent,'Nieuwe bron');f.owner.destroy();assert.equal(f.windowEvents.pageshow,undefined);
 }
});

test('actieantwoord na een gemiste identiteitswisseling wordt niet als huidige bevestiging teruggegeven',async()=>{
 let identity='first';const f=fixture(apps.find(a=>a.id==='notities'),()=>identity);
 f.requests[0].resolve({content:'Oud werk',widgetReadAt:Date.now()});await tick();
 const action=f.action('desktop.task.check',{});await tick();identity='second';
 f.requests[1].resolve({ok:true});await assert.rejects(action,/widget-action-expired/);
 assert.equal(f.root.textContent,'');assert.equal(f.requests.length,2,'geen automatische herhaling');f.owner.destroy();
});
