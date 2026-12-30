/* De DS Edge presenteert de bestaande RTGAppMenu-contracten. Deze proef
   bewaakt dat er geen tweede functieregister of afwijkende uitvoering ontstaat. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const bron = fs.readFileSync(path.join(__dirname, '..', 'public/ds/edge-modi.js'), 'utf8');

function node(tag = 'div') {
  return { tag, kinderen: [], events: {}, attrs: {},
    appendChild(kind) { this.kinderen.push(kind); return kind; },
    addEventListener(naam, fn) { this.events[naam] = fn; },
    setAttribute(naam, waarde) { this.attrs[naam] = waarde; },
    getAttribute(naam) { return this.attrs[naam] == null ? null : this.attrs[naam]; },
    hasAttribute(naam) { return this.attrs[naam] != null; },
    getClientRects() { return [{}]; },
    closest() { return null; }
  };
}

function omgeving(metSprong, frameActies) {
  const modi = {}, bladen = {}, balk = node('nav'), uitgevoerd = [];
  const bestaand = {
    disabled: false, textContent: 'Bestaande actie',
    getAttribute(naam) { return naam === 'data-ds-actie' ? 'Bestaande actie' : null; },
    hasAttribute() { return false; }, getClientRects() { return [{}]; },
    closest() { return null; }, click() { uitgevoerd.push('bestaand'); }
  };
  const appknop = { click() { uitgevoerd.push('appknop'); } };
  const window = {
    RTGAppMenu: {
      functies: () => [
        { label: 'Bestaande actie', doe: () => uitgevoerd.push('duplicaat') },
        { label: 'Appfilter', knop: appknop }
      ],
      systeemfuncties: () => [
        { label: 'Instellingen', doe: () => uitgevoerd.push('instellingen') }
      ]
    },
    RTGDs: {
      token: () => null,
      hulp: { el: tag => node(tag), svg: () => '', lippen: () => '', ICONEN: {} },
      edge: {
        registreer: (naam, fn) => { modi[naam] = fn; }, terug() {},
        delen: {
          balk: () => balk,
          linkKnop: () => node('a'), rahulKnop: () => node('button'), knop: () => node('button'),
          bladKnop(naam, label, icoon, titel, vul) { bladen[naam] = { titel, vul }; return node('button'); },
          lijst: regels => ({ regels }), openBlad() {}
        }
      }
    }
  };
  if (frameActies) window.RTGDesktopFrame = { actions: () => frameActies, isOpen: () => false };
  if (metSprong) window.RTGSprong = { open() { uitgevoerd.push('alle-functies'); } };
  const document = { readyState:'loading', documentElement:{}, defaultView:window,
    addEventListener() {}, querySelectorAll: () => [bestaand], createDocumentFragment: () => node('fragment') };
  Object.assign(window,{ WeakSet, addEventListener() {}, MutationObserver:class { observe() {} } });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public/ds/edge-context.js'), 'utf8'), {window,document});
  vm.runInNewContext(bron, { window, document, setTimeout: fn => fn(), fetch: async () => ({ json: async () => ({}) }) });
  modi.navigatie();
  return { bladen, uitgevoerd };
}

test('DS Edge voegt actuele Appmenu-acties toe, dedupliceert en behoudt hun uitvoering', () => {
  const o = omgeving(), regels = o.bladen.acties.vul().regels;
  assert.deepEqual(Array.from(regels, x => x.label), ['Bestaande actie', 'Appfilter']);
  regels[0].doe(); regels[1].doe();
  assert.deepEqual(o.uitgevoerd, ['bestaand', 'appknop']);
});

test('DS Edge neemt expliciete acties van het actieve wereldwerkblad over', () => {
  const uitgevoerd = [];
  const o = omgeving(false, [{ id: 'nieuwLijst', label: 'Nieuwe lijst', doe: () => uitgevoerd.push('lijst') }]);
  const actie = o.bladen.acties.vul().regels.find(x => x.id === 'nieuwLijst');
  assert.ok(actie); actie.doe(); assert.deepEqual(uitgevoerd, ['lijst']);
});

test('DS Edge-menu ontsluit de capability-gebonden systeemfuncties van Appmenu', () => {
  const o = omgeving(), regels = o.bladen.menu.vul().regels;
  assert.deepEqual(Array.from(regels, x => x.label), [
    'Berichten', 'RTG Media', 'Uw account', 'Privacy en veiligheid', 'Instellingen'
  ]);
  regels.at(-1).doe();
  assert.deepEqual(o.uitgevoerd, ['instellingen']);
});

test('DS Edge toont Alle functies alleen met een uitvoerbare Spotlight-eigenaar', () => {
  const o = omgeving();
  assert.equal(o.bladen.menu.vul().regels.some(x => x.label === 'Alle functies'), false);
  const metSprong = omgeving(true), alle = metSprong.bladen.menu.vul().regels.find(x => x.label === 'Alle functies');
  assert.ok(alle); alle.doe(); assert.deepEqual(metSprong.uitgevoerd, ['alle-functies']);
});
