'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const i18n = require('../server/translate');
const { maakVertaalkast } = require('../server/lib/vertaalkast');
const { vasteVertaling } = require('../server/translate/boodschap');
const { maakOffice } = require('../server/kern/office');
const { vertaalDocument } = require('../server/kern/office/vaste-vertaling');

test('documentvertaling voegt tekst rond tags nooit samen tot een nieuwe boodschap', () => {
  for (const tekst of ['Hal<b></b>lo!', '<scr<script>ipt>Hallo!', 'Hallo!<img src=x>onbekend']) {
    const r = vertaalDocument({ soort: 'tekst', inhoud: { tekst } }, 'vaste-vertaling');
    assert.equal(r.status, 422);
    assert.equal(r.voorstel, null);
  }
  assert.equal(vertaalDocument({ soort: 'tekst', inhoud: { tekst: '<b>Hallo!</b>' } },
    'vaste-vertaling').voorstel, 'Hello!');
});

test('zelfstandige bekende regels worden volledig vertaald met dezelfde witruimte', () => {
  assert.equal(vasteVertaling('  Hallo!\r\n\r\nBedankt!\n', 'en'), '  Hello!\r\n\r\nThanks!\n');
  for (const tekst of ['Hallo\nDeze verzonnen onbekende alinea blijft Nederlands.',
    'Hallo dit zijn losse bekende woorden', 'Ik\nwil\nniet\nboeken', 'Hallo\n12.500,25 euro', 'constructor', '__proto__'])
    assert.equal(vasteVertaling(tekst, 'en'), null, 'geen gedeeltelijke of geërfde vertaling: ' + tekst);
});

test('woordenboek, batch en losse vertaling zijn gelijk met modellen aan en uit, ook met een afwijkende UI-kast', async () => {
  const oud = process.env.RTG_AI_UIT;
  let calls = 0;
  const tekst = 'Hallo!\nBedankt!';
  const kast = maakVertaalkast({});
  kast.schrijf('en', tekst, 'Een oud afwijkend modelantwoord');
  i18n.setVertaalkast(kast);
  try {
    for (const mode of ['0', '1']) {
      process.env.RTG_AI_UIT = mode;
      i18n.setAnthropic({ messages: { create: async () => { calls++; throw Error('Onnodige modelaanroep'); } } });
      const los = await i18n.translate(tekst, 'en', 'nl');
      const batch = await i18n.translateBatch([tekst], 'en', 'nl', { ai: true, leesKast: true });
      assert.equal(los.text, 'Hello!\nThanks!');
      assert.equal(batch[0].text, los.text);
      assert.equal(batch[0].resolved, true);
      assert.equal(los.ai, false);
      assert.equal(los.handmatig, false);
    }
    assert.equal(calls, 0);
  } finally { i18n.setVertaalkast(null); i18n.setAnthropic(null); if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});

test('onbekende tekst blijft geheel intact; een eerdere mislukking blokkeert geen latere vertaling', async () => {
  const oud = process.env.RTG_AI_UIT;
  const tekst = 'Hallo\nDeze eigen afspraak is niet opgenomen in het huiswoordenboek.';
  try {
    process.env.RTG_AI_UIT = '0';
    let calls = 0;
    i18n.setAnthropic({ messages: { create: async () => { calls++; return { content: [{ type: 'text', text: 'Hello\nThis particular agreement is not included in the dictionary.' }] }; } } });
    for (let n = 0; n < 2; n++) {
      const r = await i18n.translate(tekst, 'en', 'nl', { ai: false });
      assert.equal(r.text, tekst); assert.equal(r.handmatig, true); assert.equal(r.translated, false);
    }
    assert.equal(calls, 0);
    const r = await i18n.translate(tekst, 'en', 'nl');
    assert.equal(r.ai, true); assert.equal(r.handmatig, false); assert.equal(calls, 1);
    process.env.RTG_AI_UIT = '1';
    const strict = await i18n.translate(tekst, 'en', 'nl');
    assert.equal(strict.text, tekst); assert.equal(strict.handmatig, true); assert.equal(calls, 1);
    const batch = await i18n.translateBatch([tekst], 'en', 'nl');
    assert.equal(batch[0].text, tekst); assert.equal(batch[0].resolved, false);
  } finally { i18n.setVertaalkast(null); i18n.setAnthropic(null); if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});

for (const key of ['lid-rtg', 'lid-lifestyle', 'lid-business', 'sup:ZAAK', 'rtg:kantoor', 'rtf:GEZIN:ouder']) {
  test('Office woordenboekvertaling blijft lokaal, geautoriseerd en bewaarbaar: ' + key, async () => {
    const oud = process.env.RTG_AI_UIT;
    try {
      for (const mode of ['0', '1']) {
        process.env.RTG_AI_UIT = mode;
        let calls = 0;
        const db = { data: {}, async verversVerzoekCollectie(sleutel) { assert.equal(sleutel, 'officeDocs'); } };
        const office = maakOffice({ db, crypto, save() {}, codenaamVan: k => k, sseToCustomer() {},
          schoon: (v, max) => String(v ?? '').trim().slice(0, max),
          anthropic: { messages: { create: async () => { calls++; throw Error('Geen model voor vaste vertaling'); } } } }).office;
        const { id } = office.maak(key, { soort: 'tekst' });
        office.bewaar(key, id, { inhoud: { tekst: '<p>Hallo!</p><p>Bedankt!</p>' } });
        db.data.officeDocs[id].beheer.classificatie = 'strikt';
        assert.equal((await office.ai('ander', id, 'engels')).status, 403);
        const r = await office.ai(key, id, 'engels');
        assert.equal(r.status, 200); assert.equal(r.voorstel, 'Hello!\nThanks!');
        assert.equal(r.ai, false); assert.equal(r.handmatig, false);
        assert.equal(office.open(key, id).inhoud.tekst, '<p>Hallo!</p><p>Bedankt!</p>', 'voorstel past niets stil toe');
        assert.equal(office.bewaar(key, id, { inhoud: { tekst: r.voorstel } }).status, 200);
        assert.equal(office.open(key, id).inhoud.tekst, r.voorstel);
        assert.equal(calls, 0);
        office.bewaar(key, id, { inhoud: { tekst: 'Hallo!\nBedankt!' } });
        assert.equal((await office.ai(key, id, 'vaste-vertaling')).voorstel, 'Hello!\nThanks!');
        office.bewaar(key, id, { inhoud: { tekst: 'Deze onbekende zin mag nooit naar een model.' } });
        const buiten = await office.ai(key, id, 'vaste-vertaling');
        assert.equal(buiten.status, 422); assert.equal(buiten.voorstel, null);
        assert.equal(buiten.code, 'BUITEN_VAST_WOORDENBOEK');
        assert.equal(calls, 0, 'afgebakende opdracht wijkt ook met AI aan nooit uit');
        if (mode === '1') {
          const vrij = await office.ai(key, id, 'doorschrijven', 'Bedenk een nieuw verhaal');
          assert.equal(vrij.handmatig, true); assert.equal(calls, 0, 'ook een geïnjecteerde provider blijft dicht');
        }
      }
    } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
  });
}
