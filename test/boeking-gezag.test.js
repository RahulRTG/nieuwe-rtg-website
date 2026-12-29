/* Actuele callback uit de echte ledenpoort; gecontroleerde sessie-/boardroom-
   bronnen. Geen echte token-, HTTP-, opslag- of betaalproef. De oorspronkelijke
   identiteit blijft vast wanneer een gedeeld sessieobject tijdens wachten wijzigt. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maakAuth = require('../server/opzet/lid-auth');
const { STATUS } = require('../server/kern/commercie/contract/vorm');
function fixture(extra = {}) {
  const sess = { key: 'user-7', tier: 'rtg', account: { id: 7, codename: 'Lid Zeven' } };
  let current = sess, stuk = false;
  const dicht = new Set(), gelezen = [];
  const req = { path: '/api/fluister', get: () => 'Bearer proef' };
  const auth = maakAuth({ DEMO: false, PERSONAS: { rtg: { codename: 'Demo' } },
    resolveSession: token => { assert.equal(token, 'proef'); if (stuk) throw Error('bron onleesbaar'); return current; },
    lidBoardUit: (key, functie) => { gelezen.push([key, functie]); return dicht.has(functie); },
    lidPadFunctie: pad => pad, contractStandVoor: () => null,
    // De transportcallback wordt onderzocht vóór verdere middleware; geen
    // achtergrondmutatie of echte bewijscontrole in deze afzonderlijke fixture.
    bezitsbewijs: { zwaarPad: () => true, controleer: () => new Promise(() => {}) },
    dirTouch() {}, ...extra });
  auth(req, { status() { return this; }, json() {}, set() {}, append() {} }, () => assert.fail('onverwacht vervolg'));
  return { req, sess, dicht, gelezen, zet: v => { current = v; }, storing: () => { stuk = true; } };
}
test('hercontrole toetst het interne boekingspad en herleest boardroomrecht', () => {
  const f = fixture();
  assert.equal(f.req.lidAuthority('/api/booking/pay'), true);
  f.dicht.add('/api/booking/pay');
  assert.equal(f.req.lidAuthority('/api/booking/pay'), false);
  assert.equal(f.req.lidAuthority('/api/annuleer'), true, 'betalen uit sluit annuleren niet vanzelf');
  assert.equal(f.req.documentAuthority(), true, 'bestaande documenttoets houdt zijn oorspronkelijke route');
  assert.deepEqual(f.gelezen.slice(-4), ['/api/fluister', '/api/annuleer', '/api/fluister', '/api/fluister'].map(p => ['user-7', p]),
    'elke hercontrole leest eerst de oorspronkelijke ingang en dan het gevraagde pad');
  f.dicht.add('/api/fluister');
  assert.equal(f.req.lidAuthority('/api/annuleer'), false, 'ook de oorspronkelijke ingang blijft bevoegd');
});
test('ingetrokken token en onleesbare bron geven geen toestemming', () => {
  const a = fixture(); a.zet(null); assert.equal(a.req.lidAuthority('/api/booking/pay'), false);
  const b = fixture(); b.storing(); assert.equal(b.req.lidAuthority('/api/booking/pay'), false);
});
test('een tijdens wachten geëindigd contract sluit de oorspronkelijke betaalde sessie', () => {
  let stand = { stand: 'LOOPT' };
  const f = fixture({ contractStandVoor: () => stand });
  assert.equal(f.req.lidAuthority('/api/booking/pay'), true);
  stand = { stand: 'GEEINDIGD', status: STATUS.GEEINDIGD };
  assert.equal(f.sess.tier, 'rtg');
  assert.equal(f.req.lidAuthority('/api/booking/pay'), false);
});
test('contractleesfout en expliciet onbekend contract sluiten de betaalde handeling', () => {
  let stuk = false;
  const f = fixture({ contractStandVoor: () => { if (stuk) throw Error('contractbron stuk'); return { stand: 'LOOPT' }; } });
  assert.equal(f.req.lidAuthority('/api/booking/pay'), true);
  stuk = true;
  assert.equal(f.req.lidAuthority('/api/booking/pay'), false);
  let stand = { stand: 'LOOPT' };
  const g = fixture({ contractStandVoor: () => stand });
  stand = { stand: 'ONBEKEND' };
  assert.equal(g.req.lidAuthority('/api/booking/pay'), false);
});
test('ontbrekend contract houdt de bestaande schaduwgrens en gratis toegang krijgt geen betaalregel', () => {
  const f = fixture({ contractStandVoor: () => ({ stand: 'GEEN_CONTRACT' }) });
  assert.equal(f.req.lidAuthority('/api/booking/pay'), true);
  const sess = { key: 'gratis', tier: 'guest', account: { id: 8, codename: 'Gratis' } };
  const g = fixture({ resolveSession: () => sess, contractStandVoor: () => { throw Error('contractbron stuk'); } });
  assert.equal(g.req.lidAuthority('/api/annuleer'), true);
});
for (const [naam, wijzig] of [
  ['sleutel', s => { s.key = 'user-8'; }], ['pas', s => { s.tier = 'business'; }],
  ['account', s => { s.account.id = 8; }], ['codenaam', s => { s.account.codename = 'Ander'; }]
]) test('gedeeld sessieobject wijzigt ' + naam + ': oorspronkelijke identiteit blijft gebonden', () => {
  const f = fixture(); assert.equal(f.req.lidAuthority('/api/booking/pay'), true);
  wijzig(f.sess); assert.equal(f.req.lidAuthority('/api/booking/pay'), false);
});
test('een verse kopie met dezelfde identiteit werkt, bodyvelden en ontbrekend pad geven geen gezag', () => {
  const f = fixture(); f.zet(structuredClone(f.sess));
  f.req.body = { lidAuthority: true, actueel: true, path: '/api/annuleer' };
  assert.equal(f.req.lidAuthority('/api/booking/pay'), true);
  for (const pad of [undefined, null, {}, 'booking/pay']) assert.equal(f.req.lidAuthority(pad), false);
});
test('al bij ingang naar de basislaag teruggezet lid behoudt eigen annulering', () => {
  for (const stand of [{ stand: 'GEEINDIGD', status: STATUS.GEEINDIGD }, { stand: 'ONBEKEND' }]) {
    const f = fixture({ contractStandVoor: () => stand });
    assert.equal(f.req.session.tier, 'guest');
    assert.equal(f.sess.tier, 'rtg', 'oorspronkelijke sessie blijft ongemoeid');
    assert.equal(f.req.lidAuthority('/api/annuleer'), true);
  }
  const f = fixture({ contractStandVoor: () => { throw Error('contractbron stuk'); } });
  assert.equal(f.req.session.tier, 'guest');
  assert.equal(f.req.lidAuthority('/api/annuleer'), true);
});
