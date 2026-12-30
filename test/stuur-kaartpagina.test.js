/* Paginering van actuele capabilities: geen eigen register of bevoegdheid. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maakStap = require('../server/kern/stuur/lusstap');
const { toolTekst } = require('../server/kern/stuur/luspakket');
function omgeving() {
  let paden = Array.from({ length: 401 }, (_, i) => '/api/voorbeeld/capability-' + i), reads = 0;
  const stap = maakStap({ stuurRoep: async () => assert.fail('Kaart mag niets uitvoeren'),
    vuil: { bronnen: () => [], meldToolantwoord: () => {} } });
  return { zet: x => { paden = x; }, reads: () => reads, paden: () => paden,
    run: input => stap.voerUit({}, { name: 'kaart', input }, { wereld: 'member', kaartVraag: 'qqqq',
      paden: () => { reads++; return paden; }, acties: [], ctxWoorden: [] }) };
}
test('alle actuele paden zijn zonder dubbele of ontbrekende resultaten per pagina leesbaar', async () => {
  const o = omgeving(), gevonden = []; let vervolg = { limiet: 25 }, paginas = 0;
  do {
    const uit = await o.run({ alles: true, ...vervolg });
    assert.ok(uit.paden.length <= 25, 'Een kaartpagina moet de gevraagde grens handhaven.');
    assert.doesNotThrow(() => toolTekst(uit));
    assert.equal(uit.totaal, 401); assert.equal(uit.vanaf, gevonden.length);
    gevonden.push(...uit.paden); vervolg = uit.volgende; paginas++;
  } while (vervolg);
  assert.deepEqual(gevonden, o.paden()); assert.equal(paginas, 17); assert.equal(o.reads(), 17);
});
test('intrekking of een andere selectie maakt een oude vervolgvraag ongeldig', async () => {
  const o = omgeving(), eerste = await o.run({ alles: true, limiet: 2 });
  assert.ok(eerste.volgende, 'Een onvolledige kaart moet een vervolg aanbieden.');
  o.zet(['/api/agenda/mijn', '/api/agenda/zet']);
  const uit = await o.run({ alles: true, ...eerste.volgende });
  assert.equal(uit.reden, 'KAART_GEWIJZIGD'); assert.equal(uit.paden, undefined);
  const opnieuw = await o.run({ alles: true, limiet: 2 });
  assert.deepEqual(opnieuw.paden, o.paden()); assert.equal(opnieuw.volgende, null);
});
test('ongeldige paginering leest geen catalogus en voert niets uit', async () => {
  const o = omgeving();
  for (const input of [{ limiet: 0 }, { limiet: 26 }, { limiet: 1.5 }, { limiet: '2' },
    { limiet: null }, { vanaf: 1 }, { versie: 'x' }, { limiet: 2, vanaf: -1 },
    { limiet: 2, vanaf: 1 }, { limiet: 2, vanaf: 1.5 }, { limiet: 2, versie: {} }])
    assert.equal((await o.run(input)).reden, 'ONGELDIGE_PAGINA');
  assert.equal(o.reads(), 0);
});
test('zoeken en lege catalogus behouden hun betekenis met paginering', async () => {
  const o = omgeving(); o.zet(['/api/agenda/mijn', '/api/agenda/zet', ...o.paden()]);
  const eerste = await o.run({ zoek: 'agenda', limiet: 1 });
  assert.equal(eerste.totaal, 2); assert.equal(eerste.paden.length, 1);
  const tweede = await o.run({ zoek: 'agenda', ...eerste.volgende });
  assert.equal(tweede.paden.length, 1); assert.notEqual(tweede.paden[0], eerste.paden[0]);
  assert.equal(tweede.volgende, null);
  o.zet([]); const leeg = await o.run({ limiet: 2 });
  assert.deepEqual(leeg.paden, []); assert.equal(leeg.totaal, 0); assert.equal(leeg.volgende, null);
});

test('Rahul bereikt via de tweede kaartpagina de echte HTTP-leesroute binnen zijn stappenbudget', async t => {
  const http = require('node:http'), crypto = require('node:crypto');
  const maakLus = require('../server/kern/stuur/lus');
  const { maakStuur, classificeer, parseSubs } = require('../server/kern/stuur');
  const pad = '/api/agenda/mijn'; let calls = 0, beurten = 0;
  const paden = [...Array.from({ length: 25 }, (_, i) => '/api/voorbeeld/capability-' + i), pad];
  const server = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      assert.equal(req.url, pad); calls++;
      res.setHeader('Content-Type', 'application/json'); res.end('{"afspraken":[],"bron":"pagina-agenda"}');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const { stuurRoep } = maakStuur({ crypto, app: {} });
  const tool = (name, input) => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'stap-' + beurten, name, input }] });
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep, stuurPaden: () => paden,
    anthropic: { messages: { create: async input => {
      beurten++;
      if (beurten === 1) return tool('kaart', { alles: true, limiet: 25 });
      const uit = JSON.parse(input.messages.at(-1).content[0].content);
      if (beurten === 2) { assert.ok(!uit.paden.includes(pad)); return tool('kaart', { alles: true, ...uit.volgende }); }
      if (beurten === 3) {
        assert.deepEqual(uit.paden, [pad]); assert.equal(uit.volgende, null);
        return tool('doe', { pad, body: {}, zeker: true, begrepen: 'Lees de eigen agenda' });
      }
      assert.equal(uit.antwoord.bron, 'pagina-agenda');
      return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Geen afspraken in deze bron.' }] };
    } } } });
  const uit = await lus({ session: { key: 'kaartpaginalid' }, socket: { localPort: server.address().port }, get: () => '' },
    { vraag: 'Help mij verder', wereld: 'member' });
  assert.equal(calls, 1); assert.equal(beurten, 4); assert.equal(uit.onderbroken, undefined);
  assert.equal(uit.acties.length, 1); assert.equal(uit.acties[0].pad, pad);
});

test('andere selectie, gewijzigde volgorde en start buiten de kaart worden expliciet geweigerd', async () => {
  const o = omgeving(); o.zet(['/api/agenda/mijn', '/api/agenda/zet', ...o.paden()]);
  const eerste = await o.run({ alles: true, limiet: 1 });
  assert.equal((await o.run({ zoek: 'agenda', ...eerste.volgende })).reden, 'KAART_GEWIJZIGD');
  assert.equal((await o.run({ alles: true, ...eerste.volgende, vanaf: 404 })).reden, 'ONGELDIGE_PAGINA');
  o.zet([...o.paden()].reverse());
  assert.equal((await o.run({ alles: true, ...eerste.volgende })).reden, 'KAART_GEWIJZIGD');
});
