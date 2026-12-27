'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const id = '1c2b93a8-8087-4a80-8c30-6f6b9f4dc507';
const maak = (...a) => require('../server/kern/fluister/wisherstel')(...a);
function fixture(extra = {}) {
  const waarden = { fluister: { 'user-17': { wisOntvangst: id, weetjes: [{ tekst: 'LATER' }] } }, notifications: { 'user-17': [{ body: 'LATER' }] } };
  let calls = 0;
  const controleer = maak({ store: 'json', bewerkCollectie: async (type, fn, opties) => {
    calls++; assert.deepEqual(type, { fluister: 'kaart', notifications: 'kaart' });
    assert.equal(opties.duurzaam, true); fn(waarden); }, ...extra });
  return { waarden, controleer, calls: () => calls };
}
test('ontvangst bevestigt de huidige toestand zonder later geheugen of meldingen te wissen', async () => {
  const f = fixture(), voor = JSON.stringify(f.waarden);
  assert.deepEqual(await f.controleer('user-17', id), { ok: true, herbevestigd: true });
  assert.equal(JSON.stringify(f.waarden), voor); assert.equal(f.calls(), 1);
});
test('andere eigenaar en vervangen ontvangst worden geweigerd', async () => {
  const f = fixture(), voor = JSON.stringify(f.waarden);
  assert.equal((await f.controleer('user-18', id)).status, 409);
  f.waarden.fluister['user-17'].wisOntvangst = '2c2b93a8-8087-4a80-8c30-6f6b9f4dc507';
  assert.equal((await f.controleer('user-17', id)).status, 409);
  assert.equal(JSON.stringify(f.waarden).replace('2c2b93a8', '1c2b93a8'), voor);
});
test('ongeldige referenties komen niet bij de opslag', async () => {
  const f = fixture();
  for (const v of [undefined, null, {}, '', 'synthetische-inhoud', id + 'x'])
    assert.equal((await f.controleer('user-17', v)).status, 400);
  assert.equal(f.calls(), 0);
});
test('antwoord wacht op commit; ontbrekende callback of fout geeft geen succes', async () => {
  let vrij, klaar = false;
  const f = fixture({ bewerkCollectie: async (t, fn) => { fn({ fluister: { 'user-17': { wisOntvangst: id } } }); await new Promise(r => { vrij = r; }); } });
  const p = f.controleer('user-17', id).then(r => { klaar = true; return r; });
  await Promise.resolve(); assert.equal(klaar, false); vrij(); assert.equal((await p).ok, true);
  for (const bewerkCollectie of [async () => {}, async (t, fn) => { fn({ fluister: { 'user-17': { wisOntvangst: id } } }); throw Error('SYNTHETISCH-PRIVE'); }]) {
    const r = await fixture({ bewerkCollectie }).controleer('user-17', id);
    assert.equal(r.status, 503); assert.equal(r.ok, undefined); assert.doesNotMatch(JSON.stringify(r), /SYNTHETISCH-PRIVE/);
  }
});
test('niet gekwalificeerde opslag wordt geweigerd vóór gebruik', async () => {
  const f = fixture({ store: 'postgres' });
  assert.equal((await f.controleer('user-17', id)).status, 503); assert.equal(f.calls(), 0);
});
test('publieke foutprojectie geeft alleen geldige ontvangst bij onzekere uitkomst', () => {
  const { publiek } = require('../server/lib/opslagfout');
  const r = { status: 503, error: 'Onbevestigd', opslagUitkomst: 'onzeker', wisOntvangst: id, stack: 'PRIVE' };
  assert.equal(publiek(r).wisOntvangst, id); assert.equal(publiek(r).stack, undefined);
  for (const extra of [{ status: 409 }, { opslagUitkomst: 'niet-uitgevoerd' }, { wisOntvangst: 'PRIVE' }])
    assert.equal(publiek({ ...r, ...extra }).wisOntvangst, undefined);
});
