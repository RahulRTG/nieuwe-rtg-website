'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const maakBestanden = require('../server/kern/muziek-bestanden');
const { maakCatalogus } = require('../server/kern/mediaos/catalogus');

function fixture(leesBuf) {
  const db = { data: {} };
  const bestanden = maakBestanden({ db, save() {}, crypto,
    schoon: (v, max) => String(v || '').slice(0, max), codenaamVan: key => 'Code-' + key,
    media: { soortVanBuffer: () => ({ kind: 'audio', mime: 'audio/mpeg' }),
      bewaarBestandPrive: async bytes => ({ type: 'audio', ref: 'prive-geheim', mime: 'audio/mpeg', bytes: bytes.length }),
      leesBuf: leesBuf || (async () => Buffer.from('audio')), verwijder() {} } });
  const catalogus = maakCatalogus({ bronnen: {
    tracks: () => ({ uitgaven: [] }), audiobestanden: sess => bestanden.feed(sess.key),
    videos: () => ({}), clips: () => ({}), live: () => ({})
  } });
  const upload = () => bestanden.upload('maker', Buffer.from('audio'), 'audio/mpeg', 'audio.mp3', 1,
    'Eigen werk', '', true, crypto.randomUUID());
  return { db, bestanden, catalogus, upload };
}
const tokenVan = r => r.src.split('/').pop();

test('cataloguslezen schept geen bronrij en namespaces botsen niet', async () => {
  const f = fixture();
  assert.deepEqual(f.catalogus.alles({ key: 'kijker' }).rijen, []);
  assert.deepEqual(f.db.data, {}, 'een lege catalogus is geen opslagmutatie');
  const r = await f.upload();
  const audio = f.catalogus.vanTrack(r.nummer, 'maker');
  const noten = f.catalogus.vanTrack({ id: r.nummer.id, naam: 'Noten', makers: [] }, 'maker');
  assert.notEqual(audio.id, noten.id);
  assert.equal(audio.spelen.soort, 'audio'); assert.equal(noten.spelen.soort, 'motor');
  const voor = JSON.stringify(f.db.data);
  f.catalogus.alles({ key: 'kijker' });
  assert.equal(JSON.stringify(f.db.data), voor, 'projectie verandert bron noch herkomstregister');
  assert.deepEqual(Object.keys(f.db.data), ['muziekBestanden']);
});

test('bronintrekking sluit catalogus, maker en eerder aan ander verleende luisterkaart', async () => {
  const f = fixture(), r = await f.upload(), id = r.nummer.id;
  const ander = f.bestanden.ticket('ander', id), eigenaar = f.bestanden.ticket('maker', id);
  assert.ok(await f.bestanden.luister(tokenVan(ander)));
  f.db.data.muziekBestanden[0].openbaar = false; // bronbeleid, niet een Media OS-kopie
  assert.deepEqual(f.catalogus.alles({ key: 'ander' }).rijen, []);
  assert.deepEqual(f.bestanden.vanMaker('maker', 'ander'), []);
  assert.equal(f.bestanden.ticket('ander', id).status, 404);
  assert.equal(await f.bestanden.luister(tokenVan(ander)), null);
  assert.ok(await f.bestanden.luister(tokenVan(eigenaar)), 'eigenaar behoudt eigen privébestand');
});

for (const actie of ['intrekken', 'verwijderen']) {
  test(actie + ' tijdens opslaglezing levert geen bytes uit', async () => {
    let klaar;
    const f = fixture(() => new Promise(resolve => { klaar = resolve; }));
    const r = await f.upload(), kaart = f.bestanden.ticket('ander', r.nummer.id);
    const bezig = f.bestanden.luister(tokenVan(kaart));
    assert.equal(typeof klaar, 'function');
    if (actie === 'intrekken') f.db.data.muziekBestanden[0].openbaar = false;
    else f.bestanden.weg('maker', r.nummer.id);
    klaar(Buffer.from('audio'));
    assert.equal(await bezig, null);
  });
}

test('oude bron zonder opgeslagen verklaring krijgt geen achteraf verzonnen bewijs', async () => {
  const f = fixture(); await f.upload();
  delete f.db.data.muziekBestanden[0].eigenWerk;
  const s = f.catalogus.alles({ key: 'ander' }).rijen[0];
  assert.deepEqual(s.rechten, { status: 'niet-vastgelegd', gecontroleerd: false });
});

test('fout in audiobron is zichtbaar; andere mediabronnen blijven beschikbaar', () => {
  const c = maakCatalogus({ bronnen: { tracks: () => ({ uitgaven: [{ id: 'u1', makers: [] }] }),
    audiobestanden: () => ({ error: 'Opslag niet beschikbaar.' }),
    videos: () => ({}), clips: () => ({}), live: () => ({}) } });
  const r = c.alles({ key: 'ander' });
  assert.equal(r.rijen[0].id, 'track:u1');
  assert.equal(r.buiten[0].vormNaam, 'Audiobestanden');
  assert.equal(r.buiten[0].reden, 'Opslag niet beschikbaar.');
});
