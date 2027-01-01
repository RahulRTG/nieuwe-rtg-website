// Synthetische unitbronnen zijn expliciet toegestaan; HTTP/intrekkingsproeven behouden hun eigen context.
const { metBroncontrole } = require('../server/ai-context');
/* Loes als externe aanbieder (server/loes.js). Getest tegen een nagemaakt
   OpenAI-compatibel eindpunt: geen echte API, geen sleutel. Wat hier vastligt:
   Loes doet alleen mee als adres, sleutel en model alle drie gezet zijn; Loes
   telt als EXTERN (valt onder RTG_EXTERNE_AI_UIT en maakt de stand hybride);
   lokaal blijft eerst; en een half ingestelde Loes is een configuratiefout.
   Draai los: node --test test/loes.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');

const Loes = require('../server/loes');
const { maakAI } = require('../server/ai');
const { keurAi } = require('../server/config/productie-ai');
const { modelrailNaam } = require('../server/kern/stuur/rail');

function nepServer(afhandelaar) {
  return new Promise((resolve) => {
    const laatste = { verzoeken: [] };
    const srv = http.createServer((req, res) => {
      const brok = [];
      req.on('data', c => brok.push(c));
      req.on('end', () => {
        let body = {}; try { body = JSON.parse(Buffer.concat(brok).toString()); } catch (e) {}
        laatste.verzoeken.push({ pad: req.url, body, headers: req.headers });
        const uit = afhandelaar(body, req);
        res.statusCode = uit.status || 200;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(uit.json != null ? uit.json : {}));
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, laatste, base: 'http://127.0.0.1:' + srv.address().port }));
  });
}

const antwoord = (tekst) => () => ({ json: { model: 'loes-test', choices: [{ message: { content: tekst }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 12, completion_tokens: 4 } } });

test('1. Loes spreekt OpenAI-vorm met het ingestelde model en de sleutel', async () => metBroncontrole(() => true, async () => {
  const s = await nepServer(antwoord('Goedemiddag.'));
  try {
    const c = new Loes({ apiKey: 'loes-test', baseURL: s.base + '/v1', model: 'loes-nl' });
    assert.equal(c.naam, 'loes');
    const r = await c.messages.create({ model: 'claude-sonnet-5', max_tokens: 50, system: 'Je bent Rahul.',
      messages: [{ role: 'user', content: 'Hallo' }] });
    assert.equal(r.content[0].text, 'Goedemiddag.');
    const v = s.laatste.verzoeken[0];
    assert.equal(v.pad, '/v1/chat/completions', '/v1 in het adres wordt niet verdubbeld');
    assert.equal(v.body.model, 'loes-nl', 'het ingestelde model, nooit de Claude-naam van de aanroeper');
    assert.equal(v.headers.authorization, 'Bearer loes-test');
    assert.equal(v.body.messages[0].role, 'system');
  } finally { s.srv.close(); }
}));

test('2. zonder adres, sleutel of model: geen Loes, en geen gegokt standaardadres', () => {
  assert.throws(() => new Loes({ apiKey: 'k', baseURL: 'https://voorbeeld.invalid' }), /LOES_MODEL/);
  assert.throws(() => new Loes({ model: 'm', baseURL: 'https://voorbeeld.invalid', apiKey: '' }), /LOES_API_KEY/);
  assert.equal(Loes.loesIngesteld({ LOES_API_KEY: 'k', LOES_MODEL: 'm' }), false);
  assert.equal(Loes.loesIngesteld({ LOES_API_KEY: 'k', LOES_MODEL: 'm', LOES_API_URL: 'https://x.invalid' }), true);
});

test('3. alleen https naar buiten; http mag uitsluitend naar dit apparaat', () => {
  const norm = Loes._intern.normaliseerLoesUrl;
  assert.throws(() => norm('http://loes.voorbeeld.invalid'), /https/);
  assert.equal(norm('https://loes.voorbeeld.invalid/v1/'), 'https://loes.voorbeeld.invalid');
  assert.equal(norm('http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
});

test('4. lokaal eerst, dan Loes; Loes maakt de stand hybride en heeft een eigen rail', async () => metBroncontrole(() => true, async () => {
  const local = await nepServer(() => ({ status: 500, json: { error: 'uit' } }));
  const loes = await nepServer(antwoord('Loes sprong bij.'));
  try {
    const ai = maakAI({ localUrl: local.base, local: { baseURL: local.base, model: 'rtg-local', maxRetries: 0 },
      loes: { apiKey: 'loes-test', baseURL: loes.base, model: 'loes-nl', maxRetries: 0 } });
    assert.deepEqual(ai.aanbieders, ['local', 'loes']);
    assert.equal(ai.providerInfo.find(p => p.naam === 'loes').verwerking, 'externe-provider');
    const r = await ai.messages.create({ model: 'claude-sonnet-5', max_tokens: 50, messages: [{ role: 'user', content: 'hallo' }] });
    assert.equal(r.content[0].text, 'Loes sprong bij.');
    assert.equal(ai.actief, 'loes');
    assert.equal(modelrailNaam({ aanbieders: ['loes'] }), 'LOES');
  } finally { local.srv.close(); loes.srv.close(); }
}));

test('5. RTG_EXTERNE_AI_UIT houdt Loes buiten de keten', () => {
  const ai = maakAI({ localUrl: 'http://127.0.0.1:11434', local: { model: 'rtg-local' }, externUit: true,
    loes: { apiKey: 'k', baseURL: 'https://loes.voorbeeld.invalid', model: 'm' } });
  assert.deepEqual(ai.aanbieders, ['local']);
});

test('6. productiecontrole: half ingesteld is een fout, Loes telt als extern', () => {
  let f = [], w = [];
  keurAi({ LOES_API_KEY: 'k' }, f, w);
  assert.ok(f.some(x => /half ingesteld/.test(x) && /LOES_API_URL/.test(x) && /LOES_MODEL/.test(x)), f.join(' | '));
  f = []; w = [];
  keurAi({ LOES_API_KEY: 'k', LOES_API_URL: 'http://loes.voorbeeld.invalid', LOES_MODEL: 'm' }, f, w);
  assert.ok(f.some(x => /https/.test(x)), 'een onversleuteld extern adres wordt geweigerd');
  f = []; w = [];
  keurAi({ LOES_API_KEY: 'k', LOES_API_URL: 'https://loes.voorbeeld.invalid', LOES_MODEL: 'm', RTG_EXTERNE_AI_UIT: '1' }, f, w);
  assert.ok(f.some(x => /RTG_EXTERNE_AI_UIT=1 botst/.test(x)), 'externe-uit met een Loes-sleutel is een botsing');
});
