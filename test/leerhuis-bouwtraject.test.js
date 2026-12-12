'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../scripts/lib/leerhuiswereld');
function omgeving() {
  const w = W.maakWereld();
  W.richtIn(w, 'RTG-BOUW', 'RTG', { eigenaar: 'lid:1', relaties: {
    'lid:2': { soort: 'EMPLOYEE' }, 'lid:3': { soort: 'EMPLOYEE' }, 'lid:4': { soort: 'PROJECT', manager: 'lid:1' }
  }, bestuur: { 'lid:2': ['CURRICULUM_OWNER'], 'lid:3': ['KNOWLEDGE_OWNER'] } });
  return w;
}
test('bouwtraject laadt herhaalbaar als concept zonder gezag, publicatie of diploma te verzinnen', () => {
  const w = omgeving(), org = 'RTG-BOUW';
  assert.equal(w.lh.startpakketLaden(org, 'lid:4', 'softwarebouwen').status, 403);
  assert.equal(w.lh.startpakketLaden(org, 'lid:2', 'onbekend').status, 400);
  const r = w.lh.startpakketLaden(org, 'lid:2', 'softwarebouwen');
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.gezet.length, 16);
  const aantal = w.lh.spoor(org).length;
  assert.equal(w.lh.startpakketLaden(org, 'lid:2', 'softwarebouwen').gezet.length, 0);
  assert.equal(w.lh.spoor(org).length, aantal);
  const st = w.lh.stand(org);
  assert.equal(Object.keys(st.curricula).length, 3);
  assert.ok(Object.values(st.curricula).every(c => c.stand === 'DRAFT'));
  assert.deepEqual(Object.keys(st.trainers), []); assert.deepEqual(Object.keys(st.certificaten), []);
  assert.ok(st.rollen['bouw-rol-instroom'].vaardigheden.includes('bouw-bouwen'));
  assert.ok(st.rollen['bouw-rol-ervaren'].vaardigheden.includes('bouw-architectuur'));
  w.doe(org, 'curriculumStand', { id: 'bouw-basis', naar: 'REVIEW' }, 'lid:2');
  assert.equal(w.probeer(org, 'curriculumStand', { id: 'bouw-basis', naar: 'ACTIVE' }, 'lid:2').status, 409);
});
test('activeren vraagt echte bron en andere kenniseigenaar; eigen leerpad krijgt eigen missies zonder automatisch bewijs', () => {
  const w = omgeving(), org = 'RTG-BOUW';
  w.lh.startpakketLaden(org, 'lid:2', 'softwarebouwen');
  for (const id of Object.keys(w.lh.stand(org).kennis)) {
    w.doe(org, 'kennisStand', { id, versie: 1, naar: 'REVIEW' }, 'lid:2');
    assert.equal(w.probeer(org, 'kennisStand', { id, versie: 1, naar: 'ACTIVE' }, 'lid:3').status, 409);
    w.doe(org, 'kennisStand', { id, versie: 1, naar: 'ACTIVE', bron: 'RTG proefcurriculum met gecontroleerde leerdoelen' }, 'lid:3');
  }
  for (const id of Object.keys(w.lh.stand(org).curricula)) {
    w.doe(org, 'curriculumStand', { id, naar: 'REVIEW' }, 'lid:2');
    w.doe(org, 'curriculumStand', { id, naar: 'ACTIVE' }, 'lid:2');
  }
  w.doe(org, 'rolToewijzen', { persoon: 'lid:4', rol: 'bouw-rol-instroom' }, 'lid:1');
  w.doe(org, 'startplanMaak', { persoon: 'lid:4', rol: 'bouw-rol-instroom' }, 'lid:1');
  const mijn = w.lh.lees.mijn(org, 'lid:4');
  assert.equal(mijn.BOUWTRAJECT.missies.length, 9);
  assert.ok(mijn.BOUWTRAJECT.missies.every(m => m.pad !== 'bouw-verdieping'));
  assert.equal(mijn.BOUWTRAJECT.dag.length, 5);
  assert.equal(w.lh.lees.mijn(org, 'lid:3').BOUWTRAJECT, undefined);
  assert.deepEqual(Object.keys(w.lh.stand(org).bewijs), []);
});
