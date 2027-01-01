'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const ctx = require('../server/ai-context');
const OpenAI = require('../server/openai');
const Anthropic = require('../server/anthropic');
const Gemini = require('../server/gemini');
const LocalAI = require('../server/local-ai');
const { maakAI } = require('../server/ai');
const invoer = { messages: [{ role: 'user', content: 'TESTVRAAG' }], max_tokens: 20 };
const antwoord = { choices: [{ message: { content: 'PRIVE-ANTWOORD' }, finish_reason: 'stop' }] };
const ingetrokken = { code: 'AI_BEVOEGDHEID_INGETROKKEN' };
function slot() { let los; const wacht = new Promise(r => { los = r; }); return { wacht, los }; }
function actor() {
  const a = { geldig: true };
  a.req = { session: { key: 'user-test', tier: 'rtg' }, documentAuthority: () => a.geldig };
  a.doe = fn => ctx.inContext({ req: a.req }, fn);
  return a;
}
async function server(t, werk) {
  let aantal = 0;
  const srv = http.createServer((req, res) => {
    req.resume(); req.on('end', () => { aantal++; werk(req, res, aantal); });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.closeAllConnections(); srv.close(); });
  return { baseURL: 'http://127.0.0.1:' + srv.address().port, aantal: () => aantal };
}
const opts = s => ({ baseURL: s.baseURL, apiKey: 'fixture', maxRetries: 0 });
for (const Client of [OpenAI, Anthropic, Gemini]) {
  test(Client.name + ' geeft na intrekking geen lopend antwoord terug', { timeout: 10000 }, async t => {
    const a = actor(), gestart = slot(); let antwoordRes;
    const s = await server(t, (_req, res) => { antwoordRes = res; gestart.los(); });
    const client = new Client(opts(s));
    const bezig = a.doe(() => client.messages.create(invoer));
    const afgewezen = assert.rejects(bezig, ingetrokken);
    await gestart.wacht; a.geldig = false;
    antwoordRes.end(JSON.stringify(antwoord));
    await afgewezen;
    assert.equal(s.aantal(), 1);
  });
  test(Client.name + ' toont geen ruwe foutbody', { timeout: 10000 }, async t => {
    const s = await server(t, (_req, res) => { res.statusCode = 400; res.end('PRIVE-PROVIDER-ECHO'); });
    await assert.rejects(actor().doe(() => new Client(opts(s)).messages.create(invoer)), e => {
      assert.equal(e.status, 400); assert.equal(e.body, undefined);
      assert.doesNotMatch(e.message, /PRIVE/); return true;
    });
  });
}
test('intrekking blokkeert een herhaalpoging vóór verzending', { timeout: 10000 }, async t => {
  const a = actor();
  const s = await server(t, (_req, res) => { a.geldig = false; res.statusCode = 503; res.end('{}'); });
  await assert.rejects(a.doe(() => new OpenAI({ ...opts(s), maxRetries: 1 }).messages.create(invoer)), ingetrokken);
  assert.equal(s.aantal(), 1);
});
test('ingetrokken wachtende aanvraag verlaat de lokale capaciteitsrij zonder verzending', { timeout: 10000 }, async t => {
  const gestart = slot(); let antwoordRes;
  const s = await server(t, (_req, res) => { antwoordRes = res; gestart.los(); });
  const client = new LocalAI({ ...opts(s), model: 'fixture', gelijktijdig: 1 });
  const eerste = actor().doe(() => client.messages.create(invoer));
  await gestart.wacht;
  const a = actor();
  const tweede = a.doe(() => client.messages.create(invoer));
  const afgewezen = assert.rejects(tweede, ingetrokken);
  a.geldig = false;
  antwoordRes.end(JSON.stringify(antwoord));
  await eerste; await afgewezen;
  assert.equal(s.aantal(), 1);
  assert.equal(client.staat().storingen, 0, 'intrekking is geen modelstoring');
  assert.equal(client.staat().bezig, 0);
});
test('intrekking stopt volgende tekststukken en wijkt niet uit', { timeout: 10000 }, async t => {
  const a = actor(), stuk = slot(); let stroom;
  const eerste = await server(t, (_req, res) => {
    stroom = res; res.setHeader('content-type', 'text/event-stream');
    res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: 'eerste' } }] }) + '\n\n');
  });
  const tweede = await server(t, (_req, res) => res.end(JSON.stringify(antwoord)));
  const ai = maakAI({ volgorde: 'openai,claude', openaiKey: 'fixture', anthropicKey: 'fixture',
    openai: opts(eerste), anthropic: opts(tweede) });
  const ontvangen = [];
  const bezig = a.doe(() => ai.messages.create({ ...invoer, opTekst(t) { ontvangen.push(t); stuk.los(); } }));
  const afgewezen = assert.rejects(bezig, ingetrokken);
  await stuk.wacht; a.geldig = false;
  stroom.end('data: ' + JSON.stringify({ choices: [{ delta: { content: 'PRIVE-LATER' } }] }) + '\n\ndata: [DONE]\n\n');
  await afgewezen;
  assert.deepEqual(ontvangen, ['eerste']); assert.equal(tweede.aantal(), 0);
});
test('onbekende, defecte en vervangen authority falen gesloten', () => {
  for (const authority of [undefined, () => undefined, () => Promise.resolve(true), () => { throw new Error('PRIVE'); }]) {
    ctx.inContext({ req: { session: {}, documentAuthority: authority } }, () => {
      assert.throws(ctx.bevoegdheidswacht(), ingetrokken);
    });
  }
  const a = actor(); const wacht = a.doe(() => ctx.bevoegdheidswacht());
  a.req.documentAuthority = () => true;
  assert.throws(wacht, ingetrokken);
});
test('afgesloten verzoek levert geen vervolgantwoord', () => {
  const a = actor(); const wacht = a.doe(() => ctx.bevoegdheidswacht());
  a.req.handeling = { gesloten: true };
  assert.throws(wacht, ingetrokken);
});
test('AI-poort behoudt actuele vertaalbevoegdheid zonder gewone ledenmiddleware', () => {
  const { maakAiPoort } = require('../server/kern/aipoort');
  let sess = { key: 'user-42', tier: 'rtg', account: { id: 42 } };
  const req = { get: () => 'Bearer fixture' };
  assert.equal(maakAiPoort({ resolveSession: () => sess }).magAi(req), true);
  const wacht = ctx.inContext({ req }, () => ctx.bevoegdheidswacht());
  assert.equal(wacht(), true);
  sess = null;
  assert.throws(wacht, ingetrokken);
});
test('ingetrokken niet-streamend verzoek wijkt niet uit', { timeout: 10000 }, async t => {
  const a = actor();
  const eerste = await server(t, (_req, res) => { a.geldig = false; res.statusCode = 503; res.end('PRIVE'); });
  const tweede = await server(t, (_req, res) => res.end(JSON.stringify(antwoord)));
  const ai = maakAI({ volgorde: 'openai,claude', openaiKey: 'fixture', anthropicKey: 'fixture',
    openai: opts(eerste), anthropic: opts(tweede) });
  await assert.rejects(a.doe(() => ai.messages.create(invoer)), ingetrokken);
  assert.equal(tweede.aantal(), 0);
});

