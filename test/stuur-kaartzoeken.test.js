/* Gericht ontdekken via de bestaande resolver en actuele kaart. Echte HTTP
   bewijst de verbinding met de stuurlus; model en domeinantwoord zijn fixtures. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const http = require('node:http'), crypto = require('node:crypto');
const maakStap = require('../server/kern/stuur/lusstap');
const maakLus = require('../server/kern/stuur/lus');
const { maakStuur, classificeer, parseSubs } = require('../server/kern/stuur');
const { resolveer } = require('../server/kern/stuur/resolver');
const { TOOLS } = require('../server/kern/stuur/gereedschap');
const PAD = '/api/agenda/mijn';
const ANDERE = Array.from({ length: 400 }, (_, i) => '/api/synthetische-lange-capability/onderdeel-' + i);
const kaart = input => ({ name: 'kaart', input });
function omgeving() {
  let paden = [PAD, ...ANDERE], opgehaald = 0, uitgevoerd = 0;
  const acties = [];
  const stap = maakStap({ stuurRoep: async () => { uitgevoerd++; },
    vuil: { bronnen: () => [], meldToolantwoord: () => {} } });
  return { zet: waarde => { paden = waarde; }, telling: () => ({ opgehaald, uitgevoerd }), acties,
    run: t => stap.voerUit({}, t, { wereld: 'member', kaartVraag: 'qqqq',
      paden: () => { opgehaald++; return paden; }, acties, ctxWoorden: [] }) };
}

test('echte stuurlus vindt een route gericht zonder de te grote volledige kaart te laden', async t => {
  let domeincalls = 0, modelcalls = 0;
  const server = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      assert.equal(req.url, PAD); domeincalls++;
      res.setHeader('Content-Type', 'application/json'); res.end('{"afspraken":[],"bron":"synthetische-agenda"}');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const { stuurRoep } = maakStuur({ crypto, app: {} });
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep, stuurPaden: () => [PAD, ...ANDERE],
    anthropic: { messages: { create: async input => {
      modelcalls++;
      if (modelcalls === 1) return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'zoek',
        name: 'kaart', input: { zoek: 'agenda' } }] };
      const uit = JSON.parse(input.messages.at(-1).content[0].content);
      if (modelcalls === 2) {
        assert.deepEqual(uit.paden, [PAD]);
        return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'lees', name: 'doe',
          input: { pad: PAD, body: {}, zeker: true, begrepen: 'Lees de eigen agenda' } }] };
      }
      assert.equal(uit.antwoord.bron, 'synthetische-agenda');
      return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Er zijn geen afspraken in deze bron.' }] };
    } } } });
  const uit = await lus({ session: { key: 'zoek-testlid' }, socket: { localPort: server.address().port }, get: () => '' },
    { vraag: 'Help mij verder', wereld: 'member' });
  assert.equal(domeincalls, 1, 'Een gerichte kaart moet de passende route bereikbaar maken.');
  assert.equal(modelcalls, 3); assert.equal(uit.onderbroken, undefined);
  assert.equal(uit.acties.length, 1); assert.equal(uit.acties[0].pad, PAD);
});

test('zoekvraag heeft een runtimegrens en mag niet tegelijk alles vragen', async () => {
  const o = omgeving();
  for (const zoek of [null, [], {}, 42, true, '', '  ', 'a'.repeat(201)]) {
    const uit = await o.run(kaart({ zoek }));
    assert.equal(uit.reden, 'ONGELDIGE_ZOEKVRAAG');
  }
  assert.equal((await o.run(kaart({ zoek: 'agenda', alles: true }))).reden, 'ONGELDIGE_ZOEKVRAAG');
  assert.deepEqual(o.telling(), { opgehaald: 0, uitgevoerd: 0 });
  assert.deepEqual((await o.run(kaart({ zoek: ' agenda ', alles: false }))).paden, [PAD]);
  assert.equal(TOOLS.find(t => t.name === 'kaart').input_schema.properties.zoek.maxLength, 200);
});

test('zoektekst, modelrol en een eerdere kaart verlenen geen bevoegdheid', async () => {
  const o = omgeving();
  assert.deepEqual((await o.run(kaart({ zoek: 'agenda', wereld: 'office', paden: ['/api/office/state'] }))).paden, [PAD]);
  o.zet(ANDERE);
  const naIntrekking = await o.run(kaart({ zoek: 'agenda' }));
  assert.ok(!naIntrekking.paden.includes(PAD));
  assert.ok(naIntrekking.paden.every(p => ANDERE.includes(p)));
  const verzonnen = await o.run(kaart({ zoek: '/api/bank/geheim' }));
  assert.ok(!verzonnen.paden.includes('/api/bank/geheim'));
  const doe = await o.run({ name: 'doe', input: { pad: PAD, body: {}, zeker: true, begrepen: 'Lees de agenda' } });
  assert.equal(doe.status, 403); assert.equal(o.telling().uitgevoerd, 0);
});

test('zonder zoekvraag blijven opdrachtselectie, alles en onbekende woorden bij de bestaande resolver', async () => {
  const o = omgeving();
  for (const input of [{}, null, undefined])
    assert.deepEqual(await o.run(kaart(input)), resolveer('qqqq', [PAD, ...ANDERE]));
  assert.deepEqual((await o.run(kaart({ alles: true }))).paden, [PAD, ...ANDERE]);
  assert.deepEqual(await o.run(kaart({ zoek: 'onbekendzoekwoord' })), resolveer('onbekendzoekwoord', [PAD, ...ANDERE]));
});
