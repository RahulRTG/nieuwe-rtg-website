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
  for (const naam of ['zaakAuthority', 'officeAuthority', 'aiAuthority', 'schoolAuthority', 'techAuthority'])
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

test('technische AI bindt echte beheerrechten en stopt na logout zonder terugvalopslag', { timeout: 45000 }, async t => {
  const { startServer, stop } = require('./helper');
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-techniek-ai-bron-'));
  let pauze = null, nummer = 0;
  const s = await server(t, (_req, res) => {
    const tekst = 'PRIVE-TECHNIEK-ANTWOORD\n```json\n' + JSON.stringify({ contract: {
      titel: 'SYNTHETISCH-' + (++nummer), tekst: 'Synthetische contracttekst uitsluitend voor deze proef.'
    } }) + '\n```';
    const klaar = () => res.end(JSON.stringify({ choices: [{ message: { content: tekst }, finish_reason: 'stop' }] }));
    if (pauze) { pauze.klaar = klaar; pauze.gestart.resolve(); } else klaar();
  });
  let app;
  t.after(async () => { if (pauze?.klaar) pauze.klaar(); if (app) await stop(app); fs.rmSync(dir, { recursive: true, force: true }); });
  app = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '', RTG_AI_UIT: '0',
    LOCAL_AI_URL: s.baseURL, LOCAL_AI_MODEL: 'synthetic-fixture', RTG_EXTERNE_AI_UIT: '1' } });
  const post = async (pad, body, token, method = 'POST') => {
    const r = await fetch(app.base + '/api/' + pad, { method, headers: {
      'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
    }, ...(method === 'POST' ? { body: JSON.stringify(body || {}) } : {}) });
    return { status: r.status, body: await r.json() };
  };
  const login = async () => {
    const r = await post('auth/login', { login: 'Rahul', password: 'Imran', pasApp: 'business' });
    assert.equal(r.status, 200); assert.ok(r.body.token); return r.body.token;
  };
  for (const [pad, body] of [
    ['boardroom/ai', { vraag: 'Maak een synthetisch voorstel.' }],
    ['techniek/moderniseer', { verzoek: 'Maak een synthetisch onderhoudsvoorstel.' }],
    ['techniek/functie/ai', { vraag: 'Maak een synthetisch functievoorstel.' }],
    ['boardroom/onboarding/ai', { opdracht: 'Voeg controleveld toe.' }]
  ]) await t.test(pad, async () => {
    let token = await login();
    const eerst = await post(pad, body, token);
    assert.equal(eerst.status, 200);
    assert.match(JSON.stringify(eerst.body), /PRIVE-TECHNIEK-ANTWOORD/, 'de geautoriseerde route moet werkelijk het model gebruiken');
    const lees = async () => {
      const r = pad.includes('onboarding') ? await post('boardroom/onboarding', {}, token)
        : await post('techniek/status', null, token, 'GET');
      assert.equal(r.status, 200, 'de controle leest werkelijk de beschermde beheerstand');
      if (pad.includes('moderniseer')) {
        assert.ok(Array.isArray(r.body.moderniseringen) && r.body.moderniseringen.length > 0);
        assert.match(r.body.moderniseringen.at(0).door, /^user-\d+$/, 'audit gebruikt de interne actor, geen kluisnaam');
      }
      return r;
    };
    const voor = (await lees()).body;
    pauze = { gestart: Promise.withResolvers(), klaar: null };
    const lopend = post(pad, body, token);
    const bereikt = await Promise.race([pauze.gestart.promise.then(() => 'model'), lopend.then(() => 'vroeg antwoord')]);
    assert.equal(bereikt, 'model');
    assert.equal((await post('logout', {}, token)).status, 200);
    pauze.klaar(); pauze = null;
    const geweigerd = await lopend;
    assert.equal(geweigerd.status, 403, 'een ingetrokken technische sessie mag geen fallback of antwoord krijgen');
    assert.doesNotMatch(JSON.stringify(geweigerd.body), /PRIVE-TECHNIEK-ANTWOORD/);
    token = await login();
    const na = (await lees()).body;
    if (pad.includes('onboarding')) assert.deepEqual(na.config, voor.config, 'geen model- of regelwijziging na intrekking');
    if (pad.includes('moderniseer')) assert.deepEqual(na.moderniseringen, voor.moderniseringen, 'geen voorstel opslaan na intrekking');
  });
});

