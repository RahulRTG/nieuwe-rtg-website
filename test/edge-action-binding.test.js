'use strict';
// De echte drie uitvoerders in afzonderlijke browserwerelden. Deze proeven
// faalden met de oude id-only bevestiging en de fire-and-forget framepostbode.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const leer = require('../public/shared/adaptief.js');
const gram = require('../public/shared/adaptief/grammatica.js');
const objectpoort = require('../public/shared/objectverwijzing.js');
const ROOT = path.join(__dirname, '..', 'public/shared/adaptief');
const ORIGIN = 'https://rtg.test';
const VORM = { telefoon: ['balk'], tablet: ['balk'], bureau: ['werkbalk'] };
function element() {
  return { children: [], value: '', disabled: false, events: {},
    appendChild(n) { this.children.push(n); return n; },
    setAttribute() {}, addEventListener(k, f) { this.events[k] = f; } };
}
function world() {
  const events = {}, laden = [], meldingen = [], opslag = new Map(), timers = new Map();
  let nummer = 0;
  const document = { createElement: element, documentElement: { setAttribute() {} },
    querySelector() { return null; }, querySelectorAll() { return []; } };
  const window = { location: { origin: ORIGIN }, RTGAdaptiefLeer: leer, RTGGrammatica: gram,
    crypto: require('node:crypto').webcrypto,
    RTGObjectverwijzing: objectpoort, matchMedia: () => ({ matches: false, addEventListener() {} }),
    console: { warn() {}, error() {} }, localStorage: { getItem: (k) => opslag.get(k) || null },
    setTimeout(f) { timers.set(++nummer, f); return nummer; }, clearTimeout(k) { timers.delete(k); },
    addEventListener(k, f) { (events[k] ||= []).push(f); },
    RTGRail: { meld: (m) => meldingen.push(m) },
    RTGVasthoud: (o) => Object.assign(element(), { klaar: o.klaar, className: 'hold' }),
    RTGLagen: { sluit() {}, lade(o) { const lijf = element(); o.inhoud(lijf); laden.push(lijf); } } };
  window.parent = window;
  const context = vm.createContext({ window, document });
  vm.runInContext(fs.readFileSync(path.join(ROOT, '../id.js'), 'utf8'), context);
  const load = (naam) => vm.runInContext(fs.readFileSync(path.join(ROOT, naam), 'utf8'), context);
  load('vorm.js'); load('register.js'); load('gewicht.js');
  const A = window.RTGAdaptief, G = window.RTGGewicht;
  const declare = (extra = {}) => A.declareer(Object.assign({ id: 'deel', naam: 'Delen', gewicht: 'bewust', doe: () => true }, VORM, extra));
  const set = (id = 'a', extra = {}) => A.context(Object.assign({ bron: 'docs', titel: 'Document', acties: ['deel'],
    object: { soort: 'document', id }, staat: { deel: { bevestiging: { ontvanger: id } } } }, extra));
  function find(n, cls) { return n.className === cls ? n : n.children.map((c) => find(c, cls)).find(Boolean); }
  return { A, G, window, document, load, declare, set, laden, meldingen, opslag, timers,
    send(data, source, origin = ORIGIN) { (events.message || []).forEach((f) => f({ data, source, origin })); },
    confirm() { return find(laden.at(-1), 'gw-ga').onclick(); },
    hold() { const root = laden.at(-1), input = find(root, 'gw-reden'); input.value = 'Gecontroleerd'; input.events.input();
      const button = find(root, 'hold'); button.disabled = true; return button.klaar(); } };
}
const tick = () => new Promise((r) => setImmediate(r));

test('bevestiging bindt het oorspronkelijke object, ook bij a → b → a', () => {
  for (const restore of [false, true]) {
    const w = world(), calls = [];
    w.declare({ doe: () => calls.push(w.A.context().object.id) });
    w.set('a'); assert.equal(w.G.voerId('deel'), true);
    w.set('b'); if (restore) w.set('a');
    assert.equal(w.confirm(), false); assert.deepEqual(calls, []);
    assert.match(w.meldingen.at(-1).tekst, /context is gewijzigd/);
  }
});

