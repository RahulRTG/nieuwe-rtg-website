/* An inspection capability cannot enter the generic execution/receipt path. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const make = require('../server/kern/link/cap-in');
function fixture(inspect) {
  const events = [], record = { handeling: 'bestanden.inspectie', opdracht: { intentId: 'synthetic' } };
  const def = { alleenInspectie: true, aanvaarder: ['lid'], inspect,
    doe: () => { events.push('execute'); return { ok: true }; } };
  const api = make({ lees: () => ({ code: 'code' }), bak: { haal: async () => record,
    claim: async () => { events.push('claim'); return record; }, afronden: () => events.push('finish') },
    kaartVan: () => { events.push('stored-card'); return { secret: true }; },
    handelingen: { haal: () => def }, idVan: () => 'recipient', bonSchrijf: () => events.push('receipt'), WEG: 'Unavailable' });
  return { api, events };
}
test('inspection awaits fresh source and omits the generic acceptance path', async () => {
  let release, enter;
  const pending = new Promise(r => { release = r; }), entered = new Promise(r => { enter = r; });
  const f = fixture(async () => { enter(); await pending; return { ok: true, kaart: { wat: 'Fresh' }, vervolg: 'drop.inspectie' }; });
  const result = f.api.capKijk({ soort: 'lid' }, 'code'); await entered;
  assert.deepEqual(f.events, []); release();
  assert.deepEqual(await result, { status: 200, kaart: { wat: 'Fresh' }, mag: false, vervolg: 'drop.inspectie' });
  assert.equal((await f.api.capAanvaard({ soort: 'lid' }, 'code')).status, 403);
  assert.deepEqual(f.events, []);
});
for (const value of [null, {}, { ok: 'true', kaart: { secret: true } }, { status: 404, error: 'Unavailable' }]) {
  test('missing or nonboolean inspection result never exposes a stored card: ' + JSON.stringify(value), async () => {
    const f = fixture(async () => value);
    assert.equal((await f.api.capKijk({ soort: 'lid' }, 'code')).status, 404);
    assert.deepEqual(f.events, []);
  });
}
test('inspection source outage is bounded and does not claim', async () => {
  const f = fixture(async () => { throw Error('private storage detail'); });
  const result = await f.api.capKijk({ soort: 'lid' }, 'code');
  assert.equal(result.status, 503); assert.ok(!JSON.stringify(result).includes('private storage detail'));
  assert.deepEqual(f.events, []);
});
test('registry rejects inspection without a source or with execution semantics', () => {
  const register = require('../server/kern/link/handelingen');
  const def = require('../server/kern/bestanden-drop-link')({ drop: {} });
  assert.throws(() => register().registreer({ ...def, inspect: undefined }), /actuele bronprojectie/);
  assert.throws(() => register().registreer({ ...def, alleenInspectie: false }), /geen uitvoeringsrecht/);
  assert.equal(register().registreer(def), 'bestanden.inspectie');
});
