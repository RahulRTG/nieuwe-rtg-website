'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakMeldingenLezer } = require('../server/opzet/meldingenlezen');
const { maakSse } = require('../server/kern/sse');
const projecteer = require('../server/opzet/meldingsprojectie');
const geheim = scope => ({ id: 'a1234567', read: false, at: '2026-01-03T11:00:00Z', scope,
  title: 'PRIVE-TITEL', body: 'PRIVE-INHOUD', soort: 'PRIVE-SOORT', url: '/PRIVE-LINK',
  link: '/apps/app.html#PRIVE-LINK', tag: 'PRIVE-TAG', extra: { tekst: 'PRIVE-EXTRA' } });
function veilig(n, scope) {
  assert.equal(n.scope, scope);
  assert.doesNotMatch(JSON.stringify(n), /PRIVE-/);
  assert.equal(n.id, 'a1234567'); assert.equal(n.read, false);
  assert.equal(n.at, '2026-01-03T11:00:00Z');
  /* `link` kwam er op 30 december 2026 bij (lib/meldingsdoel.js). Hij volgt uit de scope
     die hier al stond, en is voor elke melding van die scope dezelfde vaste tekst; de
     url en andere velden van het oude record komen er nog steeds niet doorheen. */
  assert.equal(n.link, { care: '/apps/app.html#tab=zorg', fluister: '/apps/app.html#tab=ai' }[scope]);
  const velden = ['at', 'body', 'icon', 'id', 'read', 'scope', 'title'];
  if (scope === 'care' || scope === 'fluister') velden.push('link');
  assert.deepEqual(Object.keys(n).sort(), velden.sort());
}
function stroom() {
  const s = maakSse({ bus: { subscribe() {} } }); const writes = [];
  const res = { write: v => writes.push(v) };
  return { s, res, writes, data: () => JSON.parse(writes.at(-1).match(/data: (.*)\n/)[1]) };
}
for (const scope of ['care', 'fluister', 'identiteit']) {
  test(scope + ': historische leesprojectie bewaart uitsluitend bezorgmetadata', () => {
    const n = geheim(scope), voor = structuredClone(n);
    const lees = maakMeldingenLezer(k => k === 'user-17' ? [n] : []);
    veilig(lees.meldingenVan({ key: 'user-17', tier: 'rtg' })[0], scope);
    assert.deepEqual(n, voor, 'lezen is geen opslagmigratie');
    assert.deepEqual(lees.meldingenVan({ key: 'user-18', tier: 'rtg' }), []);
  });
  test(scope + ': demo zonder dubbele bak krijgt dezelfde minimale leesprojectie', () => {
    const lees = maakMeldingenLezer(() => [geheim(scope)]);
    veilig(lees.meldingenVan({ key: 'rtg', tier: 'rtg' })[0], scope);
  });
  test(scope + ': oude buffer wordt bij replay opnieuw geprojecteerd', () => {
    const x = stroom();
    x.s.sseBuffer.set('user-17', [{ id: 2, event: 'notify', data: geheim(scope), at: Date.now() }]);
    x.s.speelOpnieuw(x.res, 'user-18', 1); assert.equal(x.writes.length, 0);
    x.s.speelOpnieuw(x.res, 'user-17', 1); veilig(x.data(), scope);
  });
  test(scope + ': inkomend event wordt voor opslag in realtimebuffer beperkt', () => {
    const x = stroom();
    x.s.leverSse({ doel: 'key', match: 'user-17', id: 2, event: 'notify', data: geheim(scope) });
    veilig(x.s.sseBuffer.get('user-17')[0].data, scope);
  });
  test(scope + ': hello en veiligheidskanaal tonen geen oude meldingtekst', () => {
    const x = stroom(); x.s.sseSend(x.res, 'hello', { unread: [geheim(scope)] });
    veilig(x.data().unread[0], scope);
    x.s.sseSend(x.res, 'veilig', geheim(scope)); veilig(x.data(), scope);
  });
  test(scope + ': pushadapter begrenst ook eerder aangeleverde inhoud', () => {
    const payloads = [];
    const p = require('../server/opzet/push')({ webpush: { sendNotification(sub, payload) { payloads.push(JSON.parse(payload)); return Promise.resolve(); } },
      gebruikers: { lees: () => [{}] }, passen: { lees: () => [{}] } });
    p.sendPush('user-17', geheim(scope)); p.sendPushToUser('17', geheim(scope));
    assert.equal(payloads.length, 2);
    for (const payload of payloads) assert.doesNotMatch(JSON.stringify(payload), /PRIVE-/);
  });
}
test('andere domeinen, sortering en afvinken blijven behouden', () => {
  const own = [{ id: 'oud', scope: 'orders', body: 'Poort 2', at: '2026-01-01', read: false }];
  const broadcast = [{ id: 'nieuw', broadcast: true, scope: 'nieuws', body: 'Nieuws', at: '2026-01-04', read: false }];
  const lees = maakMeldingenLezer(k => k === 'user-17' ? own : broadcast);
  // een bestelling leidt naar de bestellingen; de inhoud blijft wat hij was
  assert.deepEqual(lees.meldingenVan({ key: 'user-17', tier: 'rtg' }), [broadcast[0], { ...own[0], link: '/apps/app.html#tab=terplaatse' }]);
  lees.markeerGelezen('user-17'); assert.equal(own[0].read, true); assert.equal(broadcast[0].read, false);
  const x = stroom(); x.s.sseSend(x.res, 'dm', { scope: 'care', body: 'Eigen chat' });
  assert.deepEqual(x.data(), { scope: 'care', body: 'Eigen chat' });
});
test('nieuwe fluisterprojectie beperkt willekeurige velden vóór beide schrijvers', () => {
  const n = geheim('fluister'), voor = structuredClone(n), out = projecteer(n);
  assert.doesNotMatch(JSON.stringify(out), /PRIVE-/);
  assert.deepEqual(Object.keys(out).sort(), ['body', 'icon', 'scope', 'title']);
  assert.deepEqual(n, voor);
});
for (const naam of ['meldingen', 'meldaan']) test(naam + ': nieuwe persoonlijke tekst wordt vóór opslag en bezorging beperkt', () => {
  const db = { data: { notifications: {}, meldingVoorkeur: {}, pushSubs: {}, pushSubsUser: {} } };
  const uit = [];
  const deps = { db, save() {}, crypto: require('node:crypto'), DEMO: false, kern: {},
    bus: { publish(k, m) { uit.push(m.data); } }, sseToCustomer(k, e, m) { uit.push(m); },
    sendPush(k, m) { uit.push(m); }, sendPushToUser(k, m) { uit.push(m); } };
  const api = require('../server/opzet/' + naam)(deps);
  (api.notify || api.meldLid)('user-17', geheim('fluister'));
  assert.equal(db.data.notifications['user-17'].length, 1);
  for (const n of [db.data.notifications['user-17'][0], ...uit]) assert.doesNotMatch(JSON.stringify(n), /PRIVE-/);
  assert.ok(uit.length > 0);
});
test('herinnering uit een weetje blijft persoonlijk raadpleegbaar maar krijgt een minimale melding', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-01-02T11:00:00Z') });
  const db = { data: { suppliers: [], fluister: {}, notifications: {}, meldingVoorkeur: {}, pushSubs: {}, pushSubsUser: {} }, writable: true };
  const uit = [];
  const { notify } = require('../server/opzet/meldingen')({ db, save() {}, crypto: require('node:crypto'), DEMO: false,
    bus: { publish(k, m) { uit.push(m.data); } } });
  const k = require('../server/kern/fluister')({ db, save() {}, notify, acties: {}, schoon: (v, n) => String(v).slice(0, n) });
  k.fluisterOnthoud('user-17', 'PRIVE-AFSPRAAK op 3 januari');
  assert.ok(k.fluisterSeintjes('user-17').some(s => s.tekst.includes('PRIVE-AFSPRAAK')));
  assert.equal(k.fluisterPush('user-17').gepusht, 1);
  assert.equal(uit.length, 1); assert.doesNotMatch(JSON.stringify(uit), /PRIVE-/);
  assert.equal(k.fluisterPush('user-17').gepusht, 0, 'dedupe werkt vóór wissen');
  k.fluisterVergeet('user-17', 'alles');
  assert.equal(k.fluisterPush('user-17').gepusht, 0, 'geen oud weetje opnieuw melden na wissen');
});
for (const scope of ['care', 'fluister', 'identiteit']) test(scope + ': persoonlijke melding kan nooit een pas-broadcast worden', () => {
  const db = { data: { notifications: {}, meldingVoorkeur: {}, pushSubs: {}, pushSubsUser: {} } };
  const uit = [];
  const { notify } = require('../server/opzet/meldingen')({ db, save() {}, crypto: require('node:crypto'), DEMO: false,
    bus: { publish(k, m) { uit.push(m); } } });
  notify('rtg', geheim(scope), { broadcast: true });
  assert.deepEqual(db.data.notifications, {});
  assert.deepEqual(uit, []);
});
