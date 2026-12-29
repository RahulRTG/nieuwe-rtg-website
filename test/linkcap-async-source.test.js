/* RTG Link wacht op de asynchrone broncontrole voordat een kaart of claim ontstaat.
   Weigering en bronuitval veroorzaken geen uitvoering, hervatting of ontvangstbon.
   De echte cap-in draait met gecontroleerde opslag- en domeinstubs; geen HTTP- of
   PostgreSQL-kwalificatie. Alleen een expliciete boolean true opent de bronpoort. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maakDeur = require('../server/kern/link/cap-in');
const WEG = 'Deze code is niet beschikbaar.';
const actor = { soort: 'lid', key: 'synthetic-recipient' };
function fixture(nog, tokenResult = { code: 'synthetic-code' }) {
  const events = [];
  const record = { id: 'synthetic-id', handeling: 'proef.inspectie', opdracht: { object: 'synthetic-object' },
    uitgeverId: 'synthetic-owner', uitgeverKey: 'synthetic-owner', invoer: null };
  const def = { aanvaarder: ['lid'], eenmalig: true,
    ...(nog ? { nog: opdracht => { events.push('nog'); assert.equal(opdracht, record.opdracht); return nog(); } } : {}),
    doe: async () => { events.push('doe'); return { ok: true }; } };
  const api = maakDeur({
    lees: () => { events.push('lees'); return tokenResult; },
    bak: {
      haal: async () => { events.push('haal'); return record; },
      claim: async () => { events.push('claim'); return record; },
      afronden: async () => { events.push('afronden'); },
      teruggeven: async () => { events.push('teruggeven'); }
    },
    handelingen: { haal: () => def }, idVan: who => who?.key,
    kaartVan: () => { events.push('kaart'); return { wat: 'Synthetische handeling' }; },
    bonSchrijf: () => events.push('bon'), WEG
  });
  return { events, run: mode => mode === 'kijk' ? api.capKijk(actor, 'synthetic-token') :
    api.capAanvaard(actor, 'synthetic-token', {}) };
}
const effects = events => events.filter(x => ['kaart','claim','doe','afronden','teruggeven','bon'].includes(x));
const invalidSourceResults = [
  ['undefined', undefined], ['null', null], ['zero', 0], ['one', 1],
  ['empty string', ''], ['true string', 'true'], ['false string', 'false'],
  ['empty object', {}], ['error object', { error: 'private source failure' }],
  ['empty array', []], ['boxed true', Object(true)]
];
for (const mode of ['kijk', 'aanvaard']) {
  for (const [label, value] of invalidSourceResults) {
    for (const asynchronous of [false, true]) {
      test('denies nonboolean ' + mode + ' source ' + label + (asynchronous ? ' async' : ' sync'), async () => {
        const f = fixture(() => asynchronous ? Promise.resolve(value) : value);
        const response = await f.run(mode);
        assert.equal(response.status, 404, 'only explicit true may open the source gate');
        assert.equal(response.error, WEG);
        assert.deepEqual(effects(f.events), [], 'invalid source result must not expose, claim or resume');
      });
    }
  }
  for (const outcome of [false, true, 'reject']) {
    test('awaits ' + mode + ' source ' + outcome + ' before card or claim', { timeout: 2000 }, async () => {
      let enter, release;
      const entered = new Promise(resolve => { enter = resolve; });
      const wait = new Promise(resolve => { release = resolve; });
      const f = fixture(async () => { enter(); await wait; if (outcome === 'reject') throw Error('private storage detail'); return outcome; });
      let settled = false;
      const result = f.run(mode).then(r => { settled = true; return r; });
      try {
        await entered;
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(settled, false, 'source decision must settle before response');
        assert.deepEqual(effects(f.events), [], 'pending source must not expose card or claim');
      } finally { release(); }
      const response = await result;
      if (outcome === true) {
        assert.equal(response.status, 200);
        assert.deepEqual(effects(f.events), mode === 'kijk' ? ['kaart'] : ['claim','doe','afronden','bon','bon','kaart']);
      } else {
        assert.equal(response.status, outcome === false ? 404 : 503);
        if (outcome === false) assert.equal(response.error, WEG);
        assert.equal(response.kaart, undefined);
        assert.ok(!JSON.stringify(response).includes('private storage detail'));
        assert.deepEqual(effects(f.events), [], 'denial or outage must not claim, resume, execute or expose card');
      }
    });
  }
  for (const allowed of [false, true]) {
    test('preserves synchronous ' + mode + ' source ' + allowed, async () => {
      const f = fixture(() => allowed), r = await f.run(mode);
      assert.equal(r.status, allowed ? 200 : 404);
      assert.deepEqual(effects(f.events), !allowed ? [] : mode === 'kijk' ? ['kaart'] : ['claim','doe','afronden','bon','bon','kaart']);
    });
  }
  test('synchronous source error is a bounded ' + mode + ' outage', async () => {
    const f = fixture(() => { throw Error('private source failure'); });
    const r = await f.run(mode);
    assert.equal(r.status, 503);
    assert.deepEqual(effects(f.events), []);
    assert.ok(!JSON.stringify(r).includes('private source failure'));
  });
  test('invalid token never calls ' + mode + ' source', async () => {
    const f = fixture(() => true, { fout: 'weg' });
    assert.equal((await f.run(mode)).status, 404);
    assert.deepEqual(f.events, ['lees']);
  });
  test('existing ' + mode + ' definition without source hook still works', async () => {
    const f = fixture();
    assert.equal((await f.run(mode)).status, 200);
    assert.ok(!f.events.includes('nog'));
  });
}

test('existing expired-token resume stays independent of source outage', async () => {
  const f = fixture(() => { throw Error('must not run'); }, { fout: 'weg', code: 'synthetic-code' });
  const response = await f.run('aanvaard');
  assert.equal(response.status, 200);
  assert.deepEqual(f.events, ['lees','claim','doe','afronden','bon','bon','kaart']);
});
