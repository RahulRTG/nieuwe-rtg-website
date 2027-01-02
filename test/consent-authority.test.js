/* Real consent projection and delegation; synthetic owners expose controlled waits. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maakConsent = require('../server/kern/consent');
const { maakRelaties } = require('../server/kern/consent-relaties');
function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }
function wachtOpDelegatie(entered, pending) {
  return Promise.race([entered.promise, pending.then(result => {
    assert.fail('De handeling eindigde vóór de verwachte delegatie: ' + JSON.stringify(result));
  })]);
}
function fixture(stage) {
  const entered = deferred(), resume = deferred();
  const source = { first: true, second: true }, calls = [];
  let valid = true;
  const empty = () => ({});
  const kern = { naamlaag: { delen: { uitvoer: () => [] } }, careOverzicht: empty, vastleggingenVan: empty, paspoortLid: { paspoortMijn: () => [] },
    locMijn: empty, zorgVan: empty, metierBewijs: { mijnToestemmingen: empty }, commercieelStand: empty,
    wachtlijstVan: empty, toestellenVan: empty, reispolis: { koppelingen: () => [] },
    rtgid: {
      inzage: () => ({ sessies: [{ dienst: 'party' }], machtigingen: [{ id: 'second', ik: 'geef', naar: 'party' }] }),
      intrek: async () => { calls.push('first'); if (stage === 'owner') { entered.resolve(); await resume.promise; }
        source.first = false; return { ok: true }; },
      machtigIntrek: () => { calls.push('second'); source.second = false; return { ok: true }; }
    }, bestanden: { drop: { execute: async () => {
      if (stage === 'projection') { entered.resolve(); await resume.promise; }
      return { ok: true, items: [] };
    } } } };
  const consent = maakConsent({ kern }), relations = maakRelaties(consent);
  return { kern, consent, relations, source, calls, entered, resume, revoke: () => { valid = false; },
    context: { authority: () => valid, sessionBinding: 'synthetic-session' } };
}
test('revocation while the first owner waits stops the second owner and preserves the completed partial effect', async () => {
  const f = fixture('owner');
  const pending = f.relations.relatieSluit('owner', 'party', f.context);
  await wachtOpDelegatie(f.entered, pending); f.revoke(); f.resume.resolve();
  const result = await pending;
  assert.deepEqual(f.calls, ['first']);
  assert.deepEqual(f.source, { first: false, second: true });
  assert.equal(result.status, 401); assert.equal(result.ok, false);
  assert.equal(result.gesloten, 1); assert.equal(result.mislukt, 1);
  assert.equal(result.gedaan[0].gelukt, true); assert.equal(result.gedaan[1].gelukt, false);
});
test('revocation during the initial Drop projection prevents every legacy mutator', async () => {
  const f = fixture('projection');
  const pending = f.relations.relatieSluit('owner', 'party', f.context);
  await wachtOpDelegatie(f.entered, pending); f.revoke(); f.resume.resolve();
  const result = await pending;
  assert.deepEqual(f.calls, []); assert.deepEqual(f.source, { first: true, second: true });
  assert.equal(result.status, 401);
});
for (const [name, context] of [ ['missing authority', {}], ['null context', null],
  ['nonfunction authority', { authority: true }], ['throwing authority', { authority() { throw Error('unavailable'); } }],
  ['nonboolean authority', { authority: () => 1 }], ['revoked authority', { authority: () => false }] ]) {
  test('context-bound direct and relationship revocation deny ' + name, async () => {
    const f = fixture();
    assert.equal((await f.consent.consentIntrek('owner', { laag: 'rtgid-machtiging', id: 'second' }, context)).status, 401);
    assert.equal((await f.relations.relatieSluit('owner', 'party', context)).status, 401);
    assert.deepEqual(f.calls, []); assert.equal(f.source.second, true);
  });
}
test('the existing internal contextless delegation stays explicit and synchronous', () => {
  const f = fixture();
  assert.equal(f.consent.consentIntrek('owner', { laag: 'rtgid-machtiging', id: 'second' }).ok, true);
  assert.deepEqual(f.calls, ['second']); assert.equal(f.source.second, false);
});

for (const storing of ['ontbreekt', 'werpt']) test('een ' + storing + ' sociale naambron blokkeert relatieafsluiting voor alle eigenaren', async () => {
  const f = fixture();
  if (storing === 'ontbreekt') delete f.kern.naamlaag;
  else f.kern.naamlaag.delen.uitvoer = () => { throw Error('naambron niet beschikbaar'); };
  const result = await f.relations.relatieSluit('owner', 'party', f.context);
  assert.equal(result.status, 503);
  assert.notEqual(result.ok, true);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.source, { first: true, second: true });
});

test('gebonden actuele context sluit blijvend bij intrekking tijdens herlezing', async () => {
  const { bindContext } = maakConsent;
  const binnen = deferred(), vrij = deferred(); let lokaal = true;
  const authority = () => lokaal;
  authority.ververs = async () => { binnen.resolve(); await vrij.promise; return true; };
  const wacht = bindContext({ authority });
  const bezig = wacht.actueel(); await binnen.promise;
  lokaal = false; vrij.resolve();
  assert.equal(await bezig, false);
  lokaal = true;
  assert.equal(await wacht.actueel(), false, 'een latere geldige lezing heropent deze aanvraag niet');
});

test('gebonden actuele context bewaart functie-identiteit tijdens de herlezing', async () => {
  const { bindContext } = maakConsent;
  for (const veld of ['authority', 'ververs']) {
    const binnen = deferred(), vrij = deferred();
    const authority = () => true;
    authority.ververs = async () => { binnen.resolve(); await vrij.promise; return true; };
    const context = { authority }, wacht = bindContext(context);
    const bezig = wacht.actueel(); await binnen.promise;
    if (veld === 'authority') context.authority = () => true;
    else authority.ververs = async () => true;
    vrij.resolve(); assert.equal(await bezig, false, veld);
  }
});
