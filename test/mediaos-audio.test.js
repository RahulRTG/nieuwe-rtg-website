/* Echte ledenroutes en geïsoleerde opslag: upload -> Media OS -> ticket ->
   bytes -> verwijderen. Geen vervangende mediabron of verzonnen publicatie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-mediaos-audio-'));
const WAV = Buffer.alloc(16044);
WAV.write('RIFF'); WAV.writeUInt32LE(WAV.length - 8, 4); WAV.write('WAVEfmt ', 8);
WAV.writeUInt32LE(16, 16); WAV.writeUInt16LE(1, 20); WAV.writeUInt16LE(1, 22);
WAV.writeUInt32LE(8000, 24); WAV.writeUInt32LE(16000, 28);
WAV.writeUInt16LE(2, 32); WAV.writeUInt16LE(16, 34);
WAV.write('data', 36); WAV.writeUInt32LE(16000, 40);
let srv, base, maker, ander, gast, nummer, sid, src, makerNaam;

async function post(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(base + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
async function upload(token, akkoord, idem) {
  const headers = { 'Content-Type': 'audio/wav', 'X-RTG-Bestandsnaam': 'prive-bronnaam.wav',
    'X-RTG-Titel': 'Audio in Media OS', 'X-RTG-Duur': '1',
    'X-RTG-Eigenwerk': akkoord ? 'ja' : 'nee', 'Idempotency-Key': idem };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(base + '/api/muziek/bestand', { method: 'POST', headers, body: WAV });
  return { status: r.status, body: await r.json() };
}
function geenGeheimen(beeld) {
  const verboden = new Set(['key', 'makerKey', 'ref', 'token', 'src', 'idem', 'bestandsnaam']);
  function loop(x) {
    if (!x || typeof x !== 'object') return;
    for (const [k, v] of Object.entries(x)) { assert.ok(!verboden.has(k), k + ' mag niet in catalogus'); loop(v); }
  }
  loop(beeld);
  const tekst = JSON.stringify(beeld);
  for (const geheim of [maker, ander, 'prive-bronnaam.wav', '/api/muziek/luister/', 'prive-'])
    assert.ok(!tekst.includes(geheim), 'geen geheim of privé-opslagnaam in projectie');
}

test.before(async () => {
  srv = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }); base = srv.base;
  async function lid(n) {
    const r = await post('/api/auth/register', { name: 'Privenaam audio ' + n,
      email: 'mediaosaudio' + n + '@x.test', phone: '061999000' + n,
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.equal(r.status, 200, r.body.error); assert.ok(r.body.token); maakBetaaldRtgTestaccount(TMP, 'mediaosaudio' + n + '@x.test'); return r.body.token;
  }
  maker = await lid(1); ander = await lid(2);
  gast = (await post('/api/login', { tier: 'guest', pasApp: 'rtg' })).body.token;
  makerNaam = (await post('/api/state', {}, maker)).body.state.user.codename;
});
test.after(async () => { await stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('upload vereist lid en eigenwerkverklaring; geen gast of anonieme catalogus/ticket', async () => {
  assert.equal((await upload(null, true, 'media-audio-anoniem-001')).status, 401);
  assert.equal((await upload(gast, true, 'media-audio-gast-000001')).status, 403);
  assert.equal((await upload(maker, false, 'media-audio-geenrecht-01')).status, 400);
  for (const pad of ['/api/mediaos/wereld', '/api/muziek/bestand-ticket']) {
    assert.equal((await post(pad, {}, null)).status, 401);
    assert.equal((await post(pad, {}, gast)).status, 403);
  }
});

test('upload is eenmaal opgeslagen en verschijnt als eigen bron in wereld, hub en maker', async () => {
  const r = await upload(maker, true, 'media-audio-upload-00001');
  assert.equal(r.status, 200, r.body.error); nummer = r.body.nummer;
  sid = 'track:bestand:' + nummer.id;
  assert.equal((await upload(maker, true, 'media-audio-upload-00001')).body.nummer.id, nummer.id);
  assert.equal((await post('/api/muziek/bestanden', {}, maker)).body.nummers.length, 1);
  assert.equal((await post('/api/muziek/bestanden', { key: 'maker' }, ander)).body.nummers.length, 0);
  for (const [token, mijn] of [[maker, true], [ander, false]]) {
    const wereld = await post('/api/mediaos/wereld', { modus: 'muziek' }, token);
    assert.equal(wereld.status, 200);
    const stuk = wereld.body.stukken.find(x => x.id === sid); assert.ok(stuk);
    assert.equal(stuk.mijn, mijn); assert.equal(stuk.maker.codenaam, makerNaam);
    assert.deepEqual(stuk.spelen, { soort: 'audio', bron: nummer.id });
    assert.deepEqual(stuk.rechten, { status: 'zelf-verklaard', gecontroleerd: false });
    geenGeheimen(stuk);
    const hub = await post('/api/mediaos/stuk', { id: sid }, token);
    assert.equal(hub.status, 200); assert.equal(hub.body.stuk.id, sid); geenGeheimen(hub.body);
    const profiel = await post('/api/mediaos/maker', { codenaam: makerNaam }, token);
    assert.equal(profiel.status, 200);
    assert.ok(profiel.body.werk.muziek.some(x => x.id === sid)); geenGeheimen(profiel.body);
  }
  assert.equal((await post('/api/mediaos/stuk', { id: 'track:' + nummer.id }, ander)).status, 404,
    'een upload kan zich niet als Klankwerk-uitgave voordoen');
});

test('afspelen loopt via bestaand luisterticket met exacte bytes en byte-range', async () => {
  const r = await post('/api/muziek/bestand-ticket', { id: nummer.id }, ander);
  assert.equal(r.status, 200, r.body.error); src = r.body.src;
  assert.match(src, /^\/api\/muziek\/luister\/[0-9a-f]{48}$/);
  const volledig = await fetch(base + src);
  assert.equal(volledig.status, 200); assert.equal(volledig.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(Buffer.from(await volledig.arrayBuffer()), WAV);
  const deel = await fetch(base + src, { headers: { Range: 'bytes=44-99' } });
  assert.equal(deel.status, 206); assert.deepEqual(Buffer.from(await deel.arrayBuffer()), WAV.subarray(44, 100));
  assert.equal((await post('/api/muziek/bestand-weg', { id: nummer.id, key: 'maker' }, ander)).status, 404);
  assert.equal((await fetch(base + src)).status, 200, 'vreemde sessie heeft niet verwijderd');
});

test('bewaren is een verwijzing; verwijderen sluit wereld, hub, maker en bestaande tickets', async () => {
  const controle = await upload(maker, true, 'media-audio-controle-001');
  assert.equal(controle.status, 200, controle.body.error);
  const behouden = 'track:bestand:' + controle.body.nummer.id;
  assert.notEqual(behouden, sid);
  for (const id of [sid, behouden]) assert.equal((await post('/api/mediaos/bewaar', { id, aan: true }, ander)).status, 200);
  const vooraf = await post('/api/mediaos/bieb', {}, ander);
  assert.ok(vooraf.body.stukken.some(x => x.id === sid));
  assert.ok(vooraf.body.stukken.some(x => x.id === behouden));
  assert.equal((await post('/api/muziek/bestand-weg', { id: nummer.id }, maker)).status, 200);
  assert.equal((await fetch(base + src)).status, 404);
  assert.equal((await post('/api/muziek/bestand-ticket', { id: nummer.id }, ander)).status, 404);
  assert.equal((await post('/api/mediaos/stuk', { id: sid }, ander)).status, 404);
  const wereld = await post('/api/mediaos/wereld', { modus: 'muziek' }, ander);
  assert.ok(wereld.body.stukken.length > 0, 'controle-audio blijft zichtbaar');
  assert.ok(wereld.body.stukken.some(x => x.id === behouden));
  assert.ok(!wereld.body.stukken.some(x => x.id === sid));
  const profiel = await post('/api/mediaos/maker', { codenaam: makerNaam }, ander);
  assert.ok(profiel.body.werk.muziek.length > 0, 'controle-audio blijft zichtbaar');
  assert.ok(profiel.body.werk.muziek.some(x => x.id === behouden));
  assert.ok(!profiel.body.werk.muziek.some(x => x.id === sid));
  const bieb = await post('/api/mediaos/bieb', {}, ander);
  assert.ok(bieb.body.stukken.length > 0, 'controle-audio blijft zichtbaar');
  assert.ok(bieb.body.stukken.some(x => x.id === behouden));
  assert.ok(!bieb.body.stukken.some(x => x.id === sid));
});
