/* Afwijzing vóór uitvoering en onzekere uitkomst ná uitvoering zijn verschillende feiten. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/lib/duurzaam');
for (const beschikbaar of [false, undefined, null]) test('gesloten of onbekende schrijfpoort begint niet: ' + beschikbaar, async () => {
  let bundels = 0, mutaties = 0, saves = 0;
  const v = maak({ store: 'json', schrijfbaar: () => beschikbaar,
    bijeen: async fn => { bundels++; await fn(); }, save: () => { saves++; } });
  const r = await v.antwoord(() => { mutaties++; return { ok: true }; });
  assert.equal(r.status, 503); assert.equal(r.opslagUitkomst, 'niet-uitgevoerd');
  assert.equal(r.ok, undefined); assert.equal(mutaties, 0); assert.equal(saves, 0); assert.equal(bundels, 0);
});
test('beschikbaarheid wordt per opdracht gecontroleerd; herstel voert geen oude opdracht uit', async () => {
  let open = false, uitvoeringen = 0;
  const v = maak({ store: 'json', schrijfbaar: () => open, bijeen: async fn => fn(), save() {} });
  assert.equal((await v.antwoord(() => { uitvoeringen++; })).status, 503);
  open = true; assert.equal(uitvoeringen, 0);
  assert.deepEqual(await v.antwoord(() => { uitvoeringen++; return { ok: true }; }), { ok: true });
  assert.equal(uitvoeringen, 1);
});
for (const zichtbaar of [false, true]) test('commit zonder bevestiging meldt onzekerheid; zichtbaar=' + zichtbaar, async t => {
  const logs = []; t.mock.method(console, 'warn', (...args) => logs.push(args.join(' ')));
  const fout = Object.assign(Error('SYNTHETISCH-GEHEIM-IN-OPSLAGFOUT'), zichtbaar ? { code: 'SNAPSHOT_ONBEVESTIGD', snapshotZichtbaar: true } : {});
  const staat = { waarde: 'voor' };
  const v = maak({ store: 'json', bijeen: async fn => { await fn(); staat.waarde = 'latere-wijziging'; throw fout; }, save() {} });
  const r = await v.antwoord(() => { staat.waarde = 'gewist'; return { ok: true }; });
  assert.equal(r.status, 503); assert.equal(r.opslagUitkomst, 'onzeker'); assert.equal(r.ok, undefined);
  assert.doesNotMatch(r.error, /Dit is niet vastgelegd|probeer het zo nog/);
  assert.equal(staat.waarde, 'latere-wijziging', 'geen blinde rollback over later werk');
  assert.doesNotMatch(JSON.stringify(r) + logs.join(' '), /SYNTHETISCH-GEHEIM/);
  assert.ok(logs.length > 0, 'de fout blijft zichtbaar in logging');
  if (zichtbaar) assert.match(logs.join(' '), /SNAPSHOT_ONBEVESTIGD/);
});
test('eigen weigering blijft haar eigen antwoord, ook als de opslag niet bevestigt', async t => {
  t.mock.method(console, 'warn', () => {});
  const v = maak({ store: 'json', bijeen: async fn => { await fn(); throw Error('commit'); }, save() {} });
  const r = { status: 409, error: 'Selectie gewijzigd' };
  assert.equal(await v.antwoord(() => r), r);
});
test('publieke opslagfout bevat uitsluitend erkende uitkomst, nooit driverdetails', () => {
  const { publiek } = require('../server/lib/opslagfout');
  for (const opslagUitkomst of ['onzeker', 'niet-uitgevoerd']) {
    assert.deepEqual(publiek({ status: 503, error: 'Uitleg', opslagUitkomst, stack: 'PRIVE', cause: 'PRIVE', snapshot: 'PRIVE' }), { error: 'Uitleg', opslagUitkomst });
  }
  assert.deepEqual(publiek({ status: 409, error: 'Weigering', opslagUitkomst: 'onzeker' }), { error: 'Weigering' });
  assert.deepEqual(publiek({ status: 503, error: 'Uitleg', opslagUitkomst: 'PRIVE' }), { error: 'Uitleg' });
});
test('foutcode uit een getter of prototype wordt niet uitgevoerd of gelogd', () => {
  const { logcode } = require('../server/lib/opslagfout');
  const e = Object.create({ code: 'ENOSPC' });
  assert.equal(logcode(e), 'ONBEVESTIGDE_COMMIT');
  Object.defineProperty(e, 'code', { get() { throw Error('mag niet draaien'); } });
  assert.equal(logcode(e), 'ONBEVESTIGDE_COMMIT');
  assert.equal(logcode({ code: 'ENOSPC' }), 'ENOSPC');
  assert.equal(logcode({ code: 'PRIVE' }), 'ONBEVESTIGDE_COMMIT');
});
test('ongeldige schrijfbaar-bedrading wordt niet stil genegeerd', () => {
  assert.throws(() => maak({ schrijfbaar: false, save() {}, bijeen() {} }), /schrijfbaar/);
});
