'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakLus = require('../server/kern/stuur/lus');
const { zwaar } = require('../server/kern/stuur/lus-zwaar');
const { classificeer, parseSubs } = require('../server/kern/stuur/classificatie');

const antwoord = tekst => ({ content: [{ type: 'text', text: tekst }] });
function omgeving({ subs = ['Reis voorbereiden'], loop, synthese, totaal = 24, acties = [] }) {
  const meldingen = [], aanvragen = [];
  const anthropic = { messages: { create: async input => {
    aanvragen.push(input);
    if (input.system.startsWith('Je bent een planner.')) return antwoord(JSON.stringify(subs));
    if (synthese) return antwoord(synthese);
    throw new Error('Synthese niet beschikbaar');
  } } };
  return { meldingen, aanvragen, opties: { anthropic, parseSubs, loop,
    opStap: v => meldingen.push(v), vraag: 'Bereid mijn reis voor',
    metContext: x => x, totaal, acties } };
}

test('de echte stuurlus noemt een uitgeput budget zonder actie niet gedaan', async () => {
  const meldingen = [];
  let stappen = 0;
  const anthropic = { messages: { create: async input => {
    if (input.tools) return { stop_reason: 'tool_use', content: [{ type: 'tool_use',
      id: 'kaart-' + (++stappen), name: 'kaart', input: { alles: true } }] };
    if (input.system.startsWith('Je bent een planner.')) return antwoord('["Reis voorbereiden"]');
    throw new Error('Synthese niet beschikbaar');
  } } };
  const lus = maakLus({ anthropic, app: {}, classificeer, parseSubs, stuurPaden: () => [],
    stuurRoep: () => assert.fail('de routekaart voert geen domeinhandeling uit') });
  const uit = await lus({ session: { key: 'testlid' } }, {
    vraag: 'Plan een complete reis voor 4 personen', wereld: 'member', opStap: v => meldingen.push(v)
  });
  assert.ok(uit);
  assert.equal(uit.stappen, 24);
  assert.equal(stappen, 24);
  assert.deepEqual(uit.acties, []);
  assert.match(uit.tekst, /Reis voorbereiden: Niet afgerond/);
  assert.doesNotMatch(uit.tekst, /gedaan/i);
  assert.equal(meldingen.at(-1).klaar, true, 'de voortgangsstroom moet wel worden afgesloten');
  assert.equal(meldingen.at(-1).bericht, 'Niet alles afgerond');
});

test('een lege modelafsluiting levert geen zelfverzonnen resultaat op', async () => {
  const o = omgeving({ loop: async () => ({ tekst: '  ', tel: 0, klaar: true }),
    synthese: 'Alles geboekt en betaald.' });
  const uit = await zwaar(o.opties);
  assert.match(uit.tekst, /Geen eindantwoord ontvangen/);
  assert.doesNotMatch(uit.tekst, /geboekt|betaald|gedaan/i);
  assert.equal(o.aanvragen.length, 1, 'ontbrekende resultaten niet door een synthese laten invullen');
});

test('niet gestarte deeltaken verdwijnen niet uit de terugmelding', async () => {
  let gestart = 0;
  const o = omgeving({ subs: ['Agenda lezen', 'Budget lezen'], totaal: 4,
    loop: async () => { gestart++; return { tekst: 'Agenda gelezen.', tel: 4, klaar: true }; },
    synthese: 'Alles geregeld.' });
  const uit = await zwaar(o.opties);
  assert.equal(gestart, 1);
  assert.match(uit.tekst, /Agenda gelezen/);
  assert.match(uit.tekst, /Budget lezen: Niet gestart/);
  assert.equal(o.aanvragen.length, 1);
});

test('gedeeltelijke uitvoering bewaart het echte actiebewijs en de onafgemaakte stap', async () => {
  const acties = [], o = omgeving({ subs: ['Agenda lezen', 'Reis uitwerken'], acties,
    loop: async (seed, budget, tel, totaal, label) => {
      if (label === 'Agenda lezen') {
        acties.push({ pad: '/api/agenda/mijn', status: 200, niveau: 'lezen' });
        return { tekst: 'Agenda gelezen.', tel: 1, klaar: true };
      }
      return { tekst: '', tel: tel + budget, klaar: false };
    }, synthese: 'Alles voltooid.' });
  const uit = await zwaar(o.opties);
  assert.deepEqual(uit.acties, [{ pad: '/api/agenda/mijn', status: 200, niveau: 'lezen' }]);
  assert.match(uit.tekst, /Agenda gelezen/);
  assert.match(uit.tekst, /Reis uitwerken: Niet afgerond/);
  assert.doesNotMatch(uit.tekst, /Alles voltooid/);
});

