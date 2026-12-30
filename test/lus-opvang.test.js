/* Opvang: aanvragen, weigeren, toezeggen, terugnemen, afronden, en wat er gebeurt als de
   aanbieder niet antwoordt. Via de echte routes, met de berichten erbij. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const rtflus = require('./lib/rtflus-fixture');
let f, partner, plek;
const P = (pad, body) => f.ok('/api/rtfos/portaal/partner/opvang' + pad, { code: partner.code, ...body }, partner.token);
const pPost = (pad, body) => f.post('/api/rtfos/portaal/partner/opvang' + pad, { code: partner.code, ...body }, partner.token);
const K = (pad, body) => f.o(pad, body, f.coord.kantoor);

async function zaak() {
  const z = (await K('bescherming/open', { stad: f.stad, aanleiding: 'dakloos', wat: 'Zoekt een plek voor vannacht.' })).zaak;
  await K('bescherming/veiligheid', { id: z.id, nuVeilig: true, kanMeekijken: false });
  for (const naar of ['minimaal', 'toestemming']) await K('bescherming/stand', { id: z.id, naar });
  await K('bescherming/toestemming', { id: z.id, ontvanger: 'Veilige Nacht', tekst: 'Mag weten dat ik een plek zoek.' });
  await K('bescherming/stand', { id: z.id, naar: 'stabilisatie' });
  return z;
}
const vraagAan = async (z, n) => (await K('opvang/aanvraag', { zaakId: z.id, voorzieningId: plek, financiering: 'niet_vereist', idempotentie: 's' + n })).reservering;
const aantal = async () => (await P('')).voorzieningen[0].capaciteit.beschikbaar;

test.before(async () => {
  f = await rtflus('opvang', { vlaggen: ['individual_cases'] });
  const p = (await f.o('partner/maak', { stad: f.stad, naam: 'Veilige Nacht' })).partner;
  await f.o('partner/zet', { id: p.id, bevoegdheden: ['opvang'] });
  await f.o('partner/document', { id: p.id, soort: 'overeenkomst', naam: 'Samenwerking' });
  await f.o('partner/status', { id: p.id, status: 'actief' });
  partner = { ...(await f.lid('Medewerker Opvang')), code: p.code };
  plek = (await K('opvang/voorziening/maak', { partnerId: p.id, naam: 'Nachtopvang Centrum', soort: 'nachtopvang' })).voorziening.id;
  await P('/capaciteit', { voorzieningId: plek, beschikbaar: 2, geldigTot: new Date(Date.now() + 20 * 3600000).toISOString() });
});
test.after(() => f.klaar());

test('1. weigeren komt met de reden bij de medewerker aan; daarna kan een nieuwe aanvraag', async () => {
  const z = await zaak(), r = await vraagAan(z, 1);
  const b = await f.berichten(partner, 'Nieuwe opvangaanvraag');
  assert.equal(b.length, 1); assert.match(b[0].body, new RegExp('^' + z.codenaam));
  await P('/besluit', { id: r.id, accepteer: false, reden: 'Vannacht zit alles vol.' });
  assert.equal((await pPost('/besluit', { id: r.id, accepteer: false, reden: 'Vannacht zit alles vol.' })).status, 409);
  const k = await f.berichten(f.coord, 'Opvang geweigerd');
  assert.equal(k.length, 1); assert.match(k[0].body, /zit alles vol/);
  const r2 = await vraagAan(z, 2);
  assert.notEqual(r2.id, r.id);
  assert.equal((await f.post('/api/rtfos/opvang/intrek', { id: r2.id }, f.coord.kantoor)).status, 400, 'zonder reden niet');
  for (let i = 0; i < 2; i++) await K('opvang/intrek', { id: r2.id, reden: 'Er is familie gevonden.' });
  assert.equal((await f.berichten(partner, 'Opvangaanvraag ingetrokken')).length, 1, 'een bericht, ook na twee keer klikken');
});

test('2. toezeggen, terugnemen, opnieuw, aankomen en afronden', async () => {
  const z = await zaak(), a = await vraagAan(z, 1);
  await P('/besluit', { id: a.id, accepteer: true });
  assert.equal(await aantal(), 1);
  await K('opvang/intrek', { id: a.id, reden: 'Toch een andere stad.' });
  assert.equal(await aantal(), 2, 'intrekken geeft de plek terug, een keer');
  await K('opvang/intrek', { id: a.id, reden: 'Toch een andere stad.' });
  assert.equal(await aantal(), 2);

  const b = await vraagAan(z, 2);
  await P('/besluit', { id: b.id, accepteer: true });
  for (let i = 0; i < 2; i++) await P('/terug', { id: b.id, reden: 'De verwarming is stuk.' });
  assert.equal((await f.berichten(f.coord, 'Opvangplek valt weg')).length, 1);
  assert.equal(await aantal(), 1, 'een plek die er niet is, komt niet terug in de telling');

  const c = await vraagAan(z, 3);
  assert.equal((await f.post('/api/rtfos/opvang/afronden', { id: c.id, uitkomst: 'Klaar ermee.' }, f.coord.kantoor)).status, 409);
  await P('/besluit', { id: c.id, accepteer: true });
  await P('/aankomst', { id: c.id });
  assert.equal((await f.berichten(f.coord, 'Aangekomen bij de opvang')).length, 1);
  for (let i = 0; i < 2; i++) assert.equal((await K('opvang/afronden', { id: c.id, uitkomst: 'Heeft een eigen kamer.' })).reservering.status, 'afgerond');
  assert.equal((await f.berichten(partner, 'Opvang afgerond')).length, 1);
  const vreemd = await f.lid('Iemand Anders');
  assert.equal((await f.post('/api/rtfos/portaal/partner/opvang/terug', { code: partner.code, id: c.id, reden: 'zomaar iets' }, vreemd.token)).status, 404);
});

test('3. geen antwoord: na vier uur een herinnering, na een dag vervallen; een sluitende zaak neemt de aanvraag mee', async () => {
  const dicht = await zaak(), rd = await vraagAan(dicht, 1);
  await K('bescherming/sluit', { id: dicht.id, uitkomst: 'Vond zelf een plek.', bewaarDagen: 7, bewaarWaarom: 'Voor vragen achteraf.' });
  const z = await zaak(), r = await vraagAan(z, 1);
  const stand = async id => (await K('opvang/voorzieningen', { stad: f.stad })).reserveringen.find(x => x.id === id);
  assert.equal((await stand(rd.id)).status, 'ingetrokken');
  const wacht = (wie, titel) => require('./helper').wachtOpWaarde(async () => { const x = await f.berichten(wie, titel); return x.length && x; }, { ms: 10000, stap: 100, wat: 'bericht ' + titel });
  await f.herstart({ RTG_KLOK: '+5u' });
  assert.equal((await wacht(partner, 'Een opvangaanvraag wacht')).length, 1);
  assert.equal((await wacht(f.coord, 'Opvang antwoordt nog niet')).length, 1);
  await f.herstart({ RTG_KLOK: '+25u' });
  assert.match((await wacht(f.coord, 'Geen antwoord van de opvang'))[0].body, new RegExp(z.codenaam));
  assert.equal((await stand(r.id)).status, 'vervallen');
});
