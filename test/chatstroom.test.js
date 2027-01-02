/* HET ANTWOORD IN STUKKEN: van modelserver tot de bel in de app.

   Wat hier vast moet liggen, en waarom:
   1. De streamende client levert hetzelfde Claude-vormige antwoord als zonder
      stroom (tekst, tool-calls, usage), en geeft onderweg elk tekststuk door.
   2. De keten wijkt NIET meer uit zodra er tekst bij het lid is: anders leest
      het lid twee antwoorden door elkaar.
   3. Voor die tijd wijkt hij wel uit, en een aanbieder die niet kan streamen
      levert zijn hele antwoord als een stuk.
   4. De voorproef laat geen opener en geen sluiter zien.
   5. Op de echte route: stroom:true geeft regels JSON, en "klaar" draagt het
      bewaarde gesprek; zonder de vlag blijft het gewone JSON-antwoord. */
'use strict';
const test = require('node:test');
const { metBroncontrole } = require('../server/ai-context');
// Alleen synthetische transportproeven krijgen expliciete bronbevoegdheid.
// HTTP-proeven en de afzonderlijke weigeringstests behouden hun eigen context.
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const LocalAI = require('../server/local-ai');
const { maakAI } = require('../server/ai');
const { maakStroomSchrobber, VOORAAN, ACHTERAAN } = require('../server/kern/rahul/stroomschrob');

/* Een nep-modelserver in de OpenAI-vorm. `gedrag(body, res)` schrijft het
   antwoord; zo kan elke toets zijn eigen storing kiezen. */
function nepServer(gedrag) {
  return new Promise((resolve) => {
    const verzoeken = [];
    const srv = http.createServer((req, res) => {
      const brok = [];
      req.on('data', c => brok.push(c));
      req.on('end', () => {
        let body = {}; try { body = JSON.parse(Buffer.concat(brok).toString()); } catch (e) {}
        verzoeken.push(body);
        gedrag(body, res);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, verzoeken, base: 'http://127.0.0.1:' + srv.address().port }));
  });
}
const sse = (res, stukken, { afbreken = false } = {}) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const s of stukken) res.write('data: ' + JSON.stringify(s) + '\n\n');
  // eerst laten aankomen, dan pas de verbinding verbreken
  if (afbreken) return setTimeout(() => res.destroy(), 50);
  res.end('data: [DONE]\n\n');
};
const tekstStuk = (t) => ({ model: 'proef', choices: [{ index: 0, delta: { content: t } }] });

test('1. de streamende client geeft stukken door en levert het gewone antwoord', async (t) => metBroncontrole(() => true, async () => {
  const s = await nepServer((body, res) => {
    assert.equal(body.stream, true);
    sse(res, [tekstStuk('Goede'), tekstStuk('morgen.'),
      { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
      { choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } }]);
  });
  t.after(() => s.srv.close());
  const ai = new LocalAI({ baseURL: s.base, model: 'proef' });
  const stukken = [];
  const uit = await ai.messages.create({ max_tokens: 300, messages: [{ role: 'user', content: 'hoi' }],
    opTekst: (x) => stukken.push(x) });
  assert.deepEqual(stukken, ['Goede', 'morgen.']);
  assert.equal(uit.content[0].text, 'Goedemorgen.');
  assert.equal(uit.stop_reason, 'end_turn');
  assert.equal(uit.usage.input_tokens, 12);
  assert.equal(uit.usage.output_tokens, 3);
  assert.equal(s.verzoeken[0].opTekst, undefined, 'de callback gaat nooit mee naar de server');
}));

test('1b. tool-calls in stukken komen heel aan', async (t) => metBroncontrole(() => true, async () => {
  const s = await nepServer((body, res) => sse(res, [
    { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'zoek', arguments: '{"st' } }] } }] },
    { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: 'ad":"Rome"}' } }] } }] },
    { choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] }]));
  t.after(() => s.srv.close());
  const ai = new LocalAI({ baseURL: s.base, model: 'proef' });
  const uit = await ai.messages.create({ messages: [{ role: 'user', content: 'hoi' }],
    tools: [{ name: 'zoek', description: 'zoek', input_schema: { type: 'object' } }], opTekst: () => {} });
  const tool = uit.content.find(b => b.type === 'tool_use');
  assert.deepEqual(tool.input, { stad: 'Rome' });
  assert.equal(tool.id, 'c1');
  assert.equal(uit.stop_reason, 'tool_use');
}));

test('2. na de eerste tekst wijkt de keten niet meer uit', async (t) => metBroncontrole(() => true, async () => {
  const lokaal = await nepServer((body, res) => sse(res, [tekstStuk('Half antwoord')], { afbreken: true }));
  const extern = await nepServer((body, res) => sse(res, [tekstStuk('Tweede antwoord')]));
  t.after(() => { lokaal.srv.close(); extern.srv.close(); });
  const ai = maakAI({ volgorde: 'local,openai', localUrl: lokaal.base, local: { model: 'proef' },
    openaiKey: 'x', openai: { apiKey: 'x', baseURL: extern.base, maxRetries: 0 } });
  const stukken = [];
  await assert.rejects(ai.messages.create({ messages: [{ role: 'user', content: 'hoi' }], opTekst: (x) => stukken.push(x) }));
  assert.deepEqual(stukken, ['Half antwoord']);
  assert.equal(extern.verzoeken.length, 0, 'geen tweede antwoord achter het eerste');
}));

