'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const B = require('../server/bedrijf/overdracht-bron');
const beleid = require('../server/bedrijf/rollen-beleid');
function fixture() {
  const dag = '2026-12-27', lid = id => ({ id, naam: id, status: 'actief', rollen: [{ id: 'directie' }] });
  const w = { code: 'WERK', leden: { a: lid('a'), b: lid('b') },
    taken: { t: { id: 't', titel: 'Synthetische taak', wieId: 'a', wie: 'a', kolom: 'te doen', wachtOp: [] } },
    kennis: { k: { id: 'k', titel: 'Instructie', versie: 1, tekst: 'Controleer de afspraak.', geldigTot: '2027-12-31' } } };
  const g = id => ({ w, l: w.leden[id], rechten: beleid.rechtenVan(w.leden[id], dag) });
  let n = 0;
  const m = require('../server/bedrijf/overdracht-mutatie')({ rid: () => 'r' + ++n, dag: () => dag, nu: () => dag + 'T12:00:00Z' });
  const input = handeling => {
    const t = B.taakBeeld(g('b'), w.taken.t, dag);
    return { taakId: t.id, handeling, overdrachtId: t.overdracht?.id, bron: t.bron, versie: t.versie,
      confirmationDigest: t.overdracht?.bevestigingen?.[handeling], akkoord: true, capaciteit: true, getest: true,
      toelichting: 'Samen gecontroleerd.', van: dag, tot: '2027-01-03', naarId: 'b', artikelId: 'k' };
  };
  assert.equal(m.wijzig(g('a'), input('voorstellen')).ok, true);
  return { w, g, m, input };
}
test('a displayed handoff needs its own complete confirmation before changing the assignee', () => {
  const f = fixture(), b = f.input('aannemen'); delete b.confirmationDigest;
  const before = JSON.stringify(f.w);
  assert.equal(f.m.wijzig(f.g('b'), b).status, 428);
  assert.equal(JSON.stringify(f.w), before);
});
test('changes to the offer, workspace or knowledge invalidate the viewed confirmation', () => {
  for (const change of [f => { f.w.taken.t.overdracht.instructie += ' Gewijzigd.'; },
    f => { f.w.taken.t.overdracht.tot = '2027-01-04'; },
    f => { f.w.taken.t.overdracht.vanNaam = 'Andere weergegeven bron'; },
    f => { f.w.taken.t.overdracht.naarNaam = 'Andere weergegeven ontvanger'; },
    f => { f.w.kennis.k.titel = 'Andere getoonde instructie'; },
    f => { f.w.code = 'ANDER'; }]) {
    const f = fixture(), b = f.input('aannemen'); change(f);
    const before = JSON.stringify(f.w);
    assert.equal(f.m.wijzig(f.g('b'), b).status, 409);
    assert.equal(JSON.stringify(f.w), before);
  }
});
test('confirmation is action-bound, survives storage key order and grants no authority', () => {
  const f = fixture(), b = f.input('aannemen');
  assert.match(b.confirmationDigest || '', /^[a-f0-9]{64}$/);
  assert.notEqual(b.confirmationDigest, f.input('intrekken').confirmationDigest);
  f.w.taken.t.overdracht = Object.fromEntries(Object.entries(f.w.taken.t.overdracht).reverse());
  assert.equal(f.input('aannemen').confirmationDigest, b.confirmationDigest);
  assert.equal(f.m.wijzig(f.g('a'), b).status, 403);
  assert.equal(f.m.wijzig(f.g('b'), { ...b, confirmationDigest: f.input('intrekken').confirmationDigest }).status, 409);
  assert.equal(f.m.wijzig(f.g('b'), b).ok, true);
  assert.equal(f.w.taken.t.wieId, 'b');
  const back = f.input('teruggeven');
  assert.notEqual(back.confirmationDigest, b.confirmationDigest);
  assert.equal(f.m.wijzig(f.g('b'), back).ok, true);
  assert.equal(f.w.taken.t.wieId, 'a');
});