for (const soort of ['eigenaar', 'manager']) for (const intrek of [false, true]) for (const storing of [false, true])
for (const wijziging of [null, 'velden', 'contract'])
test('onboarding hercontroleert ' + soort + ', intrekking=' + intrek + ', modelfout=' + storing + ', bron=' + wijziging, async () => {
  const gestart = Promise.withResolvers(), vrij = Promise.withResolvers(), routes = {};
  const db = { data: {} }; let magBeheren = true, saves = 0;
  const onboarding = require('../server/kern/onboarding').maakOnboarding({ db, save() { saves++; },
    crypto: require('node:crypto'), accounts: {}, schoon: (v, n) => String(v || '').slice(0, n),
    anthropic: { messages: { async create() {
      gestart.resolve(); await vrij.promise;
      if (storing) throw new Error('Synthetische modelstoring');
      return { content: [{ text: 'SYNTHETISCH\n```json\n{"contract":{"titel":"NIEUWE TITEL"}}\n```' }] };
    } } } });
  require('../server/routes/onboarding')({ app: { post(p, ...f) { routes[p] = f.at(-1); } },
    express: { json: () => (_req, _res, next) => next() }, auth() {}, supplierAuth() {},
    managerOnly: () => magBeheren, eigenaar: { isEigenaar: () => magBeheren }, accounts: {}, onboarding });
  const req = { body: { opdracht: 'Voeg controleveld toe.', manager: true },
    session: { account: { id: 17 } }, supplier: { code: 'TEST' },
    documentAuthority: () => true,
    zaakAuthority: opties => !opties?.manager || magBeheren };
  const res = { code: 200, status(v) { this.code = v; return this; }, json(v) { this.body = v; return this; } };
  const pad = soort === 'eigenaar' ? '/api/onboarding/config/ai' : '/api/supplier/onboarding/ai';
  const scope = soort === 'eigenaar' ? 'rtg' : 'TEST';
  const bezig = ctx.inContext({ req }, () => routes[pad](req, res));
  await gestart.promise;
  if (wijziging) {
    const nieuw = wijziging === 'velden' ? { velden: [{ id: 'behouden', label: 'Handmatig veld', type: 'text', voorWie: ['guest'], moment: 'later' }] }
      : { contract: { titel: 'Handmatig aangepast contract' } };
    onboarding.zetConfig(scope, nieuw);
    assert.equal(saves, 1, 'de gelijktijdige beheerwijziging is daadwerkelijk opgeslagen');
  }
  const voor = JSON.stringify(db.data), eerder = saves;
  if (intrek) magBeheren = false; vrij.resolve(); await bezig;
  assert.equal(res.code, intrek ? 403 : wijziging ? 409 : 200);
  if (intrek || wijziging) {
    assert.equal(saves, eerder); assert.equal(JSON.stringify(db.data), voor);
    assert.doesNotMatch(JSON.stringify(res.body), /SYNTHETISCH|NIEUWE TITEL/);
  } else {
    assert.equal(saves, 1, 'positieve controle bereikt werkelijk de bestaande configuratieschrijver');
    assert.ok(db.data.onboarding.scopes[soort === 'eigenaar' ? 'rtg' : 'TEST']);
  }
});

for (const storing of [false, true]) for (const intrek of [false, true])
test('functie-assistent bewaakt model en terugval, storing=' + storing + ', intrekking=' + intrek, async () => {
  const routes = {}, gestart = Promise.withResolvers(), vrij = Promise.withResolvers();
  let geldig = true;
  require('../server/routes/techniek/functie')({
    app: { post(pad, ...handlers) { routes[pad] = handlers.at(-1); } },
    techAuth() {}, eigenaarAlleen() {}, staat: () => ({ functies: {}, zekeringen: {} }),
    anthropic: { messages: { async create() {
      gestart.resolve(); await vrij.promise;
      if (storing) throw new Error('SYNTHETISCHE MODELSTORING');
      return { content: [{ text: 'SYNTHETISCH MODELANTWOORD' }] };
    } } }
  });
  const req = { body: { vraag: 'zet de salon uit' }, techAuthority: () => geldig };
  const res = { json(body) { this.body = body; } };
  const bezig = ctx.inContext({ req }, () => routes['/api/techniek/functie/ai'](req, res));
  const geweigerd = intrek ? assert.rejects(bezig, ingetrokken) : bezig;
  await gestart.promise; geldig = !intrek; vrij.resolve(); await geweigerd;
  if (intrek) assert.equal(res.body, undefined, 'ook de lokale terugval verlaat de ingetrokken aanvraag niet');
  else {
    assert.equal(res.body.bron, storing ? 'ingebouwd' : 'ai');
    assert.ok(res.body.antwoord);
  }
});

