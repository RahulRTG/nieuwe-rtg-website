'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const NU = new Date('2026-01-03T11:00:00Z');
const TEKST = 'SYNTHETISCH-PRIVE mijn behandelafspraak';
function omgeving() {
  const db = { data: { suppliers: [], fluister: {}, notifications: {}, meldingVoorkeur: {},
    pushSubs: { 'user-17': [{ endpoint: 'https://push.invalid/key' }] },
    pushSubsUser: { '17': [{ endpoint: 'https://push.invalid/user' }] }, live: {}, agendas: {} }, writable: true };
  const sse = [], push = [];
  const { notify } = require('../server/opzet/meldingen')({
    DEMO: false, db, crypto, save() {}, bus: { publish(kanaal, bericht) { sse.push({ kanaal, bericht }); } },
    webpush: { sendNotification(sub, payload) { push.push({ sub, payload: JSON.parse(payload) }); return Promise.resolve(); } },
    accounts: {}, eigenaar: {}, sessions: {}, PERSONAS: {}, GIDS_SEED_TIERS: [],
    ensureSupplierDefaults() {}, tokenHash: () => '', nextSseId: () => 'synthetisch'
  });
  const k = require('../server/kern/fluister')({ db, save() {}, notify, acties: {},
    schoon: (v, n) => typeof v === 'string' ? v.slice(0, n) : '' });
  k.sparParkeer('user-17', TEKST, 'SYNTHETISCH-BRON');
  return { db, k, sse, push };
}
function minimaal(n) {
  assert.equal(n.title, 'Rahul');
  assert.match(n.body, /sparren/i);
  assert.doesNotMatch(JSON.stringify(n), /SYNTHETISCH-PRIVE|behandelafspraak|SYNTHETISCH-BRON|thuis|agenda|druk/i);
}
function externePush(n) {
  assert.deepEqual(n, { title: 'RTG', body: 'Er staat een nieuw bericht voor u klaar.', icon: '/icon.svg' });
}
for (const kanaal of ['opslag', 'sse', 'push']) test('sparinhoud verlaat Rahul niet via ' + kanaal, () => {
  const x = omgeving();
  assert.equal(x.k.sparSweepVoor('user-17', NU), 1);
  if (kanaal === 'opslag') {
    assert.equal(x.db.data.notifications['user-17'].length, 1);
    minimaal(x.db.data.notifications['user-17'][0]);
  } else if (kanaal === 'sse') {
    assert.equal(x.sse.length, 1);
    assert.equal(x.sse[0].bericht.doel, 'key');
    assert.equal(x.sse[0].bericht.match, 'user-17');
    minimaal(x.sse[0].bericht.data);
  } else {
    assert.equal(x.push.length, 2, 'beide bestaande push-abonnementdeuren daadwerkelijk aangeroepen');
    x.push.forEach(p => externePush(p.payload));
  }
});
test('verschillende persoonlijke onderwerpen geven dezelfde inhoudsarme projectie', () => {
  const a = omgeving(), b = omgeving();
  b.db.data.fluister['user-17'].spar[0].tekst = 'SYNTHETISCH-ANDER <script>medicatie</script>';
  b.db.data.fluister['user-17'].spar[0].bron = 'SYNTHETISCH-ANDERE-BRON';
  a.k.sparSweepVoor('user-17', NU); b.k.sparSweepVoor('user-17', NU);
  assert.deepEqual(a.push[1].payload, b.push[1].payload);
  assert.deepEqual(Object.keys(a.db.data.notifications['user-17'][0]).sort(), ['at', 'body', 'icon', 'id', 'read', 'scope', 'title']);
});
test('persoonlijke lijst behoudt het onderwerp; andere gebruiker krijgt het niet', () => {
  const x = omgeving(); const voor = x.k.sparLijst('user-17').spar[0];
  x.k.sparSweepVoor('user-17', NU);
  const na = x.k.sparLijst('user-17').spar[0];
  assert.equal(na.tekst, TEKST); assert.equal(na.id, voor.id); assert.equal(na.bron, voor.bron);
  assert.equal(na.getoond, 1); assert.deepEqual(x.k.sparLijst('user-18').spar, []);
  assert.equal(x.db.data.notifications['user-18'], undefined);
});
test('koeling voorkomt herhaalde bezorging en laat later opnieuw een minimale melding toe', () => {
  const x = omgeving();
  assert.equal(x.k.sparSweepVoor('user-17', NU), 1);
  assert.equal(x.k.sparSweepVoor('user-17', NU), 0);
  assert.equal(x.push.length, 2);
  assert.equal(x.k.sparSweepVoor('user-17', new Date('2026-01-04T11:00:00Z')), 1);
  assert.equal(x.push.length, 4); x.push.forEach(p => externePush(p.payload));
});
test('uitgeschakelde meldingsvoorkeur voorkomt opslag, SSE en push', () => {
  const x = omgeving(); x.db.data.meldingVoorkeur['user-17'] = { fluister: false };
  x.k.sparSweepVoor('user-17', NU);
  assert.equal(x.db.data.notifications['user-17'], undefined);
  assert.deepEqual(x.sse, []); assert.deepEqual(x.push, []);
});
test('onderweg of met open agenda blijft de bestaande herinnering uit', () => {
  const x = omgeving(); x.db.data.live['user-17'] = { active: true };
  assert.equal(x.k.sparSweepVoor('user-17', NU), 0);
  x.db.data.live['user-17'].active = false;
  x.db.data.agendas['lid:user-17'] = [{ datum: '2026-01-03', gedaan: false }];
  assert.equal(x.k.sparSweepVoor('user-17', NU), 0);
  assert.deepEqual(x.push, []); assert.deepEqual(x.sse, []);
});
