'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
function omgeving(opties = {}) {
  const db = { data: { suppliers: [], fluister: {}, notifications: {
    'user-17': [{ id: 'a', scope: 'fluister', body: 'SYNTHETISCH-PRIVE' },
      { id: 'b', scope: 'care', body: 'ZORG' }, { id: 'c', scope: 'orders', body: 'BETALING' }],
    'user-18': [{ scope: 'fluister', body: 'ANDERE GEBRUIKER' }],
    rtg: [{ scope: 'nieuws', body: 'ALGEMEEN', broadcast: true }]
  } }, writable: true };
  let bewaard, saves = 0;
  const save = () => { if (opties.saveFout) throw Error('SYNTHETISCHE OPSLAGFOUT'); saves++; bewaard = JSON.stringify(db.data); };
  const { notify } = require('../server/opzet/meldingen')({ db, save, DEMO: false });
  const k = require('../server/kern/fluister')({ db, save, notify: opties.notify || notify, acties: {},
    schoon: (v, n) => typeof v === 'string' ? v.slice(0, n) : '' });
  db.data.fluister['user-17'] = { weetjes: [{ tekst: 'SYNTHETISCH-PRIVE' }], focus: {}, gesprek: [], geseind: {} };
  return { db, k, notify, saves: () => saves, bewaard: () => JSON.parse(bewaard) };
}
for (const ingang of ['alles', 'individueel', 'gesprek']) test('opgeslagen Rahul-kopieën verdwijnen via ' + ingang, async () => {
  const x = omgeving(); const rest = structuredClone(x.db.data.notifications);
  const r = ingang === 'gesprek' ? await metBroncontrole(() => true, () => x.k.fluisterZeg('user-17', 'Testlid', 'vergeet alles'))
    : x.k.fluisterVergeet('user-17', ingang === 'alles' ? 'alles' : 0, x.k.fluisterProfiel('user-17').wisVersie);
  assert.equal(r.ok, true);
  assert.deepEqual(x.bewaard().notifications['user-17'], rest['user-17'].slice(1));
  assert.deepEqual(x.bewaard().notifications['user-18'], rest['user-18']);
  assert.deepEqual(x.bewaard().notifications.rtg, rest.rtg);
  assert.doesNotMatch(JSON.stringify(x.bewaard().fluister['user-17']), /SYNTHETISCH-PRIVE/);
  assert.equal(x.saves(), 1, 'één bestaande save voor geheugen en meldingen samen');
});
test('ongeldige wisopdracht verandert geen melding', () => {
  const x = omgeving(); const voor = structuredClone(x.db.data);
  assert.equal(x.k.fluisterVergeet('user-17', 99).status, 404);
  assert.deepEqual(x.db.data, voor); assert.equal(x.saves(), 0);
});
test('herhaald volledig wissen is idempotent voor de meldingenbak', () => {
  const x = omgeving(); x.k.fluisterVergeet('user-17', 'alles');
  const na = structuredClone(x.db.data.notifications);
  assert.equal(x.k.fluisterVergeet('user-17', 'alles').ok, true);
  assert.deepEqual(x.db.data.notifications, na);
  assert.ok(na['user-17'].every(n => n.scope !== 'fluister'));
});
test('beschadigde meldingenbak weigert vóór geheugenmutatie', () => {
  const x = omgeving(); x.db.data.notifications['user-17'] = { onleesbaar: true };
  const voor = structuredClone(x.db.data);
  assert.equal(x.k.fluisterVergeet('user-17', 'alles').status, 503);
  assert.deepEqual(x.db.data, voor); assert.equal(x.saves(), 0);
});
test('een gekoppelde melder zonder wisfunctie bevestigt geen volledige wisactie', () => {
  const x = omgeving({ notify() {} }); const voor = structuredClone(x.db.data);
  assert.equal(x.k.fluisterVergeet('user-17', 'alles').status, 503);
  assert.deepEqual(x.db.data, voor); assert.equal(x.saves(), 0);
});
test('productie kan geen gedeelde pasbak via geheugenwissen leeghalen', () => {
  const x = omgeving(); x.db.data.notifications.rtg.push({ scope: 'fluister', body: 'GEDEELD' });
  const voor = structuredClone(x.db.data);
  assert.equal(x.k.fluisterVergeet('rtg', 'alles').status, 403);
  assert.deepEqual(x.db.data, voor); assert.equal(x.saves(), 0);
});
test('ontbrekende meldingenbak wordt niet aangemaakt', () => {
  const x = omgeving(); delete x.db.data.notifications;
  assert.equal(x.k.fluisterVergeet('user-17', 'alles').ok, true);
  assert.equal(x.db.data.notifications, undefined);
});
test('geworpen opslagfout levert geen succesantwoord op', () => {
  const x = omgeving({ saveFout: true });
  assert.throws(() => x.k.fluisterVergeet('user-17', 'alles'), /OPSLAGFOUT/);
});
for (const uitkomst of [{ ok: true, weetjes: [] }, { status: 503, error: 'Niet vastgelegd' }]) {
  test('personeelsroute wacht op wisbevestiging: ' + (uitkomst.status || 200), async () => {
    const routes = new Map(), antwoorden = []; let klaar, doel;
    const wachten = new Promise(resolve => { klaar = resolve; });
    require('../server/routes/staff/dienst-fluister')({ app: { post(pad, ...fns) { routes.set(pad, fns.at(-1)); } },
      accounts: {}, supplierAuth() {}, fluister: { fluisterVergeet(key) { doel = key; return wachten; } } });
    const res = { code: 200, status(n) { this.code = n; return this; }, json(v) { antwoorden.push({ code: this.code, v }); } };
    const bezig = routes.get('/api/staff/fluister/vergeet')({ supplier: { code: 'TEST' }, actor: { staffId: '17' }, body: { wat: 'alles', key: 'ander' } }, res);
    assert.equal(antwoorden.length, 0, 'geen antwoord vóór bevestiging');
    assert.equal(doel, 'staff:TEST:17', 'doel komt uit de ingelogde medewerker');
    klaar(uitkomst); await bezig;
    assert.deepEqual(antwoorden, [{ code: uitkomst.status || 200, v: uitkomst.error ? { error: uitkomst.error } : uitkomst }]);
  });
}
