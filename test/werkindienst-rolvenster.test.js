'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const beleid = require('../server/bedrijf/rollen-beleid');
test('instroom en startbron volgen dezelfde rolvensters als toegang, zonder dossiermutatie', () => {
  let vandaag = '2026-12-07', bron;
  const routes = new Map();
  const lid = { id: 'L', naam: 'Mens', status: 'actief', functie: 'Werk', afdeling: 'Team',
    rollen: [{ id: 'medewerker', van: '2026-12-08', tot: '2026-12-09' }] };
  const w = { leden: { L: lid }, apparaten: { A: { bijLid: 'L', soort: 'laptop', nummer: '1' } },
    indienst: { L: { stappen: Object.fromEntries(['welkomstgesprek gevoerd',
      'veiligheids- en privacy-instructie', 'eerste weken ingepland'].map(s => [s, { door: 'HR', at: 'eerder' }])) } } };
  const voor = structuredClone(w);
  require('../server/bedrijf/indienst')({ app: { post: (p, f) => routes.set(p, f) },
    werkPoort: () => ({ w, l: lid }), eigenVeld: (o, k) => o[k],
    rollenVan: l => beleid.rollenVan(l, vandaag),
    startBron: (naam, recht, f) => { bron = f; },
    save: () => { throw Error('Onverwachte opslag'); }
  });
  for (const [dag, geldig] of [['2026-12-07', false], ['2026-12-08', true],
    ['2026-12-09', true], ['2026-12-10', false]]) {
    vandaag = dag;
    let b;
    routes.get('/api/bedrijf/indienst')({ body: {} }, { json: x => { b = x; } });
    const r = b.indienst[0], stap = r.stappen.find(s => s.stap === 'rollen toegekend');
    assert.equal(stap.gedaan, geldig, dag);
    assert.equal(r.klaar, geldig, dag);
    assert.equal(b.nietKlaar, geldig ? 0 : 1);
    assert.equal(bron({ w }).wachtOpRollen, geldig ? 0 : 1);
    assert.equal(beleid.rechtenVan(lid, dag).length > 0, geldig);
    if (!geldig) assert.match(stap.waarom, /geen geldige rol/);
    assert.deepEqual(w, voor, 'de dagovergang schrijft geen tweede rolwaarheid');
  }
  lid.rollen = [];
  assert.equal(bron({ w }).wachtOpRollen, 1, 'intrekking geldt direct');
});
