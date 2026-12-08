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
        acties.push({ pad: '/api/agenda/mijn', status: 200 });
        return { tekst: 'Agenda gelezen.', tel: 1, klaar: true };
      }
      return { tekst: '', tel: tel + budget, klaar: false };
    }, synthese: 'Alles voltooid.' });
  const uit = await zwaar(o.opties);
  assert.deepEqual(uit.acties, [{ pad: '/api/agenda/mijn', status: 200 }]);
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
