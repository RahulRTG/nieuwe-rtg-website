'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { maakContext } = require('../server/kern/appstore/context');

const ROOT = path.join(__dirname, '..');
const GROEPEN = Object.freeze({
  'server/routes/appstore/nazorg.js': {
    poort: 'auth', routes: ['/api/appstore/eigen-inhoud', '/api/appstore/feedback', '/api/appstore/feedback/hulp']
  },
  'server/routes/appstore/samen.js': {
    poort: pad => pad.includes('/kantoor/') ? 'officeAuth' : 'auth',
    routes: ['/api/appstore/samen/annuleer', '/api/appstore/samen/bezwaar', '/api/appstore/samen/mijn',
      '/api/appstore/samen/publiceer', '/api/appstore/samen/wis', '/api/appstore/kantoor/samen/besluit']
  },
  'server/routes/appstore/media.js': {
    poort: pad => pad.includes('/kantoor/') ? 'officeAuth' : 'auth',
    routes: ['/api/appstore/media/lees', '/api/appstore/media/wis', '/api/appstore/kantoor/samen/media']
  },
  'server/routes/appstore/makers.js': {
    poort: pad => pad.includes('/uitgever/') ? 'supplierAuth' : 'auth',
    routes: ['/api/appstore/persoon/feedback', '/api/appstore/persoon/project/lees', '/api/appstore/persoon/project/wis',
      '/api/appstore/persoon/samen', '/api/appstore/persoon/samen/besluit', '/api/appstore/persoon/samen/media',
      '/api/appstore/uitgever/feedback', '/api/appstore/uitgever/project/lees', '/api/appstore/uitgever/project/wis',
      '/api/appstore/uitgever/samen', '/api/appstore/uitgever/samen/besluit', '/api/appstore/uitgever/samen/media']
  },
  'server/routes/appstore/lid.js': {
    poort:'auth', routes:[
      '/api/appstore/berichten', '/api/appstore/berichten/gelezen',
      '/api/appstore/brug', '/api/appstore/context/geef',
      '/api/appstore/context/klaarzet', '/api/appstore/dossier',
      '/api/appstore/installeer', '/api/appstore/open',
      '/api/appstore/tijdlijn', '/api/appstore/verleen',
      '/api/appstore/vernietig', '/api/appstore/weg',
      '/api/appstore/wis-opslag'
    ]
  },
  'server/routes/appstore/kopen.js': {
    poort:'auth', routes:['/api/appstore/bon', '/api/appstore/koop']
  },
  'server/routes/appstore/kantoor.js': {
    poort:'officeAuth', routes:['/api/appstore/kantoor/intrekken']
  },
  'server/routes/appstore/persoon.js': {
    poort:'auth', routes:[
      '/api/appstore/persoon/dossier', '/api/appstore/persoon/intrekken'
    ]
  },
  'server/routes/appstore/uitgever.js': {
    poort:'supplierAuth', routes:[
      '/api/appstore/uitgever/dossier', '/api/appstore/uitgever/intrekken',
      '/api/appstore/uitgever/voorbeeld'
    ]
  }
});

function escape(waarde) {
  return waarde.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

test('iedere gecategoriseerde App Store-route heeft zijn echte identiteitspoort', () => {
  for (const [bestand, groep] of Object.entries(GROEPEN)) {
    const bron = fs.readFileSync(path.join(ROOT, bestand), 'utf8');
    for (const route of groep.routes) {
      const poort = typeof groep.poort === 'function' ? groep.poort(route) : groep.poort;
      const patroon = new RegExp("app\\.post\\('" + escape(route) + "',\\s*" + poort + "[,)]");
      assert.match(bron, patroon, bestand + ' ' + route);
    }
  }
});

test('ook de nieuwe sessie-identifiers blijven achter hun echte rolpoort; uitnodigingen zijn aparte credentials', () => {
  const register = require('../CODECREDENTIALS.json');
  const ids = register.deuren.find(d => d.id === 'appstore.session_bound_identifiers');
  const uitnodiging = register.deuren.find(d => d.id === 'appstore.private_app_invitation');
  assert.equal(uitnodiging.classificatie, 'credential');
  assert.ok(uitnodiging.routes.includes('POST /api/appstore/toegang/aanvaard'));
  const bronnen = ids.bron.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  for (const route of ids.routes) {
    assert.ok(!uitnodiging.routes.includes(route), route + ' mag geen credential wegclassificeren');
    const pad = route.slice(5);
    const poort = pad.includes('/kantoor/') ? 'officeAuth' : pad.includes('/uitgever/') ? 'supplierAuth' : 'auth';
    assert.match(bronnen, new RegExp("app\\.post\\('" + escape(pad) + "',\\s*" + poort + "[,)]"), route);
  }
});

test('een context-id is alleen binnen dezelfde ledensessie en voor de bedoelde app bruikbaar', () => {
  const staat = {};
  let saves = 0;
  const context = maakContext({ S:() => staat, save:() => { saves++; },
    nu:() => '2026-09-05T10:00:00.000Z' });
  const gemaakt = context.klaarzet('lid-a', 'calculator', { bedrag:12.5 });
  assert.equal(gemaakt.ok, true);
  assert.match(gemaakt.id, /^[a-f0-9]{18}$/);
  assert.equal(context.lees('lid-b', gemaakt.id).status, 404,
    'bezit van de id zonder eigenaarsessie geeft niets');
  assert.equal(context.geef('lid-a', gemaakt.id, 'andere-app').status, 403,
    'dezelfde eigenaar kan hem niet aan een andere app geven');
  assert.equal(context.geef('lid-a', gemaakt.id, 'calculator').ok, true);
  assert.equal(context.geef('lid-a', gemaakt.id, 'calculator').status, 404,
    'de overdracht is na gebruik verdwenen');
  assert.equal(saves, 2, 'alleen uitgifte en echte consumptie schrijven');
});

test('de registerroutes zijn exact de routes die deze classificatie bewijst', () => {
  const register = JSON.parse(fs.readFileSync(path.join(ROOT, 'CODECREDENTIALS.json'), 'utf8'));
  const deur = register.deuren.find(x => x.id === 'appstore.session_bound_identifiers');
  assert.ok(deur);
  const verwacht = Object.values(GROEPEN).flatMap(g => g.routes)
    .map(route => 'POST ' + route).sort();
  assert.deepEqual([...deur.routes].sort(), verwacht);
  assert.equal(deur.classificatie, 'authenticated_identifier');
  assert.equal(deur.status, 'closed');
  assert.equal(deur.release_blocker, false);
});

module.exports = { GROEPEN };
