'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakDoelpoort } = require('../server/kern/identiteit/doelpoort');
const { maakRtgid } = require('../server/kern/rtgid');
function fixture() {
  const staat = { koppels: [], sessies: [], machtigingen: [], logs: {} };
  const leden = new Map([[1, { id: 1 }], [2, { id: 2 }]]);
  let leesNaam = 0, stap = async () => ({ ok: true }), zoek = async () => ({ key: 'user-2' });
  const core = maakRtgid({ db: { data: { rtgid: staat } }, save() {}, crypto,
    bewerkCollectie: (naam, werk) => { assert.equal(naam, 'rtgid'); return werk(staat); },
    accounts: { getUserById: id => leden.get(id), getMemberState: () => ({}),
      realNameOf: () => { leesNaam++; return 'Persoonlijke naam'; } },
    schoon: (v, n) => String(v || '').trim().slice(0, n), gidsHaal: key => ({ codename: key }),
    stapOp: (...args) => stap(...args), keyVanCodenaam: (...args) => zoek(...args), passkeysVan: () => 1
  }).rtgid;
  const start = (attributen = ['naam']) => {
    const s = core.start({ dienst: 'Dienst A', attributen, idem: crypto.randomUUID() }, 'dienst');
    const k = core.koppelZoek('user-2', s.code);
    assert.equal(k.status, 200);
    return { token: s.koppelId, koppel: k.koppelId };
  };
  const machtig = async () => {
    const r = await core.machtig('user-1', { dienst: 'Dienst A', dagen: 1, codenaam: 'user-2' });
    assert.equal(r.status, 200); return r.machtiging.id;
  };
  const inlog = async () => {
    const m = await machtig(), s = start();
    assert.equal((await core.bevestig('user-2', s.koppel, m, {})).status, 200);
    return { ...s, m };
  };
  return { core, staat, leden, start, machtig, inlog, gelezen: () => leesNaam,
    stap: f => { stap = f; }, zoek: f => { zoek = f; } };
}
for (const [naam, wijzig] of [
  ['ingetrokken', (f, m) => { m.ingetrokken = true; }],
  ['verlopen', (f, m) => { m.tot = Date.now() - 1; }],
  ['onbekende eindtijd', (f, m) => { delete m.tot; }],
  ['verwijderd', f => { f.staat.machtigingen = []; }],
  ['andere dienst', (f, m) => { m.dienst = 'Dienst B'; }],
  ['andere principaal', (f, m) => { m.vanKey = 'user-2'; }],
  ['andere gemachtigde', (f, m) => { m.naarKey = 'user-1'; }],
  ['verdwenen principaal', f => { f.leden.delete(1); }],
  ['verdwenen gemachtigde', f => { f.leden.delete(2); }],
  ['historische ongebonden sessie', f => { delete f.staat.sessies[0].gemachtigdeKey; }]
]) test('iD uitlevering weigert: ' + naam, async () => {
  const f = fixture(), s = await f.inlog();
  assert.equal(f.core.wie(s.token).status, 200); assert.equal(f.gelezen(), 1);
  wijzig(f, f.staat.machtigingen[0]);
  const r = f.core.wie(s.token);
  assert.equal(r.status, 403); assert.equal(r.attributen, undefined);
  assert.equal(f.gelezen(), 1, 'weigering vóór de kluislezing');
});
test('herverlening opent een oude iD-sessie niet opnieuw', async () => {
  const f = fixture(), s = await f.inlog();
  f.core.machtigIntrek('user-1', s.m);
  await f.machtig();
  assert.equal(f.core.wie(s.token).status, 403); assert.equal(f.gelezen(), 0);
  const nieuw = await f.inlog(); assert.equal(f.core.wie(nieuw.token).status, 200);
});
for (const oorzaak of ['principaal', 'gemachtigde', 'sessie', 'machtiging'])
  test('geen bevestiging na verlies tijdens passkey: ' + oorzaak, async () => {
    const f = fixture(), m = await f.machtig(), s = f.start(); let bevoegd = true;
    f.stap(async () => {
      if (oorzaak === 'principaal') f.leden.delete(1);
      if (oorzaak === 'gemachtigde') f.leden.delete(2);
      if (oorzaak === 'sessie') bevoegd = false;
      if (oorzaak === 'machtiging') f.staat.machtigingen[0].ingetrokken = true;
      return { ok: true };
    });
    const r = await f.core.bevestig('user-2', s.koppel, m, {}, { authority: () => bevoegd });
    assert.ok(r.status >= 400); assert.equal(f.staat.sessies.length, 0);
    assert.equal(f.gelezen(), 0);
  });
for (const oorzaak of ['gever', 'sessie']) test('geen machtiging na verlies tijdens directorylezing: ' + oorzaak, async () => {
  const f = fixture(); let bevoegd = true;
  f.zoek(async () => {
    if (oorzaak === 'gever') f.leden.delete(1); else bevoegd = false;
    return { key: 'user-2' };
  });
  const r = await f.core.machtig('user-1', { dienst: 'Dienst A', dagen: 1, codenaam: 'user-2' }, { authority: () => bevoegd });
  assert.ok(r.status >= 400); assert.equal(f.staat.machtigingen.length, 0);
});


test('pseudoniem is geen credential en ontbrekende binding geeft geen algemene codenaam', async () => {
  const f = fixture(), s = f.start(['pseudoniem']);
  assert.equal((await f.core.bevestig('user-2', s.koppel, null, {})).status, 200);
  const r = f.core.wie(s.token);
  assert.equal(r.status, 200);
  assert.equal(f.core.wie(r.attributen.pseudoniem).status, 403);
  delete f.staat.sessies[0].pseudoniem;
  assert.equal(f.core.wie(s.token).status, 403);
  assert.equal(f.gelezen(), 0);
});

for (const dienst of [undefined, '', '   ', 7]) test('naamdeling weigert een ongebonden iD-dienst: ' + String(dienst), async () => {
  const f = fixture(), s = f.start(['naam']);
  assert.equal((await f.core.bevestig('user-2', s.koppel, null, {})).status, 200);
  f.staat.sessies[0].dienst = dienst;
  const r = f.core.wie(s.token);
  assert.equal(r.status, 403);
  assert.equal(r.attributen, undefined);
  assert.equal(f.gelezen(), 0, 'geen kluislezing zonder concrete dienst');
});

test('RTG-iD-doel vraagt een expliciet positief oordeel van de bestaande bron', () => {
  for (const bron of [undefined, {}, { toegestaan: () => false },
    { toegestaan: () => undefined }, { toegestaan: () => Promise.resolve(true) },
    { toegestaan: () => { throw new Error('bron onbereikbaar'); } }]) {
    const p = maakDoelpoort({ rtgid: bron });
    assert.equal(p.mag('lid-1', 'rtgid-naam', 'naam', {}).mag, false);
    assert.throws(() => p.vereis('lid-1', 'rtgid-naam', ['naam'], {}), { code: 'DOEL_GEWEIGERD' });
  }
  const context = {}, gezien = [];
  const p = maakDoelpoort({ rtgid: { toegestaan: (key, c) => {
    gezien.push([key, c]); return key === 'lid-1' && c === context;
  } } });
  assert.equal(p.vereis('lid-1', 'rtgid-naam', ['naam'], context), true);
  assert.deepEqual(gezien, [['lid-1', context]]);
  assert.equal(p.mag('lid-2', 'rtgid-naam', 'naam', context).mag, false);
  assert.equal(p.mag('lid-1', 'rtgid-naam', 'email', context).mag, false);
});
