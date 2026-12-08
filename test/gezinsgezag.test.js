'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function wereld() {
  const g = { code: 'GEZIN', profielen: { ouder: { id: 'ouder', rol: 'ouder' }, gast: { id: 'gast', rol: 'gast' } } };
  const gezinnen = { GEZIN: g }, gctx = {}; let saves = 0;
  const gezag = require('../server/foundation/gezinsgezag')({
    G: () => gezinnen, gctx, save: () => saves++, nu: () => '2026-12-08T00:00:00.000Z',
    eigenVeld: (o, k) => Object.hasOwn(o, k) ? o[k] : undefined,
    gezinVan: (req, res) => req.gezin === 'GEZIN' ? g : (res.status(403).json({ error: 'gezin geweigerd' }), null),
    profielVan: (g, token) => Object.hasOwn(g.profielen, token) ? g.profielen[token] : null,
    tokenUit: req => req.token, isGast: p => p.rol === 'gast'
  });
  let status, body;
  const res = { status(n) { status = n; return this; }, json(v) { body = v; } };
  return { g, gezinnen, gctx, gezag, res, status: () => status, body: () => body, saves: () => saves };
}
test('gezinsdeur weigert onbekend gezin en ontbrekend profiel', () => {
  const w = wereld();
  assert.equal(w.gezag.sessieVan({ gezin: 'vreemd', token: 'ouder' }, w.res), null);
  assert.equal(w.status(), 403);
  assert.equal(w.gezag.sessieVan({ gezin: 'GEZIN', token: 'vreemd' }, w.res), null);
  assert.equal(w.status(), 403);
  assert.match(w.body().error, /Log opnieuw/);
  assert.equal(w.saves(), 0);
});
test('gast heeft een sessie maar geen toegang tot privezaken', () => {
  const w = wereld(), req = { gezin: 'GEZIN', token: 'gast' };
  assert.equal(w.gezag.sessieVan(req, w.res).p, w.g.profielen.gast);
  assert.equal(w.gezag.familieVan(req, w.res), null);
  assert.equal(w.status(), 403);
  assert.equal(w.gezag.familieVan({ ...req, token: 'ouder' }, w.res).p, w.g.profielen.ouder);
});
test('passkey wordt pas aan het opnieuw opgezochte profiel gekoppeld', () => {
  const w = wereld(), sessie = { g: w.g, p: w.g.profielen.ouder };
  const vers = { id: 'ouder', rol: 'ouder' };
  w.g.profielen.ouder = vers;
  assert.equal(w.gezag.koppelPasskey(sessie, 'passkey-id'), true);
  assert.deepEqual(vers.passkey, { userId: 'passkey-id', at: '2026-12-08T00:00:00.000Z' });
  assert.equal(sessie.p.passkey, undefined);
  delete w.g.profielen.ouder;
  assert.equal(w.gezag.koppelPasskey(sessie, 'later'), false);
  delete w.gezinnen.GEZIN;
  assert.equal(w.gezag.koppelPasskey(sessie, 'nog-later'), false);
  assert.equal(w.saves(), 1);
});
test('late passkeymontage blijft dezelfde levende gezinscontext gebruiken', () => {
  const w = wereld(), poort = () => 'poort';
  assert.equal(w.gctx.passkeyVan, undefined);
  w.gezag.setPasskey(poort);
  assert.equal(w.gctx.passkeyVan, poort);
  assert.equal(w.saves(), 0);
});