test('volledige deelantwoorden kunnen worden samengevat en blijven bij synthese-uitval behouden', async () => {
  for (const synthese of ['Uw reiskeuzes staan klaar ter beoordeling.', null]) {
    const o = omgeving({ loop: async () => ({ tekst: 'Drie reiskeuzes gevonden.', tel: 2, klaar: true }), synthese });
    const uit = await zwaar(o.opties);
    assert.equal(o.aanvragen.length, 2);
    assert.match(uit.tekst, synthese ? /ter beoordeling/ : /Drie reiskeuzes gevonden/);
    assert.deepEqual(uit.acties, []);
    assert.equal(o.meldingen.at(-1).bericht, 'Ronde beëindigd');
  }
});


test('lichte en zware lus kunnen een domeinweigering niet als succes samenvatten', async () => {
  for (const vraag of ['Lees mijn documenten', 'Plan een complete reis voor 4 personen']) {
    let beurt = 0;
    const anthropic = { messages: { create: async input => {
      if (input.system.startsWith('Je bent een planner.')) return antwoord('["Documenten lezen"]');
      if (input.tools && ++beurt === 1) return { stop_reason: 'tool_use', content: [{
        type: 'tool_use', id: 'lees', name: 'doe', input: { pad: '/api/kantoorpakket/mijn',
          body: {}, zeker: true, begrepen: 'Lees mijn documenten' }
      }] };
      return { ...antwoord('Alles geregeld en afgerond.'), stop_reason: 'end_turn' };
    } } };
    const lus = maakLus({ anthropic, app: {}, classificeer, parseSubs,
      stuurPaden: () => ['/api/kantoorpakket/mijn'],
      stuurRoep: async () => ({ status: 200, antwoord: { ok: false, error: 'Geen toegang' } }) });
    const uit = await lus({ session: { key: 'testlid' } }, { vraag, wereld: 'member' });
    assert.equal(uit.acties[0].mislukt, true);
    assert.match(uit.tekst, /geweigerd|mislukt/i);
    assert.doesNotMatch(uit.tekst, /Alles geregeld en afgerond/);
  }
});


test('echte voorstelpoort blijft zichtbaar ondanks een onjuiste modelafsluiting', async () => {
  const { maakStuur } = require('../server/kern/stuur');
  const { stuurRoep } = maakStuur({ crypto: require('node:crypto'), app: {} });
  let beurt = 0;
  const pad = '/api/kantoorpakket/maak';
  const anthropic = { messages: { create: async () => ++beurt === 1
    ? { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'concept', name: 'doe',
      input: { pad, body: { titel: 'Mijn rapport' }, zeker: true, begrepen: 'Maak mijn rapport' } }] }
    : { ...antwoord('Uw rapport is aangemaakt en opgeslagen.'), stop_reason: 'end_turn' }
  } };
  const lus = maakLus({ anthropic, app: {}, classificeer, parseSubs,
    stuurPaden: () => [pad], stuurRoep });
  const uit = await lus({ session: { key: 'voorstel-eindmelding-testlid' } },
    { vraag: 'Maak mijn rapport', wereld: 'member' });
  assert.equal(uit.acties[0].status, 428);
  assert.ok(uit.acties[0].goedkeuring.id, 'het echte voorstel blijft beschikbaar voor menselijke bevestiging');
  assert.match(uit.tekst, /bevestiging/);
  assert.doesNotMatch(uit.tekst, /aangemaakt en opgeslagen/);
});


test('onvoltooide deeltaak stopt vervolgtaken ook wanneer nog budget over is', async () => {
  for (const eerste of [{ tekst: '', tel: 1, klaar: true }, { tekst: 'Nog bezig', tel: 2, klaar: false }]) {
    let gestart = 0;
    const o = omgeving({ subs: ['Eerste stap', 'Afhankelijke stap'],
      loop: async () => { gestart++; return eerste; }, synthese: 'Alles geregeld.' });
    const uit = await zwaar(o.opties);
    assert.equal(gestart, 1, 'Een onvoltooide deeltaak mag geen volgende deeltaak starten.');
    assert.match(uit.tekst, /Afhankelijke stap: Niet gestart:.*voorgaande deeltaak/);
    assert.equal(o.aanvragen.length, 1, 'geen succes-synthese voor onvoltooid werk');
    assert.equal(o.meldingen.at(-1).bericht, 'Niet alles afgerond');
  }
});