for (const Client of [OpenAI, Anthropic, Gemini, LocalAI])
test(Client.name + ' verzendt niets bij HTTP zonder expliciete bevoegdheid', { timeout: 10000 }, async t => {
  const s = await server(t, (_req, res) => res.end(JSON.stringify(antwoord)));
  const client = new Client({ ...opts(s), model: 'fixture' });
  for (const req of [{}, { supplier: { code: 'zaak' } }, { gezin: { code: 'gezin' } },
    { get: () => 'Bearer niet-gecontroleerd' }]) {
    await assert.rejects(ctx.inContext({ req }, () => client.messages.create(invoer)), ingetrokken);
  }
  assert.equal(s.aantal(), 0, 'geen verzending zonder actuele broncontrole');
});

test('broncontrole kan HTTP-gezag alleen beperken en sluit na weigering blijvend', () => {
  for (const controle of [undefined,()=>undefined,()=>Promise.resolve(true),()=>{ throw Error('bron'); }])
    assert.throws(()=>ctx.metBroncontrole(controle,()=>ctx.bevoegdheidswacht()()),ingetrokken);
  assert.throws(()=>ctx.inContext({ req:{} },()=>ctx.metBroncontrole(()=>true,()=>ctx.bevoegdheidswacht()())),ingetrokken);
  let geldig=true;
  const wacht=ctx.metBroncontrole(()=>geldig,()=>ctx.bevoegdheidswacht());
  assert.equal(wacht(),true); geldig=false; assert.throws(wacht,ingetrokken);
  geldig=true; assert.throws(wacht,ingetrokken);
  for (const bronAuthority of [undefined,null,false,'ja'])
    assert.throws(()=>ctx.inContext({ bronAuthority },()=>ctx.metBroncontrole(()=>true,()=>ctx.bevoegdheidswacht()())),ingetrokken);
  assert.throws(()=>ctx.metBroncontrole(()=>false,()=>ctx.metBroncontrole(()=>true,()=>ctx.bevoegdheidswacht()())),ingetrokken);
});
test('een geneste broncontrole behoudt de modelherkomst van het verzoek', () => {
  ctx.inContext({ req:{ documentAuthority:()=>true } },()=> {
    ctx.metBroncontrole(()=>true,()=>ctx.noteerUitvoering('fixture','rtg-server'));
    assert.deepEqual(ctx.uitvoeringen(),[{ aanbieder:'fixture',plaats:'rtg-server' }]);
  });
});