test('3. voor de eerste tekst wijkt hij wel uit; wie niet stroomt, levert een stuk', async (t) => metBroncontrole(() => true, async () => {
  const lokaal = await nepServer((body, res) => { res.statusCode = 500; res.end('kapot'); });
  const claude = await nepServer((body, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ content: [{ type: 'text', text: 'Heel antwoord.' }], stop_reason: 'end_turn',
      usage: { input_tokens: 1, output_tokens: 1 } }));
  });
  t.after(() => { lokaal.srv.close(); claude.srv.close(); });
  const ai = maakAI({ volgorde: 'local,claude', localUrl: lokaal.base, local: { model: 'proef' },
    anthropicKey: 'x', anthropic: { apiKey: 'x', baseURL: claude.base, maxRetries: 0 } });
  const stukken = [];
  const uit = await ai.messages.create({ messages: [{ role: 'user', content: 'hoi' }], opTekst: (x) => stukken.push(x) });
  assert.deepEqual(stukken, ['Heel antwoord.']);
  assert.equal(uit.content[0].text, 'Heel antwoord.');
  assert.equal(claude.verzoeken[0].opTekst, undefined);
}));

test('4. de voorproef laat geen opener en geen sluiter zien', () => {
  let live = '';
  const f = maakStroomSchrobber((x) => { live += x; });
  const kern = 'Rome in april is rustiger dan je denkt, zeker vroeg op de dag rond de Aventijn. '.repeat(4);
  for (const stuk of ('Natuurlijk! ' + kern + 'Ik hoop dat dit helpt.').match(/[\s\S]{1,9}/g)) f(stuk);
  assert.ok(live.startsWith('Rome in april'), live.slice(0, 30));
  assert.ok(!/hoop/.test(live));
  // en een kort antwoord blijft helemaal achter: de eindtekst komt toch
  let kort = '';
  const g = maakStroomSchrobber((x) => { kort += x; });
  g('x'.repeat(VOORAAN + ACHTERAAN - 1));
  assert.equal(kort, '');
});

test('5. de route: stroom:true geeft regels JSON en het bewaarde gesprek', async (t) => {
  const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
  const zin = 'Voor Lissabon in mei zou ik de ochtenden aan de Alfama geven en de middagen aan Belém, ' +
    'waar het rustiger is dan je verwacht. Neem een jas mee voor de avond aan het water, want de wind ' +
    'van de rivier is daar kouder dan de dag deed vermoeden. Eet laat, zoals de stad zelf doet.';
  assert.ok(zin.length > VOORAAN + ACHTERAAN + 20, 'lang genoeg voor een voorproef');
  const model = await nepServer((body, res) => {
    if (body.stream) return sse(res, zin.match(/[\s\S]{1,12}/g).map(tekstStuk));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: zin }, finish_reason: 'stop' }] }));
  });
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-chatstroom-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP,
    LOCAL_AI_URL: model.base, LOCAL_AI_MODEL: 'proefmodel', RTG_EXTERNE_AI_UIT: '1' } });
  t.after(async () => { await stop(srv); model.srv.close(); fs.rmSync(TMP, { recursive: true, force: true }); });
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body) });
  const u = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const email = 'stroom' + u + '@voorbeeld.test';
  const reg = await (await post('/api/auth/register', { name: 'Stroom Proef', email, password: 'geheim123',
    geboortedatum: '1985-02-02', pasApp: 'rtg' })).json();
  maakBetaaldRtgTestaccount(TMP, email);
  const token = (await (await post('/api/auth/login', { login: email, password: 'geheim123', pasApp: 'rtg' })).json()).token || reg.token;

  const r = await post('/api/chat/send', { text: 'Wat raad je aan voor Lissabon?', stroom: true }, token);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^application\/x-ndjson/);
  const regels = (await r.text()).trim().split('\n').map(JSON.parse);
  const live = regels.filter(o => o.type === 'tekst').map(o => o.tekst).join('');
  const klaar = regels.find(o => o.type === 'klaar');
  assert.ok(klaar && klaar.ok, JSON.stringify(regels).slice(0, 400));
  const laatste = klaar.messages[klaar.messages.length - 1];
  assert.equal(laatste.from, 'rahul');
  assert.equal(laatste.text, zin);
  assert.ok(live.length > 0, 'er kwam een voorproef');
  assert.ok(zin.startsWith(live), 'de voorproef is een begin van het bewaarde antwoord');

  const gewoon = await post('/api/chat/send', { text: 'En in juni?' }, token);
  assert.match(gewoon.headers.get('content-type'), /^application\/json/);
  assert.equal((await gewoon.json()).ok, true);
});
