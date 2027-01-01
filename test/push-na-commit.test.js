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
    assert.deepEqual(o.verzonden[0].body, { title: 'RTG', body: 'Er staat een nieuw bericht voor u klaar.', icon: '/icon.svg' }); assert.equal(o.live.length, aantalLive);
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
      assert.equal(o.verzonden.length, 1); assert.deepEqual(o.verzonden[0].body, { title: 'RTG', body: 'Er staat een nieuw bericht voor u klaar.', icon: '/icon.svg' });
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
for (const persoonlijk of [true, false]) test((persoonlijk ? 'account' : 'pas') + ': alleen vervallen pushabonnementen van deze ontvanger verdwijnen', async () => {
  const verzameling = persoonlijk ? 'pushSubsUser' : 'pushSubs', ontvanger = persoonlijk ? '7' : 'business';
  const subs = ['goed', '404', '410', '500'].map(endpoint => ({ endpoint }));
  const ander = [{ endpoint: '404' }], data = { [verzameling]: { [ontvanger]: subs, ander } };
  let saves = 0;
  const ontvangen = [];
  const m = require('../server/opzet/meldingen')({ db: { data }, save: () => saves++,
    webpush: { sendNotification(sub, payload) {
      ontvangen.push({ endpoint: sub.endpoint, payload: JSON.parse(payload) });
      return sub.endpoint === 'goed' ? Promise.resolve() : Promise.reject({ statusCode: Number(sub.endpoint) });
    } } });
  const note = { id: 'melding-id', tag: 'persoonlijke-tag', title: 'Kop', body: 'Inhoud' };
  if (persoonlijk) m.sendPushToUser(ontvanger, note); else m.sendPush(ontvanger, note);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(ontvangen.map(x => x.endpoint), ['goed', '404', '410', '500']);
  for (const { payload } of ontvangen) assert.deepEqual(payload,
    { title: 'RTG', body: 'Er staat een nieuw bericht voor u klaar.', icon: '/icon.svg' });
  assert.deepEqual(data[verzameling][ontvanger].map(s => s.endpoint), ['goed', '500']);
  assert.strictEqual(data[verzameling].ander, ander, 'geen opruiming bij een andere ontvanger');
  assert.equal(subs.length, 4, 'de originele lijst blijft intact tijdens de bezorging');
  assert.equal(saves, 2);
});
test('uitgezette scope bewaart en bezorgt geen persoonlijke melding of pasbroadcast', () => {
  const o = omgeving();
  o.raw.meldingVoorkeur = { 'user-7': { chat: false }, rtg: { chat: false } };
  o.meldingen.notify('user-7', { title: 'persoon', scope: 'chat' });
  o.meldingen.notify.broadcast('rtg', { title: 'pas', scope: 'chat' });
  assert.deepEqual(o.raw.notifications, {});
  assert.deepEqual(o.verzonden, []); assert.deepEqual(o.live, []);
});
