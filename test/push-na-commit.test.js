/* Projectiegrens voor alle publieke pushingangen en beide commitcontexten.
   De echte PostgreSQL- en wireproef staat in kyc-berichten.pg.test.js. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), context = require('../server/db/verzoekcontext');
function omgeving() {
  const raw = { notifications: {}, meldingVoorkeur: {},
    pushSubs: { rtg: [{ endpoint: 'tier' }] }, pushSubsUser: { 7: [{ endpoint: 'persoon' }] } };
  const db = { get data() { return context.dataVoor(raw); } }, verzonden = [], live = [];
  const bus = require('../server/bus').maakBus(); bus.subscribe('sse', m => live.push(m));
  const meldingen = require('../server/opzet/meldingen')({ DEMO: false, db, crypto, bus,
    save: () => context.noteerSave(), webpush: { sendNotification(sub, tekst) {
      verzonden.push({ endpoint: sub.endpoint, body: JSON.parse(tekst) }); return Promise.resolve();
    } } });
  return { meldingen, verzonden, live, raw };
}
const routes = [
  ['persoonlijke melding', (m, n) => m.notify('user-7', n), 'persoon', 1],
  ['bewuste pasmelding', (m, n) => m.notify.broadcast('rtg', n), 'tier', 1],
  ['directe accountpush', (m, n) => m.sendPushToUser(7, n), 'persoon', 0],
  ['directe paspush', (m, n) => m.sendPush('rtg', n), 'tier', 0]
];
for (const [naam, doe, endpoint, aantalLive] of routes) {
  test(naam + ': pas na requestcommit, niets na rollback', () => {
    const o = omgeving(), mis = context.nieuw();
    context.voer(mis, () => doe(o.meldingen, { title: 'geweigerd', body: 'niet vast' }));
    assert.deepEqual(o.verzonden, [], 'geen push uit de werkkopie'); assert.deepEqual(o.live, []);
    context.sluit(mis);
    assert.deepEqual(o.verzonden, [], 'rollback geeft niets vrij');
    assert.deepEqual(o.raw.notifications, {});
    const goed = context.nieuw();
    context.voer(goed, () => doe(o.meldingen, { title: 'vast', body: 'opgeslagen' }));
    assert.deepEqual(o.verzonden, []);
    context.voer(goed, () => context.draaiNaCommit(goed)); context.sluit(goed);
    assert.equal(o.verzonden.length, 1); assert.equal(o.verzonden[0].endpoint, endpoint);
    assert.equal(o.verzonden[0].body.title, 'vast'); assert.equal(o.live.length, aantalLive);
    context.draaiNaCommit(goed); assert.equal(o.verzonden.length, 1, 'de vrijgave herhaalt geen effect');
  });
  test(naam + ': achtergrondcommit wacht; annulering bezorgt niets', () => {
    const o = omgeving();
    try {
      context.beginAchtergrond(); doe(o.meldingen, { title: 'verworpen' });
      assert.deepEqual(o.verzonden, []); context.annuleerAchtergrond();
      assert.deepEqual(o.verzonden, []);
      context.beginAchtergrond(); doe(o.meldingen, { title: 'vast' });
      assert.deepEqual(o.verzonden, []); context.voltooiAchtergrond();
      assert.equal(o.verzonden.length, 1); assert.equal(o.verzonden[0].body.title, 'vast');
      assert.equal(o.live.length, aantalLive);
    } finally { context.annuleerAchtergrond(); }
  });
}
test('zonder open commit blijven bestaande persoonlijke push en expliciete broadcast werken', () => {
  const o = omgeving();
  o.meldingen.notify('user-7', { title: 'persoon' });
  o.meldingen.notify.broadcast('rtg', { title: 'pas' });
  assert.deepEqual(o.verzonden.map(x => x.endpoint), ['persoon', 'tier']);
  assert.equal(o.live.length, 2);
});
