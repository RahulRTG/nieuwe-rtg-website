/* Eén Edge-contract voor schermwerkbladen en contextuele widgetacties.
   Het echte adaptieve register blijft eigenaar van binding en bevestiging. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
function omgeving() {
  const gedaan = [], gewogen = [], events = {}, frames = [];
  let token = 'actor-a';
  const modi = {}, bladen = {}, el = () => ({ appendChild() {}, addEventListener() {} });
  const leeg = { getAttribute: () => '', querySelector: () => null, querySelectorAll: () => [], textContent: '' };
  const document = { body: leeg, head: leeg, title: 'Reiswerkblad', readyState: 'loading', documentElement: { setAttribute() {} },
    querySelectorAll: () => [], querySelector: () => null, addEventListener: (n, f) => { events[n] = f; } };
  const window = { WeakSet, localStorage: { getItem: () => token },
    console, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {},
    requestAnimationFrame: f => { frames.push(f); return frames.length; },
    MutationObserver: class { observe() {} },
    RTGAdaptiefLeer: require('../public/shared/adaptief.js'),
    RTGGrammatica: require('../public/shared/adaptief/grammatica.js'),
    RTGGewicht: { voerId: id => { gewogen.push(id); return true; } },
    RTGDs: { hulp: { el, svg: () => '', ICONEN: {} }, edge: { registreer: (id, fn) => { modi[id] = fn; },
      delen: { balk: () => null, knop: el, linkKnop: el, rahulKnop: el, lijst: x => x,
        bladKnop: (id, label, icon, title, fn) => { bladen[id] = fn; return el(); } } } } };
  document.defaultView = window;
  const sandbox = vm.createContext({ window, document, navigator: {} });
  const laad = p => vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox);
  for (const p of ['vorm', 'register']) laad('public/shared/adaptief/' + p + '.js');
  laad('public/ds/edge-context.js'); laad('public/ds/edge-modi.js');
  const A = window.RTGAdaptief, C = window.RTGDs.edgeContext;
  const declareer = (id, naam, gewicht) => A.declareer({ id, naam, gewicht,
    telefoon: ['balk'], tablet: ['balk'], bureau: ['werkbalk'], doe: () => { gedaan.push(id); return true; } });
  declareer('reis.open', 'Reis openen'); declareer('reis.verstuur', 'Versturen', 'zwaar');
  const context = (instanceId = 'reis.a', staat = {}) => A.context({ bron: 'reisboek', instanceId,
    titel: 'Mijn reis', acties: ['reis.open', 'reis.verstuur'], staat });
  context();
  const menu = () => { window.RTGDs.edge.delen.balk = el; modi.navigatie(); return bladen.acties(); };
  return { A, C, window, gedaan, gewogen, frames, context, declareer, laad, menu, actor: t => { token = t; } };
}
test('context is aanroepbaar en behoudt lees-, focus-, ververs- en luistercontract', () => {
  const o = omgeving(), c = o.C;
  assert.equal(typeof c, 'function');
  assert.equal(c.lees().titel, 'Reiswerkblad');
  let gelezen; c.bij(x => { gelezen = x.titel; }); assert.equal(gelezen, 'Reiswerkblad');
  const focus = []; c.toon({ scrollIntoView: x => focus.push(x.block), focus: () => focus.push('focus') });
  assert.deepEqual(focus, ['center', 'focus']);
  c.ververs(); assert.equal(o.frames.length, 1); o.frames[0]();
  o.laad('public/ds/edge-context.js'); assert.equal(o.window.RTGDs.edgeContext, c, 'geen tweede eigenaar bij herladen');
});
test('Edge-menu projecteert registeracties en bewaart overige bronacties zonder dubbele labels', () => {
  const o = omgeving(), bron = { label: 'Overzicht', doe: () => 'bron' };
  const uit = o.C([{ label: 'Reis openen', doe: () => assert.fail('dubbele uitvoering') }, bron]);
  assert.deepEqual(Array.from(uit, x => x.label), ['Reis openen', 'Versturen', 'Overzicht']);
  assert.equal(uit[2], bron); assert.equal(uit[0].doe(), true); assert.deepEqual(o.gedaan, ['reis.open']);
  const menu = o.menu();
  assert.deepEqual(Array.from(menu, x => x.id), ['reis.open', 'reis.verstuur']);
});
test('een contextactie houdt de id die het scherm aan dezelfde handeling gaf', () => {
  const o = omgeving(), uit = o.C([{ id: 'documents.trash', label: 'Reis openen', doe: () => assert.fail('dubbele uitvoering') }]);
  assert.deepEqual(Array.from(uit, x => x.id), ['documents.trash', 'reis.verstuur']);
  assert.equal(uit[0].doe(), true); assert.deepEqual(o.gedaan, ['reis.open']);
});
test('oude acties voeren niets uit na werkstuk-, actor- of declaratieverandering', () => {
  for (const wijzig of [o => o.context('reis.b'), o => o.actor('actor-b'), o => o.declareer('reis.open', 'Reis openen')]) {
    const o = omgeving(), oud = o.C([])[0]; wijzig(o);
    assert.equal(oud.doe(), false); assert.deepEqual(o.gedaan, []);
    assert.equal(o.C([])[0].doe(), true); assert.deepEqual(o.gedaan, ['reis.open']);
  }
});
test('verhindering en bestaand bevestigingsgewicht blijven bij het register', () => {
  const o = omgeving(), oud = o.C([])[0];
  o.context('reis.a', { 'reis.open': { verhinderd: { reden: 'Geen toegang', bron: 'beleid' } } });
  assert.equal(oud.doe(), false);
  const uit = o.C([]); assert.deepEqual(Array.from(uit, x => x.id), ['reis.verstuur']);
  assert.equal(uit[0].doe(), true); assert.deepEqual(o.gewogen, ['reis.verstuur']); assert.deepEqual(o.gedaan, []);
});
test('zonder register blijven bronacties behouden; een actie zonder binding wordt niet uitgevoerd', () => {
  const o = omgeving(), bron = [{ label: 'Eigen actie' }];
  delete o.window.RTGAdaptief; assert.equal(o.C(bron), bron);
  o.window.RTGAdaptief = { voorNu: () => [{ id: 'ongebonden', naam: 'Ongebonden' }], doe: () => assert.fail('geen binding') };
  assert.equal(o.C([])[0].doe(), false);
});
