/* Afgebroken modeluitvoer mag geen tool of voltooiingsclaim worden. Echte
   stuurlus en HTTP; providerantwoorden, sessie en domeinantwoord zijn fixtures. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const http = require('node:http'), crypto = require('node:crypto');
const maakLus = require('../server/kern/stuur/lus');
const { maakStuur, classificeer, parseSubs } = require('../server/kern/stuur');
const openai = require('../server/openai')._intern.naarClaude;
const gemini = require('../server/gemini')._intern.naarClaude;
const PAD = '/api/agenda/mijn';
const tekst = (text, stop_reason = 'end_turn') => ({ stop_reason, content: [{ type: 'text', text }] });
const tool = { type: 'tool_use', id: 'lees', name: 'doe', input: {
  pad: PAD, body: {}, zeker: true, begrepen: 'Lees de eigen agenda' } };
const tools = { stop_reason: 'tool_use', content: [tool] };
function provider(soort, afgebroken, metTool) {
  if (soort === 'openai') return openai({ choices: [{ finish_reason: afgebroken ? 'length' : metTool ? 'tool_calls' : 'stop',
    message: { content: 'Alles geregeld.', tool_calls: metTool ? [{ id: 'lees',
      function: { name: tool.name, arguments: JSON.stringify(tool.input) } }] : [] } }] });
  if (soort === 'gemini') return gemini({ candidates: [{ finishReason: afgebroken ? 'MAX_TOKENS' : 'STOP',
    content: { parts: metTool ? [{ functionCall: { name: tool.name, args: tool.input } }] : [{ text: 'Alles geregeld.' }] } }] });
  return metTool ? { ...tools, stop_reason: afgebroken ? 'max_tokens' : 'tool_use' }
    : tekst('Alles geregeld.', afgebroken ? 'max_tokens' : 'end_turn');
}
async function omgeving(t, antwoord, pad = PAD) {
  let httpCalls = 0, modelCalls = 0;
  const server = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      assert.equal(req.url, pad); httpCalls++;
      res.setHeader('Content-Type', 'application/json'); res.end('{"afspraken":[]}');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const { stuurRoep } = maakStuur({ crypto, app: {} });
  const lus = maakLus({ anthropic: { messages: { create: async input => antwoord(++modelCalls, input) } },
    app: {}, classificeer, parseSubs, stuurPaden: () => Array.isArray(pad) ? pad : [pad], stuurRoep });
  return { telling: () => ({ httpCalls, modelCalls }), run: (vraag = 'Lees mijn agenda') =>
    lus({ session: { key: 'modelgrens-testlid' }, socket: { localPort: server.address().port }, get: () => '' },
      { vraag, wereld: 'member' }) };
}

test('provideradapters bewaren de tokenlimiet ook naast een toolvoorstel', () => {
  for (const soort of ['openai', 'gemini']) for (const metTool of [false, true]) {
    assert.equal(provider(soort, true, metTool).stop_reason, 'max_tokens',
      'De provideradapter moet de tokenlimiet behouden naast tooluitvoer.');
    assert.equal(provider(soort, false, metTool).stop_reason, metTool ? 'tool_use' : 'end_turn');
  }
});

test('afgebroken modelantwoord stopt expliciet zonder uitvoering of automatische herhaling', async t => {
  for (const soort of ['openai', 'gemini', 'claude-vorm']) for (const metTool of [false, true]) {
    const o = await omgeving(t, () => provider(soort, true, metTool));
    const uit = await o.run();
    assert.equal(uit?.onderbroken, true, 'Een afgebroken modelantwoord moet de opdracht expliciet onderbreken.');
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 });
    assert.deepEqual(uit.acties, []); assert.doesNotMatch(uit.tekst, /Alles geregeld/);
  }
});

test('eerdere werkelijke aanroep blijft zichtbaar na afgebroken vervolgantwoord', async t => {
  const o = await omgeving(t, n => n === 1 ? tools : tekst('Alles geregeld.', 'max_tokens'));
  const uit = await o.run();
  assert.equal(uit.onderbroken, true);
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 2 });
  assert.equal(uit.acties.length, 1); assert.equal(uit.acties[0].status, 200);
  assert.equal(uit.acties[0].pad, PAD); assert.doesNotMatch(uit.tekst, /Alles geregeld/);
});

test('afgebroken planner start geen deeltaak, ook niet via de plannerfallback', async t => {
  const o = await omgeving(t, n => n === 1 ? tekst('["Lees agenda"]', 'max_tokens') : tools);
  const uit = await o.run('Plan een complete reis voor 4 personen');
  assert.equal(uit?.onderbroken, true);
  assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 });
});

test('afgebroken deeltaak stopt latere deeltaken en synthese', async t => {
  const o = await omgeving(t, n => n === 1 ? tekst('["Lees agenda", "Bekijk reis"]')
    : n === 2 ? tools : tekst('Alles geregeld.', 'max_tokens'));
  const uit = await o.run('Plan een complete reis voor 4 personen');
  assert.equal(uit.onderbroken, true);
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 3 });
  assert.equal(uit.acties.length, 1);
});

test('afgebroken synthese vervangt geen volledige deeluitkomst', async t => {
  const o = await omgeving(t, n => n === 1 ? tekst('["Lees agenda"]') : n === 2 ? tools
    : n === 3 ? tekst('De bron bevat geen afspraken.') : tekst('Alles geregeld.', 'max_tokens'));
  const uit = await o.run('Plan een complete reis voor 4 personen');
  assert.match(uit.tekst, /De bron bevat geen afspraken/);
  assert.doesNotMatch(uit.tekst, /Alles geregeld/);
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 4 });
});

test('normale tooluitvoer en afsluiting blijven bruikbaar', async t => {
  const o = await omgeving(t, n => n === 1 ? tools : tekst('De bron bevat geen afspraken.'));
  const uit = await o.run();
  assert.equal(uit.onderbroken, undefined);
  assert.equal(uit.tekst, 'De bron bevat geen afspraken.');
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 2 });
});

test('providerstops en ontbrekende eindstatus mogen geen bruikbare toolbatch worden', async t => {
  const gevallen = [];
  for (const finish_reason of ['content_filter', 'onbekend', null, undefined]) {
    gevallen.push(() => openai({ choices: [{ finish_reason, message: { content: 'Alles geregeld.',
      tool_calls: [{ id: 'lees', function: { name: tool.name, arguments: JSON.stringify(tool.input) } }] } }] }));
  }
  for (const finishReason of ['SAFETY', 'RECITATION', 'MALFORMED_FUNCTION_CALL', 'OTHER', 'onbekend', null, undefined]) {
    gevallen.push(() => gemini({ candidates: [{ finishReason, content: { parts: [
      { functionCall: { name: tool.name, args: tool.input } }] } }] }));
  }
  for (const maak of gevallen) {
    const o = await omgeving(t, maak), uit = await o.run();
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 },
      'Een providerstop mag geen domeinaanroep of automatische herhaling veroorzaken.');
    assert.equal(uit?.onderbroken, true);
    assert.deepEqual(uit.acties, []); assert.doesNotMatch(uit.tekst, /Alles geregeld/);
  }
});

test('expliciete afwijkende railstatus stopt zonder lege fallback', async t => {
  for (const stop of ['refusal', 'pause_turn', 'onbekend', '', null]) {
    const o = await omgeving(t, () => ({ ...tools, stop_reason: stop }));
    const uit = await o.run();
    assert.equal(uit?.onderbroken, true, 'Een afwijkende railstatus moet expliciet onderbreken.');
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 });
  }
});

function argumentBatch(soort, invoer) {
  const kaart = { type: 'tool_use', id: 'kaart', name: 'kaart', input: invoer };
  if (soort === 'openai') return openai({ choices: [{ finish_reason: 'tool_calls', message: { tool_calls: [
    { id: tool.id, function: { name: tool.name, arguments: JSON.stringify(tool.input) } },
    { id: kaart.id, function: { name: kaart.name, arguments: invoer } }
  ] } }] });
  if (soort === 'gemini') return gemini({ candidates: [{ finishReason: 'STOP', content: { parts: [
    { functionCall: { name: tool.name, args: tool.input } }, { functionCall: { name: kaart.name, args: invoer } }
  ] } }] });
  return { stop_reason: 'tool_use', content: [tool, kaart] };
}

test('ongeldige toolargumenten blokkeren de hele batch voor de eerste domeinaanroep', async t => {
  const varianten = {
    openai: ['{', '', 'null', '[]', 'false', '42', '"tekst"', null, undefined, {}, 42],
    gemini: [null, [], false, 0, '', 'tekst', 42],
    rail: [null, undefined, [], false, 0, '', 'tekst', 42]
  };
  for (const [soort, waarden] of Object.entries(varianten)) for (const waarde of waarden) {
    const o = await omgeving(t, () => argumentBatch(soort, waarde));
    const uit = await o.run();
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 },
      'Een ongeldige toolbatch mag ook de voorafgaande geldige stap niet uitvoeren.');
    assert.equal(uit?.onderbroken, true); assert.deepEqual(uit.acties, []);
  }
});

test('eerder uitgevoerde stap blijft bewaard maar een volgende ongeldige batch doet niets', async t => {
  const o = await omgeving(t, n => n === 1 ? tools : argumentBatch('openai', '{'));
  const uit = await o.run();
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 2 });
  assert.equal(uit.onderbroken, true); assert.equal(uit.acties.length, 1);
  assert.equal(uit.acties[0].status, 200);
});

test('lege argumentobjecten en weggelaten optionele Gemini-args blijven geldig', async t => {
  for (const soort of ['openai', 'gemini', 'rail']) {
    const batch = argumentBatch(soort, soort === 'openai' ? '{}' : soort === 'gemini' ? undefined : {});
    batch.content = batch.content.slice(1);
    const o = await omgeving(t, n => n === 1 ? batch : tekst('De kaart is opgehaald.'));
    const uit = await o.run();
    assert.equal(uit.onderbroken, undefined);
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 2 });
  }
});

// Een tool-ID koppelt de uitkomst aan precies één aanvraag in deze batch.
// Het is geen domein-idempotentiesleutel of toestemming om iets uit te voeren.
const SCHRIJF = '/api/mediaos/volg';
const schrijf = { ...tool, id: 'eerste', input: { pad: SCHRIJF, body: {}, zeker: true,
  begrepen: 'Volg het gekozen onderwerp voor dit testlid' } };
function identiteitsBatch(soort, id) {
  const content = [schrijf, { type: 'tool_use', id, name: 'kaart', input: {} }];
  if (soort === 'openai') return openai({ choices: [{ finish_reason: 'tool_calls', message: {
    tool_calls: content.map(c => ({ id: c.id, function: { name: c.name, arguments: JSON.stringify(c.input) } }))
  } }] });
  return { stop_reason: 'tool_use', content };
}

test('ontbrekende, ongeldige of dubbele tool-ID blokkeert de hele batch vóór een schrijfpoging', async t => {
  for (const soort of ['openai', 'rail']) for (const id of [undefined, null, '', '  ', 42, {}, [], 'eerste']) {
    const o = await omgeving(t, n => n === 1 ? identiteitsBatch(soort, id) : tekst('Alles geregeld.'), SCHRIJF);
    const uit = await o.run();
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 },
      'Een ongeldige tool-ID mag ook de voorafgaande geldige schrijfstap niet uitvoeren.');
    assert.equal(uit?.onderbroken, true); assert.deepEqual(uit.acties, []);
    assert.doesNotMatch(uit.tekst, /Alles geregeld/);
  }
});

test('eerdere HTTP-uitkomst blijft bewaard wanneer een latere batch dubbele tool-ID heeft', async t => {
  const o = await omgeving(t, n => n === 1 ? { stop_reason: 'tool_use', content: [schrijf] }
    : n === 2 ? identiteitsBatch('rail', 'eerste') : tekst('Alles geregeld.'), SCHRIJF);
  const uit = await o.run();
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 2 });
  assert.equal(uit.onderbroken, true); assert.equal(uit.acties.length, 1);
  assert.equal(uit.acties[0].pad, SCHRIJF); assert.equal(uit.acties[0].status, 200);
});

test('dubbele tool-ID in een deeltaak stopt vervolgtaken en synthese', async t => {
  const o = await omgeving(t, n => n === 1 ? tekst('["Lees agenda", "Bekijk reis"]')
    : n === 2 ? identiteitsBatch('rail', 'eerste') : tekst('Alles geregeld.'), SCHRIJF);
  const uit = await o.run('Plan een complete reis voor 4 personen');
  assert.equal(uit.onderbroken, true);
  assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 2 });
  assert.deepEqual(uit.acties, []);
});

test('verschillende tool-ID koppelt ieder antwoord aan zijn eigen aanvraag', async t => {
  const batch = { stop_reason: 'tool_use', content: [tool, { ...tool, id: 'tweede' }] };
  let ontvangen;
  const o = await omgeving(t, (n, invoer) => {
    if (n === 1) return batch;
    ontvangen = invoer.messages.at(-1).content;
    return tekst('Beide bronnen gelezen.');
  });
  const uit = await o.run();
  assert.equal(uit.onderbroken, undefined);
  assert.deepEqual(o.telling(), { httpCalls: 2, modelCalls: 2 });
  assert.deepEqual(ontvangen.map(c => c.tool_use_id), ['lees', 'tweede']);
  assert.equal(uit.acties.length, 2, 'De ID-controle is geen semantische deduplicatie van domeinacties.');
});


const ongeldigeEnveloppen = [undefined, null, false, 42, 'antwoord', [], {},
  { content: null }, { content: {} }, { content: 'tekst' },
  ...[null, false, 42, 'tekst', [], {}, { type: '' }, { type: 42 },
    { type: 'text' }, { type: 'text', text: null }, { type: 'text', text: {} }]
    .map(c => ({ content: [c], stop_reason: 'end_turn' }))];

test('ongeldige modelenvelop onderbreekt expliciet in plaats van gespreksfallback', async t => {
  for (const antwoord of ongeldigeEnveloppen) {
    const o = await omgeving(t, () => antwoord);
    const uit = await o.run();
    assert.equal(uit?.onderbroken, true, 'Een ongeldige modelenvelop moet expliciet onderbreken.');
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 });
    assert.deepEqual(uit.acties, []);
  }
});

test('ongeldige plannerenvelop start geen fallbackdeeltaak', async t => {
  for (const antwoord of ongeldigeEnveloppen) {
    const o = await omgeving(t, n => n === 1 ? antwoord : n === 2 ? tools : tekst('Alles geregeld.'));
    const uit = await o.run('Plan een complete reis voor 4 personen');
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 },
      'Een ongeldige plannerenvelop mag geen uitvoering starten.');
    assert.equal(uit?.onderbroken, true); assert.deepEqual(uit.acties, []);
  }
});

test('ongeldige tekst naast een geldige tool blokkeert de hele batch', async t => {
  const o = await omgeving(t, n => n === 1 ? { stop_reason: 'tool_use', content: [schrijf,
    { type: 'text', text: { melding: 'Alles geregeld.' } }] } : tekst('Alles geregeld.'), SCHRIJF);
  const uit = await o.run();
  assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 });
  assert.equal(uit?.onderbroken, true); assert.deepEqual(uit.acties, []);
});

test('ongeldige vervolgenvelop bewaart de eerdere werkelijke uitkomst', async t => {
  const o = await omgeving(t, n => n === 1 ? tools : { content: [{ type: 'text', text: {} }] });
  const uit = await o.run();
  assert.equal(uit?.onderbroken, true);
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 2 });
  assert.equal(uit.acties.length, 1); assert.equal(uit.acties[0].status, 200);
  assert.doesNotMatch(uit.tekst, /\[object Object\]/);
});


test('geldige nevenblokken en expliciet lege tekst behouden hun bestaande gedrag', async t => {
  const o = await omgeving(t, n => n === 1 ? { stop_reason: 'tool_use', content: [
    { type: 'thinking', thinking: 'fixture', signature: 'fixture' },
    { type: 'text', text: '' }, tool] } : tekst('De bron is gelezen.'));
  const uit = await o.run();
  assert.equal(uit.onderbroken, undefined);
  assert.equal(uit.tekst, 'De bron is gelezen.');
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 2 });
});

test('tegenstrijdige toolstatus is geen eindantwoord en start geen domeinaanroep', async t => {
  const antwoorden = [tekst('Alles geregeld.', 'tool_use'), { stop_reason: 'tool_use', content: [] },
    ...['end_turn', 'stop_sequence'].map(stop_reason => ({ stop_reason,
      content: [{ type: 'text', text: 'Alles geregeld.' }, schrijf] }))];
  for (const antwoord of antwoorden) {
    const o = await omgeving(t, () => antwoord, SCHRIJF);
    const uit = await o.run();
    assert.equal(uit?.onderbroken, true, 'Tegenstrijdige eindstatus en tools mogen niet stil afronden.');
    assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 });
    assert.deepEqual(uit.acties, []); assert.doesNotMatch(uit.tekst, /Alles geregeld/);
  }
});

test('tegenstrijdige plannerstatus start geen fallbackdeeltaak', async t => {
  const o = await omgeving(t, n => n === 1 ? tekst('["Lees agenda"]', 'tool_use') : tools);
  const uit = await o.run('Plan een complete reis voor 4 personen');
  assert.equal(uit?.onderbroken, true);
  assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 1 });
});

test('tegenstrijdige vervolgstatus behoudt eerdere uitvoering en stopt volgende deeltaken', async t => {
  const o = await omgeving(t, n => n === 1 ? tekst('["Lees agenda", "Bekijk reis"]')
    : n === 2 ? tools : tekst('Alles geregeld.', 'tool_use'));
  const uit = await o.run('Plan een complete reis voor 4 personen');
  assert.equal(uit?.onderbroken, true);
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 3 });
  assert.equal(uit.acties.length, 1); assert.equal(uit.acties[0].pad, PAD);
  assert.equal(uit.acties[0].status, 200); assert.doesNotMatch(uit.tekst, /Alles geregeld/);
});

test('tegenstrijdige synthese vervangt geen bevestigd deelantwoord', async t => {
  const o = await omgeving(t, n => n === 1 ? tekst('["Lees agenda"]') : n === 2 ? tools
    : n === 3 ? tekst('De bron bevat geen afspraken.') : tekst('Alles geregeld.', 'tool_use'));
  const uit = await o.run('Plan een complete reis voor 4 personen');
  assert.match(uit.tekst, /De bron bevat geen afspraken/);
  assert.doesNotMatch(uit.tekst, /Alles geregeld/);
  assert.deepEqual(o.telling(), { httpCalls: 1, modelCalls: 4 });
});


test('de lus kan een compact gewogen plan bespreken zonder betaling of leesactie uit te voeren', async t => {
  const paden = ['/api/agenda/mijn', '/api/pay/saldo'];
  let ontvangen;
  const o = await omgeving(t, (n, input) => {
    if (n === 1) return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'weeg', name: 'plan',
      input: { doel: 'Bereid voor', stappen: paden.map((capability, i) => ({ id: 's' + i, capability })) } }] };
    ontvangen = JSON.parse(input.messages.at(-1).content[0].content);
    return tekst('Het plan staat klaar; de factuurbetaling vraagt uw bevestiging.');
  }, paden);
  const uit = await o.run('Bereid mijn agenda en factuurbetaling voor');
  assert.deepEqual(o.telling(), { httpCalls: 0, modelCalls: 2 }, 'Het compacte plan moet de volgende modelbeurt bereiken.');
  assert.notEqual(uit.onderbroken, true);
  assert.equal(ontvangen.stappen[1].bevestigingNodig, true);
  assert.equal(ontvangen.tweeling.verandertWerkelijkheid, false);
  assert.match(ontvangen.modelweergave, /gedeeld geldt voor elke rij/);
  assert.equal(uit.acties.length, 1);
  assert.equal(uit.acties[0].pad, 'plan');
  assert.ok(Array.isArray(uit.acties[0].plan.tweeling.scenarios[1].waarborg.invarianten));
});
