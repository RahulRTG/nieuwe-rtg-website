/* De Agenda-bron beslist bij bewaren of de gelezen revisie nog actueel is. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper');
test('gelijktijdige Agenda-editors en legacywijzigingen behouden de nieuwste bron', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-agenda-revision-')); let srv;
  try {
    srv = await h.startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1' } });
    async function api(pad, body, token) {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '')
      }, body: JSON.stringify(body || {}) });
      return { status: r.status, body: await r.json() };
    }
    const user = await api('auth/register', { name: 'Revisieproef', email: 'revisie@voorbeeld.test',
      phone: '0612345678', password: 'geheim123', geboortedatum: '1980-01-01', tier: 'rtg' });
    const token = user.body.token, datum = '2027-01-01';
    const a = await api('agenda/bewaar', { titel: 'Bron', datum }, token);
    assert.equal(a.body.revisie, 1);
    const id = a.body.id;
    const uit = await Promise.all(['Eerste', 'Tweede'].map(titel => api('agenda/bewaar', { id, titel, datum, revisie: 1 }, token)));
    assert.deepEqual(uit.map(r => r.status).sort(), [200, 409]);
    const lees = async () => (await api('agenda/bereik', { van: datum, tot: datum }, token)).body.items.find(x => x.id === id);
    const bron = await lees(); assert.equal(bron.revisie, 2);
    assert.equal(bron.titel, ['Eerste', 'Tweede'][uit.findIndex(r => r.status === 200)]);
    for (const revisie of ['2', -1, null, 2.5]) {
      assert.equal((await api('agenda/bewaar', { id, datum, titel: 'Ongeldig', revisie }, token)).status, 409);
    }
    await api('agenda/wijzig', { id, titel: 'Legacybron' }, token);
    assert.equal((await lees()).revisie, 3);
    assert.equal((await api('agenda/bewaar', { id, datum, titel: 'Oud', revisie: 2 }, token)).status, 409);
    assert.equal((await lees()).titel, 'Legacybron');
    const vervolg = await api('agenda/bewaar', { id, datum, titel: 'Actueel', revisie: 3 }, token);
    assert.equal(vervolg.status, 200); assert.equal(vervolg.body.revisie, 4);
    await api('agenda/verwijder', { id }, token);
    assert.notEqual((await api('agenda/bewaar', { id, datum, titel: 'Verdwenen', revisie: 4 }, token)).status, 200);
  } finally { if (srv) await h.stop(srv.child); fs.rmSync(tmp, { recursive: true, force: true }); }
});

function writer(vastleggen, records, notices = [], geblokkeerd = () => false) {
  return require('../server/kern/agenda-bewaren')({ vastleggen, ruw: key => records[key] ||= [],
    crypto: require('node:crypto'), nu: () => '2027-01-01T00:00:00Z',
    scho: (x, n) => String(x == null ? '' : x).trim().slice(0, n),
    isDatum: x => /^\d{4}-\d{2}-\d{2}$/.test(x || ''), isTijd: x => /^\d{2}:\d{2}$/.test(x || ''),
    HERHAAL: ['geen', 'dag', 'week', 'maand', 'jaar'], lidVan: key => key.slice(4), geblokkeerd,
    sseToCustomer: (...args) => notices.push(args) });
}
test('weigering vóór de mutatie en een oude revisie veranderen geen afspraak of uitnodigingskopie', async () => {
  const records = { 'lid:a': [{ id: 'ag12345678', titel: 'Bron', datum: '2027-01-01', revisie: 3,
    deelnemers: [{ key: 'lid:b' }] }], 'lid:b': [{ id: 'ag87654321', titel: 'Bron', datum: '2027-01-01',
    bronId: 'ag12345678', vanKey: 'lid:a' }] };
  const snapshot = structuredClone(records), notices = [];
  const refused = writer(async () => ({ status: 503, error: 'Geen bevestiging' }), records, notices);
  assert.equal((await refused('lid:a', { id: 'ag12345678', revisie: 3, titel: 'Geweigerd' })).status, 503);
  assert.deepEqual(records, snapshot); assert.deepEqual(notices, []);
  const normal = writer(async fn => { fn(); return null; }, records, notices);
  assert.equal((await normal('lid:a', { id: 'ag12345678', revisie: 2, titel: 'Oud' })).status, 409);
  assert.deepEqual(records, snapshot); assert.deepEqual(notices, []);
  assert.equal((await normal('lid:b', { id: 'ag87654321', revisie: 0, titel: 'Geen organisator' })).error,
    'Een uitnodiging wijzigt u niet; u zegt ja of nee.');
  assert.deepEqual(records, snapshot);
  await normal('lid:a', { id: 'ag12345678', revisie: 3, titel: 'Nieuw' });
  assert.equal(records['lid:b'][0].titel, 'Nieuw'); assert.equal(notices.length, 1);
  const metBlokkade = writer(async fn => { fn(); return null; }, records, notices, (a, b) => a === 'lid:a' && b === 'lid:b');
  await metBlokkade('lid:a', { id: 'ag12345678', revisie: 4, titel: 'Na de blokkade' });
  assert.equal(records['lid:a'][0].titel, 'Na de blokkade');
  assert.equal(records['lid:b'][0].titel, 'Nieuw', 'wie de ander blokkeert, stuurt hem niets meer'); assert.equal(notices.length, 1);
});
test('een vertraagde bevestiging draagt de eigen revisie, niet een ondertussen nieuwere', async () => {
  const records = { 'lid:a': [{ id: 'ag12345678', titel: 'Bron', datum: '2027-01-01', revisie: 1 }] };
  let release, count = 0;
  const bewaar = writer(async fn => { fn(); if (++count === 1) await new Promise(resolve => { release = resolve; }); return null; }, records);
  const eerste = bewaar('lid:a', { id: 'ag12345678', titel: 'Eerste', revisie: 1 });
  const tweede = await bewaar('lid:a', { id: 'ag12345678', titel: 'Tweede', revisie: 2 });
  release(); assert.equal((await eerste).revisie, 2); assert.equal(tweede.revisie, 3);
  assert.equal(records['lid:a'][0].titel, 'Tweede');
});
