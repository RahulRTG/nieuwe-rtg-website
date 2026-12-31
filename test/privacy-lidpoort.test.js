/* De gedeelde ledenpoort wacht op duurzame audit. Sessieverlies, andere
   identiteit of een gesloten functie tijdens die wacht mogen de domeinactie
   niet bereiken. Een ongewijzigd recht blijft bruikbaar. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const spoor = require('../server/opzet/kritiekspoor');
const maak = require('../server/opzet/lid-auth');
function fixture(tier = 'rtg') {
  const begonnen = Promise.withResolvers(), hervat = Promise.withResolvers(), klaar = Promise.withResolvers();
  let huidig = { key:'lid-A', tier, account:{ id:1, codename:'Valk' } }, gesloten = false, rust = null;
  spoor.haak({ handelingsspoor:{ noteer() {} }, vastleggen:async werk => {
    werk(); begonnen.resolve(); await hervat.promise; return null;
  } });
  const auth = maak({ DEMO:false, PERSONAS:{}, resolveSession:() => huidig,
    sociaalDicht:() => rust, lidBoardUit:() => gesloten, lidPadFunctie:() => 'privacy', contractStandVoor:() => null,
    bezitsbewijs:{ zwaarPad:() => false }, dirTouch() {} });
  const req = { path:'/api/privacy/inzage', method:'POST', get:n => n === 'authorization' ? 'Bearer proef' : '' };
  const res = { statusCode:200, set() {}, append() {}, status(n) { this.statusCode = n; return this; },
    json(body) { klaar.resolve({ status:this.statusCode, body, bereikt:false }); } };
  auth(req, res, () => klaar.resolve({ bereikt:true }));
  return { begonnen:begonnen.promise, hervat:() => hervat.resolve(), klaar:klaar.promise,
    intrek:() => { huidig = null; }, wissel:() => { huidig.account.id = 2; },
    sluit:() => { gesloten = true; }, rust:() => { rust = { error: 'Sociale rust.' }; }, storing:() => { huidig = undefined; } };
}
for (const actie of ['intrek', 'wissel', 'sluit', 'storing', 'rust']) test('geen domeinactie na ' + actie + ' tijdens audit', { timeout:3000 }, async () => {
  const f = fixture(); await f.begonnen; f[actie](); f.hervat();
  const r = await f.klaar;
  assert.equal(r.bereikt, false); assert.equal(r.status, 401);
});
test('actueel recht bereikt de domeinactie na duurzame audit', { timeout:3000 }, async () => {
  const f = fixture(); await f.begonnen; f.hervat(); assert.equal((await f.klaar).bereikt, true);
});
test('een gratis account behoudt dezelfde identiteitsgrens', { timeout:3000 }, async () => {
  const f = fixture('guest'); await f.begonnen; f.wissel(); f.hervat();
  assert.equal((await f.klaar).status, 401);
});
