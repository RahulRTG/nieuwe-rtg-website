'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function omgeving() {
  const events = {};
  const document = { readyState: 'loading', activeElement: null,
    addEventListener: (k, f) => { events[k] = f; },
    documentElement: { classList: { contains: () => false, add() {} } } };
  function el(tag, cls, attrs = {}) {
    const n = { tag, cls, attrs, childNodes: [], hidden: false, isConnected: true,
      setAttribute(k, v) { this.attrs[k] = v; },
      appendChild(c) { this.childNodes.push(c); return c; },
      contains(c) { return this.childNodes.includes(c); },
      querySelector() { return null; }, focus() { document.activeElement = this; } };
    Object.defineProperty(n, 'textContent', { set() { this.childNodes = []; } });
    return n;
  }
  document.body = { dataset: {}, hasAttribute: () => false, appendChild() {} };
  const sessie = new Map();
  const window = { RTGDs: { hulp: { el } }, location: { search: '' },
    localStorage: { getItem: k => sessie.get(k) || null } };
  window.self = window; window.top = window;
  vm.runInNewContext(fs.readFileSync('public/ds/edge.js', 'utf8'), { window, document });
  const edge = window.RTGDs.edge;
  const builds = [];
  for (const naam of ['navigatie', 'object', 'bericht', 'rahul']) {
    edge.registreer(naam, opties => {
      builds.push(naam);
      const veld = el('input'); veld.value = ''; veld.opties = opties;
      edge.delen.balk().appendChild(veld);
    });
  }
  events.DOMContentLoaded();
  return { edge, builds, document, sessie, veld: () => edge.delen.balk().childNodes[0] };
}

test('wisseling van elke accountsoort wist de terugweg naar privé-invoer', () => {
  for (const sleutel of ['rtg_member_token', 'rtg_sup_token', 'rtg_office_token', 'rtg_pda_token', 'rtf_sessie']) {
    const o = omgeving();
    o.edge.modus('bericht'); o.veld().value = 'Privéconcept'; o.edge.modus('rahul');
    o.sessie.set(sleutel, 'nieuwe-sessie');
    o.edge.terug();
    assert.equal(o.edge.huidig(), 'navigatie');
    assert.equal(o.veld().value, '');
  }
});

test('Edge bewaart levende invoer, objectcallback en focus bij geneste terugkeer', () => {
  const o = omgeving(); let calls = 0;
  const opties = { doe: () => calls++ };
  o.edge.modus('object', opties);
  const object = o.veld();
  o.edge.modus('bericht');
  const bericht = o.veld(); bericht.value = 'Mijn onvoltooide bericht'; bericht.focus();
  o.edge.modus('rahul');
  o.edge.terug();
  assert.equal(o.veld(), bericht);
  assert.equal(o.veld().value, 'Mijn onvoltooide bericht');
  assert.equal(o.document.activeElement, bericht);
  o.edge.terug();
  assert.equal(o.veld(), object);
  o.veld().opties.doe();
  assert.equal(calls, 1);
  assert.deepEqual(o.builds, ['navigatie', 'object', 'bericht', 'rahul']);
});

test('onbekende modus verandert de terugweg niet', () => {
  const o = omgeving();
  o.edge.modus('object');
  assert.throws(() => o.edge.modus('bestaat-niet'), /onbekende modus/);
  assert.equal(o.edge.huidig(), 'object');
  o.edge.terug();
  assert.equal(o.edge.huidig(), 'navigatie');
});

test('Edge begrenst tijdelijke geschiedenis en valt terug naar navigatie', () => {
  const o = omgeving();
  for (let i = 0; i < 30; i++) o.edge.modus(i % 2 ? 'rahul' : 'bericht');
  for (let i = 0; i < 9; i++) o.edge.terug();
  assert.equal(o.edge.huidig(), 'navigatie');
});

function berichtomgeving(verstuur) {
  const modi = {}, bladen = [], kinderen = [];
  function el(tag, cls, attrs = {}) {
    return { tag, attrs, value: '', isConnected: true, events: {},
      addEventListener(k, f) { this.events[k] = f; },
      click() { this.events.click(); }, focus() {},
      setAttribute(k, v) { this.attrs[k] = v; } };
  }
  const window = { RTGDs: { hulp: { el, svg: () => '', ICONEN: {} },
    edge: { registreer: (k, f) => { modi[k] = f; }, delen: {
      balk: () => ({ appendChild: n => kinderen.push(n) }),
      openBlad: (titel, bron, inhoud) => bladen.push({ titel, inhoud })
    } } } };
  vm.runInNewContext(fs.readFileSync('public/ds/edge-modi.js', 'utf8'), { window, document: {} });
  modi.bericht({ verstuur });
  return { veld: kinderen.find(n => n.tag === 'input'),
    stuur: kinderen.find(n => n.tag === 'button'), bladen };
}
const klaar = () => new Promise(resolve => setImmediate(resolve));

test('verzenden via Enter kan een lopend bericht niet verdubbelen en wist geen nieuwe invoer', async () => {
  let resolve, calls = 0;
  const o = berichtomgeving(() => { calls++; return new Promise(r => { resolve = r; }); });
  o.veld.value = 'Eerste bericht';
  o.stuur.click(); o.veld.events.keydown({ key: 'Enter', preventDefault() {} });
  await klaar();
  assert.equal(calls, 1);
  o.veld.value = 'Volgende bericht';
  resolve(); await klaar();
  assert.equal(o.veld.value, 'Volgende bericht');
  assert.equal(o.stuur.disabled, false);
});

test('synchrone, asynchrone en productfouten behouden invoer en laten opnieuw proberen', async () => {
  for (const verstuur of [() => { throw Error('offline'); }, () => Promise.reject(Error('offline')),
    () => false, () => ({ ok: false }), () => ({ error: 'geweigerd' })]) {
    const o = berichtomgeving(verstuur);
    o.veld.value = 'Bewaar mij'; o.stuur.click(); await klaar();
    assert.equal(o.veld.value, 'Bewaar mij');
    assert.equal(o.stuur.disabled, false);
    assert.equal(o.bladen.length, 1);
    assert.match(o.bladen[0].inhoud.textContent, /niet verzonden/);
  }
});