test('een defecte bekende bevoegdheid verdwijnt niet naast een geldige bron', () => {
  for (const naam of ['zaakAuthority', 'officeAuthority', 'aiAuthority', 'schoolAuthority'])
    for (const waarde of [undefined, null, false, 'ja']) {
      const a = actor(); a.req[naam] = waarde;
      assert.throws(() => a.doe(() => ctx.bevoegdheidswacht()()), ingetrokken);
    }
});
test('een verwijderde broncontrole geeft geen lopend providerantwoord vrij', async t => {
  const a = actor(), gestart = slot(); let antwoordRes;
  const context = { req: a.req, bronAuthority: () => true };
  const s = await server(t, (_req, res) => { antwoordRes = res; gestart.los(); });
  const bezig = ctx.inContext(context, () => new OpenAI(opts(s)).messages.create(invoer));
  const afgewezen = assert.rejects(bezig, ingetrokken);
  await gestart.wacht; delete context.bronAuthority;
  antwoordRes.end(JSON.stringify(antwoord));
  await afgewezen;
});
test('een gewijzigde bevoegdheidscontext opent een lopende wacht niet', () => {
  for (const wijzig of [c => { c.req = {}; }, c => { c.req.schoolAuthority = () => true; }]) {
    const a = actor(), context = { req: a.req };
    const wacht = ctx.inContext(context, () => ctx.bevoegdheidswacht());
    assert.equal(wacht(), true); wijzig(context);
    assert.throws(wacht, ingetrokken);
  }
});

for (const Client of [OpenAI, Anthropic, Gemini, LocalAI])
test(Client.name + ' verzendt geen achtergrondwerk zonder expliciete bronbevoegdheid', { timeout: 10000 }, async t => {
  const s = await server(t, (_req, res) => res.end(JSON.stringify(antwoord)));
  const client = new Client({ ...opts(s), model: 'fixture' });
  for (const [naam, context] of [['geen context', null], ['leeg', {}],
    ['alleen IP', { ip: '127.0.0.1' }], ['geen verzoek', { req: null }]]) {
    await t.test(naam, async () => {
      const doe = () => client.messages.create(invoer);
      await assert.rejects(context === null ? doe() : ctx.inContext(context, doe), ingetrokken);
      assert.equal(s.aantal(), 0, 'geen verzending zonder bronbevoegdheid');
    });
  }
});
test('AI-orchestrator wijkt zonder achtergrondbevoegdheid niet uit naar een provider', async t => {
  const s = await server(t, (_req, res) => res.end(JSON.stringify(antwoord)));
  const ai = maakAI({ volgorde: 'openai,claude', openaiKey: 'fixture', anthropicKey: 'fixture',
    openai: opts(s), anthropic: opts(s) });
  await assert.rejects(ai.messages.create(invoer), ingetrokken);
  assert.equal(s.aantal(), 0);
});
test('expliciete achtergrondbron staat verzending toe en intrekking stopt het lopende antwoord', async t => {
  const gestart = slot(); let antwoordRes, geldig = true;
  const s = await server(t, (_req, res) => { antwoordRes = res; gestart.los(); });
  const bezig = ctx.metBroncontrole(() => geldig, () => new OpenAI(opts(s)).messages.create(invoer));
  const afgewezen = assert.rejects(bezig, ingetrokken);
  await gestart.wacht; geldig = false; antwoordRes.end(JSON.stringify(antwoord));
  await afgewezen; assert.equal(s.aantal(), 1);
});
