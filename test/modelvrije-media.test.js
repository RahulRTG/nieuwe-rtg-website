/* Afgebakende media-invoer: atomair importeren, geen waarnemingsmodel,
   eigenaarsgrens en geen wijziging na geweigerde invoer. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { importeerTijdregels, beschrijfBeeld } = require('../server/kern/media-invoer');
const regels = [{ van: 0, tot: 2.5, tekst: 'Welkom.' }, { van: 2.5, tot: 4, tekst: 'Tot ziens.' }];
const bestand = rs => JSON.stringify({ versie: 1, regels: rs });

test('tijdregelbestand bewaart tijden en Unicode, zonder te raden', () => {
  const r = importeerTijdregels(bestand(regels), 4);
  assert.equal(r.ok, true); assert.equal(r.ai, false);
  assert.deepEqual(r.ondertitels, regels);
  assert.match(r.toelichting, /geen spraakherkenning/);
  const unicode = [{ van: 0, tot: 0.1, tekst: 'مرحبا 👋' }];
  assert.deepEqual(importeerTijdregels(bestand(unicode), 1).ondertitels, unicode);
});

test('ongeldig bestand wordt geheel geweigerd, niet gedeeltelijk geïmporteerd', () => {
  const fout = [null, '{}', 'geen json', ' '.repeat(65537),
    JSON.stringify({ versie: 2, regels }), JSON.stringify({ versie: 1, regels, model: true }),
    bestand([]), bestand(Array(201).fill(regels[0])),
    ...[
      { van: -1, tot: 1, tekst: 'Negatief' }, { van: 3, tot: 5, tekst: 'Te lang' },
      { van: 3, tot: 2, tekst: 'Achteruit' }, { van: 2, tot: 3, tekst: 'Overlap' },
      { van: '3', tot: 4, tekst: 'Geen getal' }, { van: 3.01, tot: 4, tekst: 'Te precies' },
      { van: 3, tot: 4, tekst: '<b>Opmaak</b>' }, { van: 3, tot: 4, tekst: 'x'.repeat(121) },
      { van: 3, tot: 4, tekst: '   ' }, { van: 3, tot: 4, tekst: 'Regel\nTwee' },
      { van: 3, tot: 4, tekst: 'Onbekend veld', extra: true }
    ].map(r => bestand([regels[0], r]))];
  for (const bron of fout) {
    const r = importeerTijdregels(bron, 4);
    assert.equal(r.status, 422, String(bron).slice(0, 100));
    assert.equal(r.ondertitels, undefined);
  }
  for (const duur of [0, -1, NaN, Infinity, '4', 21601])
    assert.equal(importeerTijdregels(bestand(regels), duur).status, 422);
});

test('beeldbeschrijving komt uitsluitend uit begrensde gegevens', () => {
  const r = beschrijfBeeld({ onderwerp: 'Twee fietsers', handeling: 'rijden langs het water', plaats: 'Utrecht' });
  assert.equal(r.beschrijving, 'Twee fietsers: rijden langs het water · Utrecht');
  assert.equal(r.ai, false); assert.equal(r.bron, 'beeldgegevens-v1');
  assert.match(r.toelichting, /niet uit beeldherkenning/);
  assert.equal(beschrijfBeeld({ onderwerp: 'Boom', handeling: 'staat in bloei' }).beschrijving, 'Boom: staat in bloei');
  for (const v of [null, [], {}, { onderwerp: 'Boom', handeling: 'staat', url: 'https://example.test' },
    { onderwerp: 'x'.repeat(61), handeling: 'staat' }, { onderwerp: '<img>', handeling: 'staat' },
    { onderwerp: 'Boom', handeling: 'staat', plaats: false }]) assert.equal(beschrijfBeeld(v).status, 422);
});

test('Salon import blijft lokaal bij beide AI-standen; eigendom en herstel blijven intact', async () => {
  const oud = process.env.RTG_AI_UIT;
  try {
    for (const stand of ['0', '1']) {
      process.env.RTG_AI_UIT = stand;
      let model = 0, gelezen = 0;
      const kamer = require('../server/kern/salon/media')({ crypto,
        media: { soortVanBuffer: () => ({ kind: 'video', mime: 'video/webm' }),
          bewaarBestandPubliek: async () => ({ src: '/media/video.webm', type: 'video', mime: 'video/webm', bytes: 8 }),
          leesBuf: async () => { gelezen++; throw Error('Geen videolezing voor import'); } },
        spraaktekst: { beschikbaar: () => { model++; throw Error('Geen model voor import'); } } });
      const eigenaar = { key: 'een' }, ander = { key: 'twee' };
      const u = await kamer.upload(eigenaar, Buffer.from('video'), 'video/webm');
      const vraag = { uploadId: u.uploadId, duurS: 4, tijdregelbestand: bestand(regels) };
      assert.equal((await kamer.ondertitel(ander, vraag)).status, 404);
      const r = await kamer.ondertitel(eigenaar, vraag);
      assert.equal(r.status, 'geimporteerd'); assert.deepEqual(r.ondertitels, regels);
      const voor = structuredClone(kamer.neem(eigenaar, u.uploadId));
      for (const fout of [{ ...vraag, tijdregelbestand: '{}' }, { ...vraag, stil: true }, { ...vraag, regels }]) {
        assert.equal((await kamer.ondertitel(eigenaar, fout)).status, 422);
        assert.deepEqual(kamer.neem(eigenaar, u.uploadId), voor);
      }
      assert.deepEqual((await kamer.ondertitel(eigenaar, vraag)).ondertitels, regels, 'herhalen is veilig');
      await kamer.ondertitel(eigenaar, { uploadId: u.uploadId, stil: true });
      assert.deepEqual((await kamer.ondertitel(eigenaar, vraag)).ondertitels, regels, 'A-B-A herstelt A');
      assert.equal(model, 0); assert.equal(gelezen, 0);
    }
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});

test('een trage modeluitkomst overschrijft een nieuwe import niet; actuele retries delen één modelaanroep', async () => {
  let vrij, gestart;
  const wacht = new Promise(resolve => { gestart = resolve; });
  let calls = 0;
  const kamer = require('../server/kern/salon/media')({ crypto,
    media: { soortVanBuffer: () => ({ kind: 'video', mime: 'video/webm' }),
      bewaarBestandPubliek: async () => ({ src: '/media/a.webm', type: 'video', mime: 'video/webm', bytes: 8 }),
      leesBuf: async () => Buffer.from('video') },
    spraaktekst: { beschikbaar: () => ({ beschikbaar: true }), transcribeerOpname: async () => {
      calls++; gestart(); return new Promise(resolve => { vrij = resolve; });
    } } });
  const sess = { key: 'een' };
  const { uploadId } = await kamer.upload(sess, Buffer.from('video'), 'video/webm');
  const vraag = { uploadId, duurS: 4 };
  const eerste = kamer.ondertitel(sess, vraag);
  await wacht;
  const retry = kamer.ondertitel(sess, vraag);
  await kamer.ondertitel(sess, { ...vraag, tijdregelbestand: bestand(regels) });
  vrij({ ok: true, ondertitels: [{ van: 0, tot: 1, tekst: 'Oud modelantwoord' }] });
  assert.equal((await eerste).status, 409); assert.equal((await retry).status, 409);
  assert.equal(calls, 1);
  assert.deepEqual(kamer.neem(sess, uploadId).ondertitels, regels);
});
