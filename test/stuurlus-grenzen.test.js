'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakLus = require('../server/kern/stuur/lus');
const { classificeer, parseSubs } = require('../server/kern/stuur/classificatie');

const PAD = '/api/kantoorpakket/mijn';
const tool = (id, name = 'doe', pad = PAD) => ({ type: 'tool_use', id, name,
  input: { pad, body: {}, zeker: true, begrepen: 'Lees mijn eigen documenten' } });
const tools = content => ({ stop_reason: 'tool_use', content });
const einde = { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Ronde gestopt.' }] };

function omgeving(model, opties = {}) {
  const calls = [], berichten = [];
  let ronde = 0;
  const lus = maakLus({ app: {}, classificeer, parseSubs,
    anthropic: { messages: { create: async input => {
      berichten.push(input); return model(++ronde, input);
    } } },
    stuurPaden: opties.paden || (() => [PAD]),
    stuurRoep: async (req, pad) => { calls.push(pad); return { status: 200, antwoord: { documenten: [] } }; }
  });
  return { calls, berichten, run: extra => lus({ session: { key: 'alleen-testlid' } }, {
    vraag: 'Lees mijn documenten', wereld: 'member', ...extra
  }) };
}

test('een onbekende toolnaam wordt nooit als doe uitgevoerd', async () => {
  const o = omgeving(n => n === 1 ? tools([tool('onbekend', 'zelfbedachte_tool')]) : einde);
  const uit = await o.run();
  assert.deepEqual(o.calls, []);
  assert.ok(uit);
  assert.match(JSON.stringify(o.berichten), /ONBEKEND_GEREEDSCHAP/);
});

test('een vraaggebonden versmalling geldt ook bij doe, zonder voorafgaande kaart', async () => {
  const o = omgeving(n => n === 1 ? tools([tool('buiten-vraag')]) : einde);
  await o.run({ filter: () => false });
  assert.deepEqual(o.calls, [], 'de algemene rol-allowlist is geen toestemming binnen deze vraag');
});

test('de actuele kaart wordt tussen twee toolaanroepen opnieuw gecontroleerd', async () => {
  let beschikbaar = true;
  const o = omgeving(n => {
    if (n === 1) return tools([tool('kaart', 'kaart')]);
    if (n === 2) { beschikbaar = false; return tools([tool('na-intrekking')]); }
    return einde;
  }, { paden: () => beschikbaar ? [PAD] : [] });
  await o.run();
  assert.deepEqual(o.calls, [], 'een eerdere kaart geeft geen blijvend uitvoeringsrecht');
});

test('veel tools in een modelantwoord kunnen het budget van vier handelingen niet overschrijden', async () => {
  const o = omgeving(n => n === 1 ? tools(Array.from({ length: 20 }, (_, i) => tool('taak-' + i))) : einde);
  const uit = await o.run();
  assert.equal(o.calls.length, 4);
  assert.equal(uit.stappen, 4);
  assert.match(uit.tekst, /niet afgerond|budget/i);
});

test('provideruitval na een aanroep bewaart de uitkomst en valt niet terug op een nieuwe route', async () => {
  const o = omgeving(n => {
    if (n === 1) return tools([tool('lezen')]);
    throw new Error('testprovider niet beschikbaar');
  });
  const uit = await o.run();
  assert.ok(uit, 'null zou de aanroeper een tweede interpretatiepad laten proberen');
  assert.equal(uit.acties.length, 1);
  assert.equal(uit.acties[0].pad, PAD);
  assert.deepEqual(o.calls, [PAD]);
  assert.match(uit.tekst, /onderbroken|niet afgerond/i);
});