test('ook oude knoppen, herdeclaratie en een gewijzigde sessie voeren niet uit', () => {
  const w = world(); let calls = 0;
  w.declare({ doe: () => ++calls }); w.set();
  const old = w.A.voorNu()[0];
  w.set('b'); assert.equal(w.G.voer(old), false);
  w.G.voerId('deel'); w.declare({ doe: () => ++calls }); assert.equal(w.confirm(), false);
  w.G.voerId('deel'); w.opslag.set('rtg_member_token', 'new-session'); assert.equal(w.confirm(), false);
  assert.equal(calls, 0);
});

test('synchroon false is geen succes, asynchroon false of reject ook niet', async () => {
  const w = world(); w.declare({ gewicht: 'licht', doe: () => false }); w.set();
  assert.equal(w.A.doe('deel'), false); assert.equal(w.G.voerId('deel'), false);
  for (const result of [() => Promise.resolve(false), () => Promise.reject(new Error('offline'))]) {
    w.declare({ gewicht: 'terug', doe: result }); w.set('a', { staat: { deel: { ongedaan() {} } } });
    assert.equal(await w.G.voerId('deel'), false);
    assert.match(w.meldingen.at(-1).tekst, /niet bevestigd/);
    assert.equal(w.meldingen.at(-1).ongedaan, undefined);
  }
});

test('zwaar wacht op de uitvoerder; dubbel bevestigen doet niets extra', async () => {
  const w = world(); let resolve, calls = 0;
  w.declare({ gewicht: 'zwaar', doe: () => { calls++; return new Promise((r) => { resolve = r; }); } }); w.set();
  w.G.voerId('deel'); const done = w.hold();
  assert.equal(w.hold(), false); assert.equal(calls, 1); assert.equal(w.meldingen.length, 0);
  resolve(true); assert.equal(await done, true); assert.match(w.meldingen.at(-1).tekst, /bevestigd/);
});

function bridge() {
  const parent = world(), child = world(), second = world(), queue = [];
  const frame = { isConnected: true }, other = { isConnected: true };
  let active = frame;
  parent.document.querySelector = () => active;
  parent.document.querySelectorAll = () => [frame, other];
  for (const [w, f] of [[child, frame], [second, other]]) {
    const parentProxy = { postMessage(data) { queue.push(() => parent.send(data, f.contentWindow)); } };
    f.contentWindow = { postMessage(data) { queue.push(() => w.send(data, parentProxy)); } };
    w.window.parent = parentProxy;
    w.declare(); w.set();
  }
  parent.load('brug.js'); child.load('brug.js'); second.load('brug.js');
  function flush() { while (queue.length) queue.shift()(); }
  flush();
  return { parent, child, second, frame, other, flush, queue,
    activate(f) { active = f; parent.window.RTGAdaptiefBrugSync(); flush(); },
    async settle() { flush(); await tick(); flush(); await tick(); } };
}

test('framebrug behoudt effect/herstel, reden en bevestiging; succes volgt echte async afronding', async () => {
  const b = bridge(); let resolve, arg;
  b.parent.document.body = { getAttribute: () => 'app' };
  b.child.declare({ gewicht: 'zwaar', herstel: 'compensatie', effect: 'server', doe: (a) => { arg = a; return new Promise((r) => { resolve = r; }); } });
  b.child.set('pay'); b.flush();
  assert.equal(b.parent.A.context().bron, 'docs', 'het actieve werkblad blijft de bron, ook op een host met eigen beginschermcontext');
  const cap = b.parent.A.capability('deel'); assert.equal(cap.herstel, 'compensatie'); assert.equal(cap.effect, 'server');
  b.parent.G.voerId('deel'); const done = b.parent.hold(); b.flush();
  assert.equal(arg.reden, 'Gecontroleerd'); assert.equal(arg.bevestigd, true); assert.equal(arg.gewicht, 'zwaar');
  assert.equal(b.parent.meldingen.length, 0); resolve(true); await b.settle();
  assert.equal(await done, true); assert.match(b.parent.meldingen.at(-1).tekst, /bevestigd/);
});

