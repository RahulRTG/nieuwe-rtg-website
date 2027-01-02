/* DE FACTUREN-ASSISTENT PRAAT ALLEEN MET HET EIGEN MODEL (server/kern/
   facturatie/loket.js). In zijn opdracht staan omzet, btw en uitgaven; die gaan
   nooit naar een externe aanbieder. Zonder eigen model antwoordt de telling.
   Draai los: node --test test/facturatie-ai-lokaal.test.js */
'use strict';
const test = require('node:test');
const { metBroncontrole } = require('../server/ai-context');
// Alleen synthetische transportproeven krijgen expliciete bronbevoegdheid.
// HTTP-proeven en de afzonderlijke weigeringstests behouden hun eigen context.
const assert = require('node:assert/strict');
const http = require('node:http');
const { maakAI } = require('../server/ai');
const { zin } = require('../server/kern/fiscaal/zekerheid');

function maak(anthropic) {
  const db = { data: {} };
  return require('../server/kern/facturatie').maakFacturatie({ db, save() {}, crypto: require('crypto'), anthropic,
    findSupplier: (c) => (c === 'ZAAK' ? { code: 'ZAAK', name: 'Onze Zaak', type: 'restaurant' } : null),
    keyVanCodenaam: () => null, notify() {}, notifySupplier() {}, sseToCustomer() {}, sseToSupplier() {},
    schoon: (v, n) => String(v == null ? '' : v).slice(0, n) });
}
const VRAGERS = [['een zaak', { supplierCode: 'ZAAK' }], ['een lid', { key: 'user-1' }]];

test('elke vraag draagt het slot "alleen lokaal", van een zaak en van een lid', async () => {
  for (const [wie, ctx] of VRAGERS) {
    const gezien = [];
    const f = maak({ messages: { create: async (p) => { gezien.push(p); return { content: [{ text: 'Het loopt goed.' }] }; } } });
    const r = await f.ai(ctx, 'Hoe gaat het met mijn facturen?', true);
    assert.equal(gezien.length, 1, wie); assert.equal(gezien[0].alleenLokaal, true, wie);
    assert.match(r.antwoord, /^Het loopt goed\./, wie);
  }
});

/* Een modelserver die onthoudt wat hij kreeg. */
function modelserver(antwoord) {
  return new Promise((klaar) => {
    const kreeg = [];
    const srv = http.createServer((req, res) => {
      let lijf = '';
      req.on('data', (d) => { lijf += d; });
      req.on('end', () => {
        kreeg.push(lijf);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(antwoord));
      });
    });
    srv.listen(0, '127.0.0.1', () => klaar({ srv, kreeg, base: 'http://127.0.0.1:' + srv.address().port }));
  });
}

test('door de echte keten (server/ai.js): met alleen een externe aanbieder gaat er niets naar buiten, en antwoordt de telling', async () => metBroncontrole(() => true, async () => {
  const claude = await modelserver({ id: 'x', type: 'message', role: 'assistant', model: 'claude-sonnet-5', stop_reason: 'end_turn',
    content: [{ type: 'text', text: 'van buiten' }], usage: { input_tokens: 1, output_tokens: 1 } });
  try {
    const keten = maakAI({ volgorde: 'claude', anthropicKey: 'sk-a', anthropic: { apiKey: 'sk-a', baseURL: claude.base, maxRetries: 0 } });
    assert.equal((await keten.messages.create({ model: 'claude-sonnet-5', max_tokens: 5, messages: [{ role: 'user', content: 'x' }] })).content[0].text, 'van buiten',
      'de aanbieder is bereikbaar; zonder deze regel bewijst de rest niets');
    claude.kreeg.length = 0;
    for (const [wie, ctx] of VRAGERS) {
      const r = await maak(keten).ai(ctx, 'Hoeveel omzet had ik?', true);
      assert.match(r.antwoord, /^U heeft 0 facturen/, wie);
    }
    assert.deepEqual(claude.kreeg, [], 'geen omzet, btw of uitgaven naar een vreemde server');
  } finally { claude.srv.close(); }
}));

test('een AI-antwoord aan een zaak sluit af met de zin van zijn klasse; aan een lid niet', async () => {
  const f = maak({ messages: { create: async () => ({ content: [{ text: 'U rekende 21 procent.' }] }) } });
  const zaak = await f.ai({ supplierCode: 'ZAAK' }, 'Welk tarief rekende ik?', true);
  assert.ok(zaak.antwoord.endsWith(zin('boekhouding.advies')), zaak.antwoord);
  assert.equal((await f.ai({ key: 'user-1' }, 'Wat gaf ik uit?', true)).antwoord, 'U rekende 21 procent.');
});
