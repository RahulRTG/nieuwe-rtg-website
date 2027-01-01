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
    disabled: false, textContent: 'Bestaande actie', attrs: {},
    getAttribute(naam) { return this.attrs[naam] || (naam === 'data-ds-actie' ? 'Bestaande actie' : null); },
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
  const document = { querySelectorAll: () => [bestaand], createDocumentFragment: () => node('fragment') };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public/ds/edge-context.js'), 'utf8'), {window});
  vm.runInNewContext(bron, { window, document, setTimeout: fn => fn(), fetch: async () => ({ json: async () => ({}) }) });
  modi.navigatie();
  return { bladen, uitgevoerd, window, bestaand };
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
    'Home', 'Werelden', 'Acties op dit scherm', 'Berichten', 'RTG Media', 'Uw account', 'Privacy en veiligheid', 'Instellingen'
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


test('verschillende geregistreerde handelingen met hetzelfde label blijven bereikbaar', () => {
  const o = omgeving();
  o.bestaand.attrs={'data-ds-actie-id':'document.bewaar','data-ds-actie':'Bewaren'};
  o.window.RTGAdaptief = {
    voorNu:()=>[{id:'reis.bewaar',naam:'Bewaren',binding:{geldig:()=>true}}],
    doe:id=>o.uitgevoerd.push(id)
  };
  const regels = o.bladen.acties.vul().regels.filter(x=>x.label==='Bewaren');
  assert.equal(regels.length,2,'de zichtbare naam is geen identiteit');
  regels.forEach(x=>x.doe());
  assert.deepEqual(o.uitgevoerd,['reis.bewaar','bestaand']);
});

test('dezelfde geregistreerde handeling behoudt haar contextbinding bij een andere naam', () => {
  const o = omgeving();
  o.bestaand.attrs={'data-ds-actie-id':'reis.bewaar','data-ds-actie':'Save trip'};
  let geldig=true;
  o.window.RTGAdaptief = {
    voorNu:()=>[{id:'reis.bewaar',naam:'Reis bewaren',binding:{geldig:()=>geldig}}],
    doe:id=>o.uitgevoerd.push(id)
  };
  const regels=o.bladen.acties.vul().regels.filter(x=>x.id==='reis.bewaar');
  assert.equal(regels.length,1);
  regels[0].doe(); geldig=false;
  assert.equal(regels[0].doe(),false,'de oude binding mag niet na een contextwissel uitvoeren');
  assert.deepEqual(o.uitgevoerd,['reis.bewaar']);
});

test('Appmenu bewaart verschillende identiteiten en voegt eenzelfde identiteit niet opnieuw toe', () => {
  const o=omgeving();
  o.bestaand.attrs={'data-ds-actie-id':'reis.bewaar','data-ds-actie':'Bewaren'};
  o.window.RTGAppMenu.functies=()=>[
    {id:'document.bewaar',label:'Bewaren',doe:()=>o.uitgevoerd.push('document')},
    {id:'reis.bewaar',label:'Save trip',doe:()=>o.uitgevoerd.push('duplicaat')}
  ];
  const regels=o.bladen.acties.vul().regels.filter(x=>x.id);
  assert.deepEqual(Array.from(regels,x=>x.id),['reis.bewaar','document.bewaar']);
  regels.forEach(x=>x.doe());
  assert.deepEqual(o.uitgevoerd,['bestaand','document']);
});


test('gelijke lokale ids in het scherm en werkblad blijven bij hun eigen owner', () => {
  const o=omgeving(false,[{id:'bewaar',label:'Bewaren',doe:()=>o.uitgevoerd.push('werkblad')}]);
  o.bestaand.attrs={'data-ds-actie-id':'bewaar','data-ds-actie':'Bewaren'};
  o.window.RTGAppMenu.functies=()=>[];
  const regels=o.bladen.acties.vul().regels;
  assert.equal(regels.length,2,'een id in een ander werkblad is niet dezelfde binding');
  regels.forEach(x=>x.doe());
  assert.deepEqual(o.uitgevoerd,['bestaand','werkblad']);
});

test('Appmenu ontdekt de Experience-owner dynamisch en toont alleen een beschikbare ingang', () => {
  const window = { history: { length: 1 } }, document = { getElementById: () => null };
  const lijst = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/shared/appmenu/appmenu-04.js'), 'utf8') + '\nvasteFuncties;', {
    w: window, d: document, T: (_, fallback) => fallback
  });
  const context = () => lijst().filter(x => x.label === 'Context en aandacht');
  assert.equal(context().length, 0, 'geen knop zonder eigenaar');
  let beschikbaar = false, geopend = 0;
  window.RTGExperience = { menuActie: () => beschikbaar ? {id: 'experience.context', label: 'Context en aandacht', doe: () => { geopend++; }} : null };
  assert.equal(context().length, 0, 'geen knop voor onbeschikbare context');
  beschikbaar = true;
  assert.equal(context().length, 1, 'late scriptlading vereist geen tweede registratie');
  context()[0].doe(); assert.equal(geopend, 1);
  beschikbaar = false; assert.equal(context().length, 0, 'verdwenen sessie verwijdert de ingang');
});

test('DS Edge gebruikt dezelfde Experience-actie met en zonder Appmenu, zonder dubbele ingang', () => {
  const o = omgeving(), actie = {id: 'experience.context', label: 'Context en aandacht', doe() {}};
  o.window.RTGExperience = {menuActie: () => actie};
  assert.equal(o.bladen.menu.vul().regels.filter(x => x.id === actie.id).length, 1);
  o.window.RTGAppMenu.systeemfuncties = () => [actie];
  assert.equal(o.bladen.menu.vul().regels.filter(x => x.id === actie.id).length, 1);
  delete o.window.RTGAppMenu;
  assert.equal(o.bladen.menu.vul().regels.find(x => x.id === actie.id), actie);
  o.window.RTGExperience.menuActie = () => null;
  assert.equal(o.bladen.menu.vul().regels.some(x => x.id === actie.id), false);
});
