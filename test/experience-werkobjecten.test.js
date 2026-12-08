'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const items = require('../server/kern/experience/werkobjecten');
const { maakRef, geldig } = require('../server/kern/experience/objectrefs');
function view(code = 'W1') { return { beeld: 'werkruimte', werkruimte: { code },
  bronContext: { taken: 'werkruimte', projecten: 'werkruimte', klanten: 'werkruimte', nieuws: 'werkruimte' },
  blokken: { taken: { taken: [{ id: 'A/B', titel: 'Taak' }] },
    projecten: { projecten: [{ id: 'A/B', naam: 'Project' }] },
    klanten: { kansen: [{ id: 'A/B', titel: 'Kans', fase: 'nieuw' }] },
    nieuws: { berichten: [{ id: 'A/B', titel: 'Artikel' }] } } }; }
const refs = v => items(v, crypto).map(i => maakRef(i, crypto, 'work'));
test('werkobjecten verwijzen naar bestaande bronnen met werkruimte- en soortgebonden identiteit', () => {
  const v = view(), a = refs(v);
  assert.equal(a.length, 4); assert.ok(a.every(geldig));
  assert.ok(a.every(r => r.domain === 'work'));
  assert.equal(new Set(a.map(r => r.id)).size, 4);
  assert.notDeepEqual(refs(view('W2')), a, 'gelijke bron-id in andere werkruimte is een ander object');
  v.blokken.taken.taken[0].titel = 'Nieuwe titel';
  assert.deepEqual(refs(v), a, 'hernoemen verandert geen identiteit');
  v.blokken.taken.taken[0].id = 'a-b';
  assert.notEqual(refs(v)[0].id, a[0].id, 'normalisatie veroorzaakt geen botsing');
});

test('zakelijke formatter levert echte refs zonder persoonlijke volgorde of attention te lezen', () => {
  const v = view();
  v.context = require('../server/kern/experience/contexts').werkruimteBeschrijving({ crypto,
    key: 'user-42', workspace: v.werkruimte, member: { id: 'L1' }, rights: ['project'] });
  v.nietGemeten = [];
  let prive = 0;
  const verboden = () => { prive++; throw new Error('Geen persoonlijke bron'); };
  const projecties = require('../server/kern/experience/projections')({ crypto,
    kern: { neiging: { lees: verboden }, kantoorwereld: { werkdag: verboden } },
    contexten: { kies: verboden }, attention: { uit: verboden },
    manifesten: require('../server/kern/experience/manifesten') });
  const a = projecties.projecteer({ key: 'user-42', world: 'work', workspaceView: v });
  assert.equal(prive, 0);
  assert.deepEqual(a.objects.map(o => o.ref), refs(v));
  assert.ok(a.objects.every(o => o.deepLink.startsWith('/apps/werk.html?werkruimte=W1#dossier=')));
  assert.equal(a.ordering.personal, false);
  assert.deepEqual(a.attention, []);
  v.blokken.taken.taken[0].titel = 'Gewijzigde taak';
  const b = projecties.projecteer({ key: 'user-42', world: 'work', workspaceView: v });
  assert.deepEqual(a.objects[0].ref, b.objects[0].ref);
  assert.notEqual(a.snapshotHash, b.snapshotHash);
});
test('persoonlijke, ontbrekende en ongeclassificeerde bronnen leveren geen zakelijke refs', () => {
  const v = view();
  v.bronContext.taken = 'persoonlijk'; delete v.bronContext.projecten;
  v.bronContext.klanten = 'onbekend';
  assert.deepEqual(refs(v).map(r => r.type), ['kennisartikel']);
  v.beeld = 'persoonlijk'; assert.deepEqual(refs(v), []);
  assert.deepEqual(items(null, crypto), []);
});
test('de projectie verzint geen object-id, details of status en encodeert de domeinlink', () => {
  const v = view();
  v.blokken.taken.taken.push({ titel: 'Zonder identiteit' }, null, { id: 123 },
    { id: 'A/B', titel: 'Dubbele rij' });
  v.blokken.taken.taken[0].omschrijving = 'Niet overnemen';
  const voor = JSON.stringify(v), uit = items(v, crypto);
  assert.equal(uit.length, 4);
  assert.equal(uit[0].status, '');
  assert.equal(uit[2].status, 'nieuw');
  assert.equal(uit[0].link, '/apps/werk.html?werkruimte=W1#dossier=taak:A%2FB');
  assert.doesNotMatch(JSON.stringify(uit), /Niet overnemen|Zonder identiteit/);
  assert.equal(JSON.stringify(v), voor, 'bron blijft ongemoeid');
});
