/* Nieuwe toolantwoorden gaan volledig naar het model of stoppen de taak.
   Echte HTTP toetst geen vervolgaanroep; bronuitkomsten en menselijke
   voorstellen blijven intact. Fixtures bewijzen geen productiedomeineffect. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const http = require('node:http'), crypto = require('node:crypto');
const { maakStuur, classificeer, parseSubs } = require('../server/kern/stuur');
const maakLus = require('../server/kern/stuur/lus');
const { toolTekst, planEenKeer } = require('../server/kern/stuur/luspakket');
const einde = { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Alles volledig verwerkt.' }] };
const doe = pad => ({ type: 'tool_use', id: 'eerste', name: 'doe',
  input: { pad, body: {}, zeker: true, begrepen: 'Verwerk mijn eigen onderwerp' } });

test('toolantwoord past exact of wordt geheel geweigerd, nooit halverwege JSON', () => {
  const uit = { tekst: '' };
  uit.tekst = 'x'.repeat(6000 - JSON.stringify(uit).length);
  assert.equal(toolTekst(uit), JSON.stringify(uit));
  const voor = structuredClone(uit);
  uit.tekst += 'x';
  assert.throws(() => toolTekst(uit), { code: 'TOOLANTWOORD_TE_GROOT' });
  assert.equal(uit.tekst, voor.tekst + 'x', 'de bron blijft intact');
  assert.throws(() => toolTekst({ tekst: '\\"'.repeat(3000) }), { code: 'TOOLANTWOORD_TE_GROOT' },
    'de grens telt de geserialiseerde tekst, inclusief JSON-escaping');
});

test('echte HTTP: groot antwoord stopt dezelfde batch en bewaart de eerste route-uitkomst', async t => {
  let calls = [], antwoord;
  const server = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      calls.push(req.url); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(antwoord));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const { stuurRoep } = maakStuur({ crypto, app: {} });
  for (const vraag of ['Verwerk mijn onderwerp', 'Plan een complete reis voor 4 personen']) {
    const zwaar = classificeer(vraag).zwaar;
    for (const [pad, fout] of [['/api/agenda/mijn', false], ['/api/agenda/mijn', true], ['/api/mediaos/volg', false]]) {
      calls = []; let modelcalls = 0;
      antwoord = { tekst: 'x'.repeat(6100), ...(fout ? { error: 'Fout achter de oude afkapgrens' } : { ok: true }) };
      const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep, stuurPaden: () => [pad],
        anthropic: { messages: { create: async () => {
          modelcalls++;
          if (zwaar && modelcalls === 1) return { content: [{ type: 'text', text: '["Eerste stap", "Volgende stap"]' }] };
          return modelcalls === (zwaar ? 2 : 1)
            ? { stop_reason: 'tool_use', content: [doe(pad), { ...doe(pad), id: 'vervolg' }] } : einde;
        } } } });
      const uit = await lus({ session: { key: 'antwoordgrens-testlid' }, socket: { localPort: server.address().port }, get: () => '' },
        { vraag, wereld: 'member' });
      assert.equal(calls.length, 1, 'Een te groot toolantwoord mag geen vervolgaanroep veroorzaken.');
      assert.equal(modelcalls, zwaar ? 2 : 1, 'geen volgende modelbeurt, deeltaak of synthese');
      assert.equal(uit.onderbroken, true); assert.equal(uit.stappen, 1); assert.equal(uit.acties.length, 1);
      assert.equal(uit.acties[0].status, 200);
      assert.equal(!!uit.acties[0].mislukt, fout, 'afkappen mag de echte route-uitkomst niet herschrijven');
      assert.match(uit.tekst, /te groot/); assert.doesNotMatch(uit.tekst, /Alles volledig verwerkt/);
    }
  }
});

test('te grote kaart stopt ook zonder domeinactie en valt niet terug op een tweede interpretatie', async () => {
  let modelcalls = 0, calls = 0;
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep: async () => { calls++; },
    stuurPaden: () => Array.from({ length: 400 }, (_, i) => '/api/agenda/mijn?synthetische-kaart=' + i),
    anthropic: { messages: { create: async () => ++modelcalls === 1
      ? { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'kaart', name: 'kaart', input: { alles: true } }] } : einde } } });
  const uit = await lus({ session: { key: 'kaartgrens-testlid' } }, { vraag: 'Toon mijn mogelijkheden', wereld: 'member' });
  assert.ok(uit, 'een expliciete onderbreking mag geen null voor een fallback worden');
  assert.equal(uit.onderbroken, true); assert.equal(modelcalls, 1); assert.equal(calls, 0);
  assert.deepEqual(uit.acties, []); assert.match(uit.tekst, /te groot/);
});

test('klein antwoord bereikt de volgende modelbeurt volledig en bytegelijk', async () => {
  const antwoord = { status: 200, antwoord: { tekst: 'Volledig', slot: 'Ook het laatste veld' } };
  let modelcalls = 0, ontvangen;
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep: async () => antwoord,
    stuurPaden: () => ['/api/agenda/mijn'], anthropic: { messages: { create: async input => {
      if (++modelcalls === 1) return { stop_reason: 'tool_use', content: [doe('/api/agenda/mijn')] };
      ontvangen = input.messages.at(-1).content[0].content; return einde;
    } } } });
  const uit = await lus({ session: { key: 'klein-testlid' } }, { vraag: 'Lees mijn agenda', wereld: 'member' });
  assert.equal(ontvangen, JSON.stringify(antwoord)); assert.equal(uit.onderbroken, undefined);
});

test('groot voorstel blijft exact voor de mens beschikbaar en wordt niet stil uitgevoerd of ingetrokken', async t => {
  const ontvangen = [];
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', x => { body += x; });
    req.on('end', () => { ontvangen.push(JSON.parse(body)); res.setHeader('Content-Type', 'application/json'); res.end('{"ok":true}'); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const stuur = maakStuur({ crypto, app: {} }), pad = '/api/kantoorpakket/maak';
  const body = { titel: 'Volledig voorstel', tekst: 'x'.repeat(6100), slot: 'Ook dit hoort bij het akkoord' };
  let modelcalls = 0;
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep: stuur.stuurRoep,
    stuurPaden: () => [pad], anthropic: { messages: { create: async () => ++modelcalls === 1
      ? { stop_reason: 'tool_use', content: [{ ...doe(pad), input: { ...doe(pad).input, body } }] } : einde } } });
  const req = { session: { key: 'voorstelgrens-testlid' }, socket: { localPort: server.address().port }, get: () => '' };
  const uit = await lus(req, { vraag: 'Maak mijn document', wereld: 'member' });
  assert.equal(uit.onderbroken, true); assert.equal(modelcalls, 1); assert.equal(ontvangen.length, 0);
  const voorstel = uit.acties[0].goedkeuring;
  assert.deepEqual(voorstel.body, body);
  assert.equal((await stuur.stuurBevestig(req, voorstel.id, 'member')).status, 200);
  assert.deepEqual(ontvangen, [body]);
  assert.equal((await stuur.stuurBevestig(req, voorstel.id, 'member')).status, 404);
  assert.equal(ontvangen.length, 1);
});

test('een plan noemt elk feit een keer: het past, en geen feit of afwijkend scenario verdwijnt', () => {
  const { bouw } = require('../server/kern/stuur/plantweeling');
  const { voorspelMet } = require('../server/kern/stuur/gevolgcontract/voorspelling');
  const plan = { doel: 'Mijn reis regelen', uitvoerbaar: true, stappen: ['/api/agenda/mijn', '/api/agenda/toevoegen', '/api/verzonnen/boek']
    .map((capability, i) => ({ id: 's' + (i + 1), capability, uitkomst: 'Stap ' + (i + 1), afhankelijkVan: [], niveau: 'lezen' })) };
  const gevolg = voorspelMet(plan), uit = { ...plan, gevolg, tweeling: bouw(plan, { gevolg }) };
  const voor = structuredClone(uit), kort = planEenKeer(uit);
  assert.deepEqual(uit, voor, 'het scherm houdt het volledige plan');
  assert.ok(toolTekst(uit).length < JSON.stringify(uit).length * 0.75, 'de herhaling is weg');
  const terug = kort.tweeling.scenarios.map(s => {
    const g = kort.gevolg.stappen.find(x => x.id === s.id), w = kort.tweeling.waarborgen.find(x => x.voor.includes(s.id));
    assert.equal(s.gevolg, 'zie gevolg.stappen');
    return { ...s, basis: kort.tweeling.basis, waarborg: { capability: s.capability, ...w.waarborg },
      gevolg: { graad: g.graad, collecties: g.collecties, verklaring: g.verklaring, reden: g.reden } };
  });
  assert.deepEqual(terug, voor.tweeling.scenarios, 'alles is uit de korte vorm terug te lezen');
  const anders = structuredClone(uit); anders.tweeling.scenarios[1].gevolg.reden = 'wijkt af'; anders.tweeling.scenarios[2].basis.actueel = true;
  const k = planEenKeer(anders).tweeling;
  assert.equal(k.scenarios[1].gevolg.reden, 'wijkt af'); assert.equal(k.scenarios[2].basis.actueel, true); assert.equal(k.basis, undefined);
});
