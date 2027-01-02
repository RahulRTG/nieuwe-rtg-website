/* Nieuwe toolantwoorden gaan volledig naar het model of stoppen de taak.
   Echte HTTP toetst geen vervolgaanroep; bronuitkomsten en menselijke
   voorstellen blijven intact. Fixtures bewijzen geen productiedomeineffect. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const http = require('node:http'), crypto = require('node:crypto');
const { maakStuur, classificeer, parseSubs } = require('../server/kern/stuur');
const maakLus = require('../server/kern/stuur/lus');
const { toolTekst } = require('../server/kern/stuur/luspakket');
const { planEenKeer } = require('../server/kern/stuur/plankort');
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

/* De leeswijzer, uitgevoerd: volg elke verwijzing en het volledige plan moet er weer staan. */
function voluit(kort) {
  const k = structuredClone(kort), g = k.gedeeld;
  const loop = v => (typeof v === 'string' && /^zie gedeeld\.g\d+$/.test(v) ? loop(g[v.slice(12)])
    : Array.isArray(v) ? v.map(loop) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([n, x]) => [n, loop(x)])) : v);
  const rijen = v => { const x = loop(v); return Array.isArray(x) ? x : x.rijen.map(r => ({ ...x.voorElk, ...r })); };
  const stappen = k.stappen, stap = id => stappen.find(s => s.id === id);
  const gevolgen = rijen(k.gevolg.stappen).map(r => ({ capability: stap(r.id).capability, ...r }));
  const waarborgen = rijen(k.tweeling.waarborgen), { postVoorElk, waarborgen: _w, ...tweeling } = k.tweeling;
  tweeling.scenarios = rijen(k.tweeling.scenarios).map(r => {
    const { capability, afhankelijkVan } = stap(r.id), s = { capability, afhankelijkVan, ...r };
    if (s.gevolg === 'zie gevolg.stappen') {
      const { graad, collecties, verklaring, reden } = gevolgen.find(x => x.id === s.id);
      s.gevolg = { graad, collecties, verklaring, reden };
    }
    if (!s.waarborg) {
      const { voor, ...w } = waarborgen.find(x => x.voor.includes(s.id));
      s.waarborg = { capability: s.capability, ...w, postcondities: w.postcondities.map(p => ({ ...postVoorElk, ...p })) };
    }
    return s;
  });
  const { gedeeld, leeswijzer, ...plan } = k;
  return { ...plan, stappen, gevolg: { ...k.gevolg, stappen: gevolgen }, tweeling };
}
const weegPlan = paden => {
  const { bouw } = require('../server/kern/stuur/plantweeling');
  const { voorspelMet } = require('../server/kern/stuur/gevolgcontract/voorspelling');
  const plan = { doel: 'Mijn reis regelen', uitvoerbaar: true, stappen: paden
    .map((capability, i) => ({ id: 's' + (i + 1), capability, uitkomst: 'Stap ' + (i + 1), afhankelijkVan: i > 1 ? ['s1'] : [], niveau: 'lezen' })) };
  const gevolg = voorspelMet(plan);
  return { ...plan, gevolg, tweeling: bouw(plan, { gevolg }) };
};

test('een plan noemt elk feit een keer: het past, en geen feit of afwijkend scenario verdwijnt', () => {
  const uit = weegPlan(['/api/agenda/mijn', '/api/agenda/toevoegen', '/api/verzonnen/boek']);
  const voor = structuredClone(uit), kort = planEenKeer(uit);
  assert.deepEqual(uit, voor, 'het scherm houdt het volledige plan');
  assert.ok(toolTekst(uit).length < JSON.stringify(uit).length * 0.75, 'de herhaling is weg');
  assert.deepEqual(voluit(kort), voor, 'alles is uit de korte vorm terug te lezen');
  const anders = structuredClone(uit), s = anders.tweeling.scenarios;
  s[1].gevolg.reden = 'wijkt af'; s[2].basis.actueel = true; s[1].waarborg.postcondities[0].getoetst = true;
  const k = planEenKeer(anders);
  assert.deepEqual(voluit(k), anders, 'een afwijking blijft staan, ook naast gelijke buren');
  assert.match(JSON.stringify(k), /wijkt af/);
});

test('uitleg vooraf maakt een gewoon plan niet te groot: vier uitgelegde stappen passen', () => {
  const planStap = require('../server/kern/stuur/lusstap-plan');
  const paden = ['/api/agenda/toevoegen', '/api/agenda/wijzig', '/api/agenda/antwoord', '/api/kantoorpakket/deel'];
  const uit = weegPlan(paden);
  assert.equal(uit.gevolg.verklaring.volledig, 4, 'deze vier dragen echt een volledig gevolgcontract');
  assert.deepEqual(voluit(planEenKeer(uit)), uit);
  const plan = planStap({ input: { doel: 'Mijn week regelen', stappen: paden.map((capability, i) =>
    ({ id: 's' + i, capability, uitkomst: 'De afspraak van deze week staat goed', afhankelijkVan: i ? ['s' + (i - 1)] : [] })) } },
  { wereld: 'member', paden: () => paden, acties: [] });
  assert.equal(plan.uitvoerbaar, true);
  assert.deepEqual(JSON.parse(toolTekst(planStap.modelWeergave(plan))).stappen, plan.stappen, 'per stap leesbaar of een mens ja moet zeggen');
  assert.ok(toolTekst(planStap.modelWeergave(plan)).length <= 6000, 'de echte weg naar het model');
});
