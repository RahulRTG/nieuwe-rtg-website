'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');

function stand() {
  const db = { data: {} }, opslag = require('../server/kern/experience/opslag')({ db, save() {}, crypto });
  const contexten = require('../server/kern/experience/contexts')({ kern: {}, crypto });
  const view = require('../server/kern/experience/evidence-view')({ opslag, contexten });
  const g = { w: { code: 'W' }, l: { id: 'L', rtgKey: 'user-42', status: 'actief' }, rechten: ['project'] };
  let nummer = 0;
  function voeg(werk, { key = 'user-42', ruimte = 'W', handeling = 'taak.maak', titel = 'ZAKELIJK-GEHEIM', wereld = 'living' } = {}) {
    let contextId = 'persoonlijk';
    if (werk) contextId = contexten.metWerkruimte(key, { ...g, w: { code: ruimte },
      l: { ...g.l, rtgKey: key } }, c => c.id);
    const id = 'p-' + ++nummer, intent = werk ? 'workos.command.execute' : 'schedule.item.create';
    opslag.previewZet(key, { id, intent, fingerprint: id, createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 300000).toISOString() });
    const uit = opslag.actieAfronden(key, id, 'idem-' + id, id, { intent: { id: intent },
      world: werk ? 'work' : wereld, contextId,
      objectRef: { domain: werk ? 'work' : wereld, type: 'item', id },
      result: werk ? { actiebon: { id: 'bon-' + id, lidId: 'L', handeling, samenvatting: titel } }
        : { item: { titel: 'Persoonlijk diner' } } }, { ok: true, intent });
    assert.equal(uit?.ok, true, 'de opstelling bevat een werkelijk afgeronde bewijsregel');
  }
  const zakelijk = id => contexten.metWerkruimte('user-42', g, () => view.werkruimte('user-42', 100, id));
  return { db, opslag, contexten, view, g, voeg, zakelijk };
}

test('persoonlijke bewijsselectie toont nooit zakelijke inhoud en herschrijft de bronketen niet', () => {
  const s = stand(); s.voeg(false); s.voeg(true); s.voeg(false);
  const voor = JSON.stringify(s.db.data), uit = s.view.persoonlijk('user-42', 100);
  assert.equal(uit.evidence.length, 2); assert.equal(uit.integrity.count, 2);
  assert.equal(uit.integrity.status, 'VERIFIED_FILTERED_VIEW');
  assert.equal(uit.integrity.independentlyVerifiable, false);
  assert.equal(uit.integrity.projectionComplete, false);
  assert.equal(uit.integrity.headHash, undefined);
  assert.equal(JSON.stringify(uit).includes('ZAKELIJK-GEHEIM'), false);
  assert.equal(JSON.stringify(s.db.data), voor);
  assert.equal(s.opslag.bewijsIntegriteitVoor('user-42').count, 3);
  assert.equal(s.opslag.bewijsIntegriteitVoor('user-42').valid, true);
  assert.equal(uit.evidence[1].previousHash, s.opslag.bewijsVoor('user-42')[1].hash,
    'geen nieuwe fictieve keten over de verborgen regel heen');
});

test('filteren gebeurt vóór de limiet, zodat zakelijk bewijs geen persoonlijke regels verdringt', () => {
  const s = stand(); s.voeg(false);
  for (let i = 0; i < 105; i++) s.voeg(true);
  const uit = s.view.persoonlijk('user-42', 1);
  assert.equal(uit.evidence.length, 1); assert.equal(uit.evidence[0].result.item.titel, 'Persoonlijk diner');
  assert.equal(uit.integrity.count, 1);
  assert.equal(s.view.persoonlijk('user-99').integrity.status, 'EMPTY');
});

test('zakelijke inzage begrenst werkruimte, actor, medewerker en actueel handelingrecht', () => {
  const s = stand(); s.voeg(false); s.voeg(true);
  s.voeg(true, { ruimte: 'ANDER', titel: 'ANDER-BEDRIJF' });
  s.voeg(true, { handeling: 'ticket.maak', titel: 'SERVICE-GEHEIM' });
  s.voeg(true, { key: 'user-99', titel: 'ANDERE-ACTOR' });
  const uit = s.zakelijk(); assert.equal(uit.evidence.length, 1);
  assert.equal(uit.scope.kind, 'WORKSPACE'); assert.equal(uit.integrity.independentlyVerifiable, false);
  for (const geheim of ['Persoonlijk diner', 'ANDER-BEDRIJF', 'SERVICE-GEHEIM', 'ANDERE-ACTOR'])
    assert.equal(JSON.stringify(uit).includes(geheim), false);
  s.g.rechten.push('service'); assert.equal(s.zakelijk().evidence.length, 2);
  assert.equal(s.zakelijk('vervalst').status, 403);
  s.g.alleenLezen = true; assert.equal(s.zakelijk().status, 403);
  s.g.alleenLezen = false; s.g.rechten = []; assert.equal(s.zakelijk().status, 403);
  assert.equal(s.view.werkruimte('user-42', 100).status, 403);
});

test('manipulatie van een zakelijk label kan geen inhoud via de persoonlijke selectie lekken', () => {
  const s = stand(); s.voeg(false); s.voeg(true);
  s.db.data.experiencePlatform.evidence[1].intent.id = 'schedule.item.create';
  const uit = s.view.persoonlijk('user-42');
  assert.deepEqual(uit.evidence, []); assert.equal(uit.integrity.valid, false);
  assert.equal(uit.integrity.reason, 'HASH_MISMATCH');
  assert.equal(uit.integrity.failedEvidenceId, undefined);
  assert.equal(JSON.stringify(uit).includes('ZAKELIJK-GEHEIM'), false);
  assert.deepEqual(s.zakelijk().evidence, []);
});

test('zonder zakelijke regels blijft de persoonlijke keten zoals voorheen verifieerbaar', () => {
  const s = stand(); s.voeg(false); s.voeg(false, { wereld: 'work' });
  const uit = s.view.persoonlijk('user-42');
  assert.equal(uit.integrity.status, 'VERIFIED'); assert.equal(uit.integrity.count, 2);
  assert.equal(uit.evidence[1].previousHash, uit.evidence[0].hash);
  assert.equal(uit.integrity.headHash, uit.evidence[1].hash);
});

for (const alles of [false, true])
test('het verdwijnen van ' + (alles ? 'alle regels' : 'de laatste regel') + ' wordt niet als geldige bronselectie getoond', () => {
  const s = stand(); s.voeg(false); s.voeg(true);
  if (alles) s.db.data.experiencePlatform.evidence.length = 0;
  else s.db.data.experiencePlatform.evidence.pop();
  const uit = s.view.persoonlijk('user-42');
  assert.equal(uit.integrity.valid, false); assert.equal(uit.integrity.reason, 'HEAD_MISMATCH');
  assert.deepEqual(uit.evidence, []); assert.deepEqual(s.zakelijk().evidence, []);
});