function achterlopendeActor() {
  const a = { geldig: true, lezingen: 0 };
  const controle = () => true; // De lokale cache heeft de intrekking nog niet ontvangen.
  controle.ververs = async () => { a.lezingen++; await Promise.resolve(); return a.geldig; };
  a.req = { documentAuthority: controle };
  a.doe = fn => ctx.inContext({ req: a.req }, fn);
  return a;
}
for (const Client of [OpenAI, Anthropic, Gemini, LocalAI]) {
  test(Client.name + ' leest de actuele bron vóór verzending ondanks een geldige lokale cache', async t => {
    const a = achterlopendeActor(); a.geldig = false;
    const s = await server(t, (_req, res) => res.end(JSON.stringify(antwoord)));
    await assert.rejects(a.doe(() => new Client({ ...opts(s), model: 'synthetic-fixture' }).messages.create(invoer)), ingetrokken);
    assert.equal(s.aantal(), 0);
    assert.ok(a.lezingen > 0);
  });
  test(Client.name + ' herleest na modelwacht zonder intrekkingsnotificatie', async t => {
    const a = achterlopendeActor(), gestart = Promise.withResolvers(); let response;
    const s = await server(t, (_req, res) => { response = res; gestart.resolve(); });
    const bezig = a.doe(() => new Client({ ...opts(s), model: 'synthetic-fixture' }).messages.create(invoer));
    const geweigerd = assert.rejects(bezig, ingetrokken);
    await gestart.promise; a.geldig = false; response.end(JSON.stringify(antwoord));
    await geweigerd;
    assert.equal(s.aantal(), 1);
    assert.ok(a.lezingen >= 2);
  });
}
test('herhaalpoging herleest de bron zonder notificatie', async t => {
  const a = achterlopendeActor();
  const s = await server(t, (_req, res) => { a.geldig = false; res.statusCode = 503; res.end('{}'); });
  await assert.rejects(a.doe(() => new OpenAI({ ...opts(s), maxRetries: 1 }).messages.create(invoer)), ingetrokken);
  assert.equal(s.aantal(), 1);
});
test('streamstuk herleest de bron voordat het de gebruiker bereikt', async t => {
  const a = achterlopendeActor(), gestart = Promise.withResolvers(); let response;
  const frame = tekst => 'data: ' + JSON.stringify({ choices: [{ delta: { content: tekst } }] }) + '\n\n';
  const s = await server(t, (_req, res) => {
    response = res; res.setHeader('content-type', 'text/event-stream'); res.write(frame('eerste'));
  });
  const ontvangen = [];
  const bezig = a.doe(() => new OpenAI(opts(s)).messages.create({ ...invoer,
    opTekst(tekst) { ontvangen.push(tekst); gestart.resolve(); } }));
  const geweigerd = assert.rejects(bezig, ingetrokken);
  await gestart.promise; a.geldig = false; response.end(frame('PRIVE-LATER') + 'data: [DONE]\n\n');
  await geweigerd;
  assert.deepEqual(ontvangen, ['eerste']);
});

for (const actie of ['vervangen', 'verwijderen'])
test('lopende AI kan de asynchrone broncontrole niet ' + actie, async t => {
  const a = achterlopendeActor(), gestart = Promise.withResolvers(); let response;
  const s = await server(t, (_req, res) => { response = res; gestart.resolve(); });
  const bezig = a.doe(() => new OpenAI(opts(s)).messages.create(invoer));
  const geweigerd = assert.rejects(bezig, ingetrokken);
  await gestart.promise;
  if (actie === 'vervangen') a.req.documentAuthority.ververs = async () => true;
  else delete a.req.documentAuthority.ververs;
  response.end(JSON.stringify(antwoord)); await geweigerd;
});
test('lokale capaciteitsrij leest de actuele bron voordat de tweede vraag wordt verstuurd', async t => {
  const gestart = Promise.withResolvers(); let response;
  const s = await server(t, (_req, res) => { response = res; gestart.resolve(); });
  const client = new LocalAI({ ...opts(s), model: 'synthetic-fixture', gelijktijdig: 1 });
  const eerste = actor().doe(() => client.messages.create(invoer));
  await gestart.promise;
  const a = achterlopendeActor();
  const tweede = a.doe(() => client.messages.create(invoer));
  const geweigerd = assert.rejects(tweede, ingetrokken);
  a.geldig = false; response.end(JSON.stringify(antwoord));
  await eerste; await geweigerd;
  assert.equal(s.aantal(), 1);
});
test('een verlopen transport levert na een trage broncontrole geen laat tekststuk', { timeout: 10000 }, async t => {
  const binnen = Promise.withResolvers(), vrij = Promise.withResolvers(), gesloten = Promise.withResolvers();
  let lezingen = 0;
  const controle = () => true;
  controle.ververs = async () => {
    if (++lezingen > 1) { binnen.resolve(); await vrij.promise; }
    return true;
  };
  const s = await server(t, (_req, res) => {
    res.on('close', gesloten.resolve);
    res.setHeader('content-type', 'text/event-stream');
    res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: 'TE-LAAT' } }] }) + '\n\n');
  });
  const ontvangen = [];
  const bezig = ctx.inContext({ req: { documentAuthority: controle } }, () =>
    new OpenAI({ ...opts(s), timeout: 1000 }).messages.create({ ...invoer, opTekst: t => ontvangen.push(t) }));
  const geweigerd = assert.rejects(bezig, { code: 'ETIMEDOUT' });
  await binnen.promise; await gesloten.promise; vrij.resolve(); await geweigerd;
  assert.deepEqual(ontvangen, []);
});