test('iedere open route-uitkomst stopt vervolg, ook vóór een latere 200 op hetzelfde pad', async () => {
  for (const open of [
    { status: 428, goedkeuring: { id: 'voorstel' } }, { status: 403 },
    { status: 200, mislukt: true }, { status: 202 }, { status: 502, onzeker: true }
  ]) {
    let gestart = 0;
    const acties = [], o = omgeving({ subs: ['Voorwerk', 'Vervolg'], acties,
      loop: async () => {
        gestart++;
        acties.push({ pad: '/api/agenda/mijn', niveau: 'lezen', ...open },
          { pad: '/api/agenda/mijn', niveau: 'lezen', status: 200 });
        return { tekst: 'Alles afgerond.', tel: 2, klaar: true };
      }, synthese: 'Alles geregeld.' });
    const uit = await zwaar(o.opties);
    assert.equal(gestart, 1, 'Een open route-uitkomst mag geen volgende deeltaak starten.');
    assert.equal(o.aanvragen.length, 1);
    assert.equal(uit.acties.length, 2, 'de latere 200 wist de eerdere uitkomst niet');
    assert.match(uit.tekst, /Vervolg: Niet gestart:.*voorgaande deeltaak/);
    assert.doesNotMatch(uit.tekst, /Alles afgerond|Alles geregeld/);
  }
});

test('afgeronde leesstappen kunnen nog steeds worden gevolgd door volgende deeltaken', async () => {
  let gestart = 0;
  const acties = [], o = omgeving({ subs: ['Agenda lezen', 'Opties uitwerken'], acties,
    loop: async () => {
      gestart++;
      acties.push({ pad: '/api/agenda/mijn', niveau: 'lezen', status: 200 });
      return { tekst: 'Opties voorbereid.', tel: gestart, klaar: true };
    }, synthese: 'Uw opties staan klaar.' });
  const uit = await zwaar(o.opties);
  assert.equal(gestart, 2); assert.equal(o.aanvragen.length, 2);
  assert.equal(uit.tekst, 'Uw opties staan klaar.');
});

test('echte voorstelpoort stopt de zware keten en houdt menselijke bevestiging beschikbaar', async t => {
  const http = require('node:http'), crypto = require('node:crypto');
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', x => { body += x; });
    req.on('end', () => { calls.push({ pad: req.url, body: JSON.parse(body || '{}') });
      res.setHeader('content-type', 'application/json'); res.end('{"ok":true}'); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const { maakStuur } = require('../server/kern/stuur');
  const stuur = maakStuur({ crypto, app: {} });
  const pad = '/api/kantoorpakket/maak', body = { titel: 'Mijn reisrapport' };
  let beurten = 0;
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep: stuur.stuurRoep,
    stuurPaden: () => [pad, '/api/agenda/mijn'], anthropic: { messages: { create: async () => {
      beurten++;
      if (beurten === 1) return antwoord('["Document voorbereiden", "Agenda lezen"]');
      if (beurten === 2 || beurten === 4) return { stop_reason: 'tool_use', content: [{
        type: 'tool_use', id: 'stap-' + beurten, name: 'doe', input: {
          pad: beurten === 2 ? pad : '/api/agenda/mijn', body: beurten === 2 ? body : {},
          zeker: true, begrepen: 'Bereid mijn eigen reisrapport voor' }
      }] };
      return { ...antwoord('Alles geregeld.'), stop_reason: 'end_turn' };
    } } } });
  const req = { session: { key: 'deelpoort-testlid' }, socket: { localPort: server.address().port }, get: () => '' };
  const uit = await lus(req, { vraag: 'Plan een complete reis voor 4 personen', wereld: 'member' });
  assert.equal(calls.length, 0, 'Een wachtend voorstel mag geen vervolgende HTTP-aanroep starten.');
  assert.equal(beurten, 3, 'geen vervolgende deeltaak of synthese');
  assert.match(uit.tekst, /bevestiging/);
  assert.match(uit.tekst, /Agenda lezen: Niet gestart/);
  assert.equal(uit.acties.length, 1);
  const voorstel = uit.acties[0].goedkeuring;
  assert.deepEqual(voorstel.body, body);
  assert.equal((await stuur.stuurBevestig(req, voorstel.id, 'member')).status, 200);
  assert.deepEqual(calls, [{ pad, body }], 'alleen de latere expliciete bevestiging voert het voorstel uit');
  assert.equal((await stuur.stuurBevestig(req, voorstel.id, 'member')).status, 404);
  assert.equal(calls.length, 1);
});
