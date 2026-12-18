'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function omgeving() {
  const routes = new Map(), u = { id: 'u1', iban: 'NL91ABNA0417164300', waardeCenten: 12000, omschrijving: 'Drukwerk', begunstigde: 'Drukker', door: { lidId: 'indiener' }, goedkeuringen: [{ id: 'k1', lidId: 'betaler', recht: 'geld.goedkeuren' }] };
  const g = { w: { code: 'W', entiteitId: 'E', uitgaven: { u1: u } }, l: { id: 'betaler', naam: 'Betaler' }, rechten: ['geld', 'werkruimte', 'geld.goedkeuren'] };
  let vrij, calls = 0, opgeslagen = null, gesloten = false;
  const bank = new Promise(resolve => { vrij = resolve; });
  const s = { app: { post: (pad, fn) => routes.set(pad, fn) }, crypto, dag: () => '2026-12-16', nu: () => '2026-12-16T12:00:00Z',
    schoon: s => s, log: () => {}, eigenVeld: (b, k) => Object.hasOwn(b, k) ? b[k] : null,
    werkPoort: (_req, res) => { if (!gesloten) return g; res.status(403).json({ error: 'Geen geldrecht', recht: 'geld' }); return null; },
    regelStand: () => ({ mag: true, ontbreekt: [] }), betaalwijze: () => ({ wijze: 'entiteit' }),
    save: () => { opgeslagen = structuredClone(u); }, praktijk: { wijzig: (_g, _soort, _b, doe) => doe() },
    kern: { bijeen: async (fn, o) => { assert.equal(o.duurzaam, true); return fn(); }, entiteitBetaal: async () => { calls++; return bank; } } };
  require('../server/bedrijf/entiteitbetaling')(s); require('../server/bedrijf/uitgave-beoordeling')(s, () => ({}));
  async function roep(pad, b = { id: 'u1' }, req = { body: b }) { let status = 200, body; const res = { set() {}, status(n) { status = n; return this; }, json(b) { body = b; return this; } };
    await routes.get('/api/bedrijf/' + pad)(req, res); return { status, body }; }
  return { roep, u, g, vrij, calls: () => calls, opgeslagen: () => opgeslagen, sluit: () => { gesloten = true; } };
}
test('een gestarte bankbetaling is vastgelegd vóór de externe wachttijd en kan niet als ingetrokken worden voorgesteld', async () => {
  const x = omgeving(), betaling = x.roep('uitgave/betaal'); await new Promise(resolve => setImmediate(resolve));
  assert.equal(x.calls(), 1); assert.equal(x.opgeslagen().betaalGestart.entiteitId, 'E'); assert.equal(x.u.betaald, undefined);
  const gezien = await x.roep('uitgave/beoordeling');
  const intrek = await x.roep('uitgave/goedkeuring/intrekken', { id: 'u1', goedkeuringId: 'k1', versie: gezien.body.versie, reden: 'Te laat', akkoord: true });
  assert.equal(intrek.status, 409); assert.match(intrek.body.error, /al een betaling gestart/); assert.equal(x.u.goedkeuringen[0].vervallen, undefined);
  x.vrij({ ok: true, boeking: { id: 'bank-1' } }); const r = await betaling;
  assert.equal(r.status, 200); assert.equal(r.body.uitgave.betaald.kenmerk, 'bank-1');
  assert.deepEqual((await x.roep('uitgave/betaal')).body, r.body); assert.equal(x.calls(), 1);
  assert.equal((await x.roep('uitgave/betaal', { id: 'u1', poging: 2 })).status, 409);
  x.sluit(); assert.equal((await x.roep('uitgave/betaal')).status, 403, 'actuele macht staat vóór de betaalbon');
});
test('een onbekende bankuitkomst laat de betaalstart staan en geen betaalnotitie ontstaan', async () => {
  const x = omgeving(), betaling = x.roep('uitgave/betaal'); await new Promise(resolve => setImmediate(resolve));
  x.vrij({ error: 'Uitkomst onbekend', status: 502 }); assert.equal((await betaling).status, 502);
  assert.ok(x.u.betaalGestart); assert.equal(x.u.betaald, undefined);
  x.g.w.entiteitId = 'ANDER'; assert.equal((await x.roep('uitgave/betaal')).status, 409); assert.equal(x.calls(), 1);
});
/* akkoord telt alleen als eigen veld van de invoer bij het intrekken van een
   goedkeuring (bedrijf/uitgave-beoordeling.js). Een akkoord die ERBIJ hangt
   aan Object.prototype, als gewoon veld of als getter, trekt niets in: 400 en
   de goedkeuring staat er nog. Een eigen 'ja' geeft hetzelfde; een eigen true
   trekt haar wel in. */
test('een akkoord die ERBIJ hangt aan Object.prototype trekt geen goedkeuring in', async () => {
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const x = omgeving(), b = { id: 'u1', goedkeuringId: 'k1', versie: (await x.roep('uitgave/beoordeling')).body.versie, reden: 'Te laat' };
    Object.defineProperty(Object.prototype, 'akkoord', { configurable: true, ...vorm });
    let r;
    try { r = await x.roep('uitgave/goedkeuring/intrekken', b); } finally { delete Object.prototype.akkoord; }
    const ja = await x.roep('uitgave/goedkeuring/intrekken', { ...b, akkoord: 'ja' });
    assert.deepEqual([r.status, ja.status, x.u.goedkeuringen[0].vervallen], [400, 400, undefined]);
    assert.equal((await x.roep('uitgave/goedkeuring/intrekken', { ...b, akkoord: true })).status, 200);
    assert.equal(x.u.goedkeuringen[0].vervallen.reden, 'Te laat');
  }
});
/* Een body die ERBIJ hangt aan Object.prototype, als gewoon veld of als
   getter, met een eigen akkoord: true, bij een verzoek zonder eigen body: de
   route uitgave/goedkeuring/intrekken (bedrijf/uitgave-beoordeling.js) trekt
   niets in (404) en de goedkeuring staat er nog. De poort vindt de uitgave
   dan nog wel via die body (req.body?.id); de invoer van de intrekking komt
   alleen uit een eigen body. Dezelfde body als eigen veld trekt haar wel in. */
test('een body die ERBIJ hangt aan Object.prototype trekt via de route geen goedkeuring in', async () => {
  for (const vorm of [v => ({ value: v, writable: true, enumerable: true }), v => ({ get: () => v })]) {
    const x = omgeving(), b = { id: 'u1', goedkeuringId: 'k1', versie: (await x.roep('uitgave/beoordeling')).body.versie, reden: 'Te laat', akkoord: true };
    Object.defineProperty(Object.prototype, 'body', { configurable: true, ...vorm(b) });
    let r;
    try { r = await x.roep('uitgave/goedkeuring/intrekken', undefined, {}); } finally { delete Object.prototype.body; }
    assert.deepEqual([r.status, x.u.goedkeuringen[0].vervallen], [404, undefined]);
    assert.equal((await x.roep('uitgave/goedkeuring/intrekken', b)).status, 200);
    assert.equal(x.u.goedkeuringen[0].vervallen.reden, 'Te laat');
  }
});
