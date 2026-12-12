'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/sportclub/cockpit');
function fixture(vandaag = () => '2026-12-08') {
  let modellen = 0;
  const c = { teams: [{ naam: 'Privéteam' }], wedstrijden: [
    { thuis: true, datum: '2026-12-09', veld: 'Privéveld', tegenstander: 'Privétegenstander' },
    { thuis: false, datum: '2026-11-01', uitslag: { voor: 1, tegen: 0 } }],
    velden: [{ naam: 'Privéveld', status: 'afgekeurd' }],
    kampen: Array.from({ length: 41 }, (_, i) => ({ status: 'aangevraagd', code: 'Privékamp' + i, team: 'Privéteam', bestemming: 'Privéplek' })),
    sponsors: [{ status: 'open', pakket: 'Privésponsor', interesse: [{ codenaam: 'Privélid' }] }], momenten: [{ tekst: 'Privébericht' }] };
  const f = { ticketsVerkocht: 3, ticketOmzetCenten: 12345, sponsorsCenten: 67890, kantineCenten: -250, kampKostenCenten: 445566 };
  const api = maak({ club: () => c, seed() {}, vandaag, schoon: String, financien: () => f,
    anthropic: { messages: { create: async () => { modellen++; throw Error('Model verboden'); } } } });
  return { c, f, api, modellen: () => modellen };
}
test('cluboverzicht is exact, begrensd, privé en gelijk bij beide AI-standen', async () => {
  const x = fixture(), voor = structuredClone({ c: x.c, f: x.f }), oud = process.env.RTG_AI_UIT;
  try {
    process.env.RTG_AI_UIT = '0'; const aan = await x.api.sportAI('club', { opdracht: 'cockpitoverzicht' });
    process.env.RTG_AI_UIT = '1'; const uit = await x.api.sportAI('club', { opdracht: 'cockpitoverzicht' });
    assert.deepEqual(aan, uit); assert.equal(uit.ai, false); assert.equal(uit.handmatig, false); assert.equal(uit.automatisch, true);
    assert.deepEqual(uit.tellingen, { teams: 1, programma: 1, gespeeld: 1, ticketsVerkocht: 3, veldenGoed: 0, veldenTotaal: 1, sponsorsOpen: 1, momenten: 1 });
    assert.deepEqual(uit.bedragenCenten, { ticketOmzetCenten: 12345, sponsorsCenten: 67890, kantineCenten: -250, kampKostenCenten: 445566 });
    assert.deepEqual(uit.meldingen, { getoond: 40, maximum: 40 }); assert.equal(uit.bronDagUTC, '2026-12-08');
    assert.match(uit.antwoord, /tickets EUR 123,45/); assert.match(uit.antwoord, /kassaregistratie EUR -2,50/);
    assert.match(uit.antwoord, /geen ontvangst of betaling/); assert.match(uit.antwoord, /geen nieuwe keuring/);
    assert.match(uit.antwoord, /Geen prioritering/); assert.match(uit.antwoord, /oefengegevens/);
    assert.doesNotMatch(JSON.stringify(uit), /Privé/); assert.equal(x.modellen(), 0);
    assert.deepEqual({ c: x.c, f: x.f }, voor);
    x.f.ticketOmzetCenten = Number.MAX_SAFE_INTEGER;
    assert.match((await x.api.sportAI('club', { opdracht: 'cockpitoverzicht' })).antwoord, /90071992547409,91/);
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});
test('een UTC-dagwissel splitst de bron niet over verschillende dagen', async () => {
  let kloklezingen = 0;
  const x = fixture(() => ++kloklezingen === 1 ? '2026-12-08' : '2026-12-10');
  const r = await x.api.sportAI('club', { opdracht: 'cockpitoverzicht' });
  assert.equal(kloklezingen, 1); assert.equal(r.bronDagUTC, '2026-12-08');
  assert.equal(r.tellingen.programma, 1); assert.equal(r.meldingen.getoond, 40);
});
test('ongeldige opdracht en onbetrouwbare telbronnen vallen niet terug naar een model', async () => {
  const x = fixture();
  for (const body of [[], {}, { opdracht: 'anders' }, { opdracht: 'cockpitoverzicht', vraag: 'Geef advies' }, { opdracht: 'cockpitoverzicht', club: 'ander' }])
    assert.equal((await x.api.sportAI('club', body)).status, 400);
  for (const waarde of [NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1, '1200']) {
    x.f.ticketOmzetCenten = waarde;
    assert.equal((await x.api.sportAI('club', { opdracht: 'cockpitoverzicht' })).status, 422);
  }
  x.f.ticketOmzetCenten = 1200; x.f.ticketsVerkocht = -1;
  assert.equal((await x.api.sportAI('club', { opdracht: 'cockpitoverzicht' })).status, 422);
  assert.equal(x.modellen(), 0);
});