for (const [soort, ververs] of [
  ['onbekend', async () => undefined],
  ['storing', async () => { throw new Error('PRIVE-BRONDETAIL'); }],
  ['geen functie', true]
]) test('onzekere asynchrone AI-bron verstuurt niets: ' + soort, async t => {
  const a = achterlopendeActor(); a.req.documentAuthority.ververs = ververs;
  const s = await server(t, (_req, res) => res.end(JSON.stringify(antwoord)));
  await assert.rejects(a.doe(() => new OpenAI(opts(s)).messages.create(invoer)), e => {
    assert.equal(e.code, ingetrokken.code); assert.doesNotMatch(e.message, /PRIVE-BRONDETAIL/); return true;
  });
  assert.equal(s.aantal(), 0);
});

for (const genest of [false, true]) {
  const broncontext = (bron, fn) => ctx.metBroncontrole(bron, () => genest ? ctx.metBroncontrole(() => true, fn) : fn());
  test('aanvullende bron herleest vóór modelverzending, genest=' + genest, async t => {
    const bron = () => true;
    bron.ververs = async () => false;
    const s = await server(t, (_req, res) => res.end(JSON.stringify(antwoord)));
    await assert.rejects(broncontext(bron, () => new OpenAI(opts(s)).messages.create(invoer)), ingetrokken);
    assert.equal(s.aantal(), 0);
  });
  test('aanvullende bron herleest na modelwacht, genest=' + genest, async t => {
    let geldig = true, lezingen = 0;
    const bron = () => true;
    bron.ververs = async () => { lezingen++; return geldig; };
    const s = await server(t, (_req, res) => { geldig = false; res.end(JSON.stringify(antwoord)); });
    await assert.rejects(broncontext(bron, () => new OpenAI(opts(s)).messages.create(invoer)), ingetrokken);
    assert.equal(s.aantal(), 1);
    assert.ok(lezingen >= 2);
  });
}
for (const wijziging of ['vervangen', 'verwijderen', 'storing', 'onbekend'])
test('bronverversing sluit blijvend bij ' + wijziging, async () => {
  const bron = () => true;
  bron.ververs = async () => true;
  const wacht = ctx.metBroncontrole(bron, () => ctx.metBroncontrole(() => true, () => ctx.bevoegdheidswacht()));
  assert.equal(await wacht.actueel(), true);
  if (wijziging === 'verwijderen') delete bron.ververs;
  else bron.ververs = wijziging === 'storing' ? async () => { throw Error('PRIVE'); }
    : wijziging === 'onbekend' ? async () => undefined : async () => true;
  await assert.rejects(wacht.actueel(), ingetrokken);
  await assert.rejects(wacht.actueel(), ingetrokken);
});

for (const ververs of [true, async () => undefined, async () => { throw Error('PRIVE'); }])
test('ongeldige aanvullende verversing wordt niet als toestemming behandeld', async () => {
  const bron = Object.assign(() => true, { ververs });
  const wacht = ctx.metBroncontrole(bron, () => ctx.bevoegdheidswacht());
  await assert.rejects(wacht.actueel(), e => e.code === ingetrokken.code && !e.message.includes('PRIVE'));
});
test('vervanging tijdens geneste bronverversing sluit de lopende aanroep', async () => {
  const gestart = Promise.withResolvers(), vrij = Promise.withResolvers();
  const bron = Object.assign(() => true, { ververs: async () => { gestart.resolve(); await vrij.promise; return true; } });
  const wacht = ctx.metBroncontrole(bron, () => ctx.metBroncontrole(() => true, () => ctx.bevoegdheidswacht()));
  const geweigerd = assert.rejects(wacht.actueel(), ingetrokken);
  await gestart.promise; bron.ververs = async () => true; vrij.resolve(); await geweigerd;
});