test('een oud frame, latere child-context en verkeerde bron mogen een opdracht niet uitvoeren', async () => {
  const b = bridge(); let calls = 0;
  b.child.declare({ gewicht: 'licht', doe: () => ++calls }); b.child.set('ready'); b.flush();
  const old = b.parent.A.capability('deel').doe;
  b.activate(b.other); assert.equal(old(), false);
  b.activate(b.frame);
  const pending = b.parent.G.voerId('deel');
  // De opdracht zit in de postMessage-rij; het object verandert vóór ontvangst.
  b.child.set('other'); await b.settle(); assert.equal(await pending, false); assert.equal(calls, 0);
  b.child.send({ merk: 'rtg-adaptief', soort: 'doe', vraag: 'forged' }, {});
  b.child.send({ merk: 'rtg-adaptief', soort: 'doe', vraag: 'forged' }, b.child.window.parent, 'https://evil.test');
  assert.equal(calls, 0);
});

test('framebrug meldt false, reject en ontbrekend antwoord niet als succes', async () => {
  for (const action of [() => false, () => Promise.resolve(false), () => Promise.reject(new Error('offline'))]) {
    const b = bridge(); b.child.declare({ gewicht: 'licht', doe: action }); b.child.set('go'); b.flush();
    const pending = b.parent.G.voerId('deel'); await b.settle(); assert.equal(await pending, false);
  }
  const b = bridge(); b.child.declare({ gewicht: 'licht', doe: () => new Promise(() => {}) }); b.child.set('go'); b.flush();
  const pending = b.parent.G.voerId('deel'); b.flush();
  for (const timer of b.parent.timers.values()) timer();
  assert.equal(await pending, false); assert.match(b.parent.meldingen.at(-1).tekst, /niet bevestigd/);
});

test('ongedaan gebruikt de uitgevoerde context en weigert een andere sessie', async () => {
  for (const logout of [false, true]) {
    const b = bridge(), undone = [];
    b.child.declare({ gewicht: 'terug', herstel: 'exact', doe: () => { b.child.set('next'); return true; } });
    b.child.set('original', { staat: { deel: { ongedaan: () => { undone.push('original'); return true; } } } }); b.flush();
    const pending = b.parent.G.voerId('deel'); await b.settle(); assert.equal(await pending, true);
    if (logout) b.child.opslag.set('rtg_member_token', 'another');
    const undo = b.parent.meldingen.at(-1).ongedaan(); await b.settle();
    assert.equal(await undo, !logout); assert.deepEqual(undone, logout ? [] : ['original']);
  }
});


test('framebrug bewaart exemplaaridentiteit en weigert een wachtende actie na wissel', async () => {
  const b = bridge(); let calls = 0;
  b.child.declare({ gewicht: 'licht', doe: () => ++calls });
  b.child.set('same-object', { instanceId: 'widget-a' }); b.flush();
  assert.equal(b.parent.A.context().instanceId, 'widget-a');
  const binding = b.parent.A.binding('deel'), pending = b.parent.G.voerId('deel');
  b.child.set('same-object', { instanceId: 'widget-b' });
  await b.settle();
  assert.equal(b.parent.A.context().instanceId, 'widget-b');
  assert.equal(binding.geldig(), false);
  assert.equal(await pending, false); assert.equal(calls, 0);
  const fresh = b.parent.G.voerId('deel'); await b.settle();
  assert.equal(await fresh, true); assert.equal(calls, 1);
});
