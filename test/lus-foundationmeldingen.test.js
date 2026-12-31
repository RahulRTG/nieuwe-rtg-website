/* Hulpvraag, winkel, buurtruil en marktplaats: wie het aangaat hoort het, er is een weg terug,
   en een gemeld aanbod komt bij een mens. Via de echte routes, elke stap twee keer. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const rtflus = require('./lib/rtflus-fixture'), { wachtOpWaarde } = require('./helper');
let f, ander;
const REDEN = 'Dit hoort niet in de buurtruil.';
const wacht = (wie, titel, n = 1) => wachtOpWaarde(async () => { const b = await f.berichten(wie, titel); return b.length >= n && b; }, { ms: 10000, stap: 100, wat: 'bericht ' + titel });
const saldo = async l => (await f.ok('/api/pay/overzicht', {}, l.token)).saldo;
const rij = async (soort, id, t) => (await f.ok('/api/office/moderatie', {}, t || f.land)).wachtrij.find(x => x.soort === soort && x.id === id);
const beslis = (soort, id, besluit, t) => f.post('/api/office/moderatie/beslis', { soort, id, besluit, reden: REDEN }, t || f.land);

test.before(async () => {
  f = await rtflus('meldingen', { vlaggen: ['individual_cases'] });
  await f.o('gift/stand/zet', { ontvanger: { soort: 'wallet', code: 'RTF-WALLET' } });
  ander = await f.lid('Tweede Kantoor');
});
test.after(() => f.klaar());

test('1. hulpvraag: nieuws naar de hulpvrager zonder onderwerp, intrekken naar de medewerker', async () => {
  const mens = await f.lid('Vraagt Hulp');
  const c = (await f.o('casus/maak', { stad: f.stad, soort: 'schulden', vraag: 'Hulp bij brieven', urgentie: 'hoog' }, f.coord.kantoor)).casus;
  const code = (await f.o('casus/code', { id: c.id }, f.coord.kantoor)).code;
  assert.ok(!('dossier' in await f.o('portaal/deelnemer', { code }, mens.token)), 'het dossiernummer blijft binnen');
  await f.o('casus/status', { id: c.id, status: 'intake' }, f.coord.kantoor);
  assert.equal((await f.post('/api/rtfos/casus/status', { id: c.id, status: 'intake' }, f.coord.kantoor)).status, 400);
  await f.o('casus/stap', { id: c.id, soort: 'notitie', tekst: 'Intern' }, f.coord.kantoor);
  let b = await f.berichten(mens, 'Nieuws over je vraag');
  assert.equal(b.length, 1, 'een interne notitie geeft geen bericht');
  assert.ok(!/schuld|brieven/i.test(JSON.stringify(b)), 'het onderwerp staat niet in de melding');
  await f.o('casus/stap', { id: c.id, soort: 'contact', tekst: 'Gebeld' }, f.coord.kantoor);
  assert.equal((await f.berichten(mens, 'Nieuws over je vraag')).length, 2);
  await f.o('casus/status', { id: c.id, status: 'toestemming', toestemming: 'Delen met een partner.' }, f.coord.kantoor);
  await f.o('portaal/deelnemer/intrekken', { code, reden: 'Liever niet' }, mens.token);
  assert.equal((await f.post('/api/rtfos/portaal/deelnemer/intrekken', { code }, mens.token)).status, 400);
  b = await f.berichten(f.coord, 'Toestemming ingetrokken');
  assert.equal(b.length, 1); assert.match(b[0].body, new RegExp('^' + c.codenaam));
});

test('2. winkel: een dubbele tik koopt een keer; klaarleggen, annuleren en geld terug', async () => {
  const koper = await f.lid('Koper'), a = (await f.o('winkel/artikel/zet', { naam: 'Katoenen tas', euro: 12.5, voorraad: 5 })).artikel;
  const koop = idem => f.post('/api/rtfos/winkel/koop', { artikelId: a.id, aantal: 2, idem }, koper.token);
  const [x, y] = await Promise.all([koop('k1'), koop('k1')]);
  assert.equal(x.status, 200, JSON.stringify(x.body)); assert.equal(x.body.bestelling.id, y.body.bestelling.id);
  assert.equal((await f.post('/api/rtfos/winkel/koop', { artikelId: a.id, aantal: 1, idem: 'k1' }, koper.token)).status, 409, 'een andere koop met dezelfde sleutel');
  const voorraad = async () => (await f.o('winkel/artikelen', {})).artikelen[0].voorraad;
  assert.equal(await voorraad(), 3, 'een keer van de voorraad af');
  assert.equal(await saldo(koper), 500, 'Pay laadde 30 euro bij en schreef 25 af, een keer');
  const id = x.body.bestelling.id;
  for (let i = 0; i < 2; i++) await f.o('winkel/stand', { id, stand: 'klaar', afhalen: 'Dinsdag 10 uur, buurthuis.' });
  let b = await f.berichten(koper, 'Je bestelling ligt klaar');
  assert.equal(b.length, 1); assert.match(b[0].body, /Dinsdag 10 uur/);
  const vreemd = await f.lid('Vreemd');
  assert.equal((await f.post('/api/rtfos/winkel/annuleer', { id }, vreemd.token)).status, 404);
  /* De wallet van de stichting droeg de transactiekosten; die moet genoeg hebben om terug te
     betalen. Zonder dekking verandert er niets en staat er waarom. */
  const kort = await f.post('/api/rtfos/winkel/annuleer', { id }, koper.token);
  assert.equal(kort.status, 402, JSON.stringify(kort.body));
  assert.equal((await f.o('winkel/mijn', {}, koper.token)).bestellingen[0].stand, 'klaar');
  await koop('k2');
  const midden = await saldo(koper);
  const [p, q] = await Promise.all([1, 2].map(() => f.post('/api/rtfos/winkel/annuleer', { id }, koper.token)));
  assert.deepEqual([p.status, q.status], [200, 200], JSON.stringify([p.body, q.body]));
  assert.equal(await saldo(koper), midden + 2500, 'een keer geld terug');
  assert.equal((await f.berichten(koper, 'Je bestelling is geannuleerd')).length, 1);
  assert.equal((await f.post('/api/rtfos/winkel/stand', { id, stand: 'opgehaald' }, f.land)).status, 409);
  // sinds 31 december 2026 zegt een herhaling na het annuleren dat eerlijk, en niet meer "Gekocht"
  const na = await koop('k1');
  assert.deepEqual([na.status, /geannuleerd.*geld terug/.test(na.body.error)], [409, true], 'dezelfde sleutel koopt niet opnieuw');
  assert.equal(await saldo(koper), midden + 2500);
  // een pakket dat onderweg is annuleert de koper niet zelf: dan had hij het artikel en zijn geld
  const tweede = (await koop('k2')).body.bestelling.id, voor = await saldo(koper);
  await f.o('winkel/stand', { id: tweede, stand: 'verstuurd' });
  assert.equal((await f.o('winkel/mijn', {}, koper.token)).bestellingen.find(o => o.id === tweede).magAnnuleren, false);
  assert.equal((await f.post('/api/rtfos/winkel/annuleer', { id: tweede }, koper.token)).status, 409);
  assert.equal(await saldo(koper), voor, 'er ging geen geld terug');
});

test('3. buurtruil: gemeld komt bij een mens, met bericht, bezwaar en een tweede blik', async () => {
  const [eigenaar, een, twee] = [await f.lid('Eigenaar'), await f.lid('Melder Een'), await f.lid('Melder Twee')];
  const plaats = async t => (await f.o('ruil/plaats', { stad: f.stad, soort: 'geef', titel: t, idem: t }, eigenaar.token)).ruil.id;
  const ziet = async () => (await f.o('ruil/lijst', { stad: f.stad }, een.token)).ruil.map(r => r.titel);
  const id = await plaats('Kinderfiets');
  await f.o('ruil/interesse', { id }, een.token);
  assert.equal((await f.berichten(eigenaar, '')).filter(n => /belangstelling/i.test(n.title + n.body)).length, 0, 'belangstelling is een signaal en geen bericht');
  await f.o('ruil/meld', { id, reden: 'Klopt niet' }, een.token);
  assert.equal((await f.post('/api/rtfos/ruil/meld', { id }, een.token)).status, 409);
  assert.equal((await rij('ruil', id)).melders, 1);
  await f.o('ruil/meld', { id, reden: 'Vreemd' }, twee.token);
  assert.ok(!(await ziet()).includes('Kinderfiets'));
  assert.equal((await f.berichten(eigenaar, 'Je aanbod staat even niet')).length, 1);
  const r = await rij('ruil', id);
  assert.deepEqual([r.verborgen, r.melders, r.codenaam], [true, 2, eigenaar.codenaam]);
  assert.ok(!JSON.stringify(r).includes(een.codenaam));
  assert.equal((await beslis('ruil', id, 'terugzetten')).status, 200);
  assert.equal((await beslis('ruil', id, 'terugzetten')).status, 409);
  assert.ok((await ziet()).includes('Kinderfiets'));
  assert.equal((await f.berichten(eigenaar, 'Je aanbod staat er weer')).length, 1);
  assert.equal((await f.berichten(een, 'Uw melding is bekeken')).length, 1);

  const weg = await plaats('Oude lamp');
  await f.o('ruil/interesse', { id: weg }, twee.token);
  await f.o('ruil/meld', { id: weg, reden: 'Reclame' }, een.token);
  assert.equal((await beslis('ruil', weg, 'weghalen')).status, 200);
  assert.ok(!(await ziet()).includes('Oude lamp'));
  assert.equal((await f.post('/api/rtfos/ruil/sluit', { id: weg }, eigenaar.token)).status, 409);
  assert.equal((await f.ok('/api/bezwaar', { soort: 'ruil', id: weg, tekst: 'Het is gewoon een lamp.' }, eigenaar.token)).besluit.magBezwaar, false);
  assert.equal((await beslis('ruil', weg, 'terugzetten')).status, 403, 'niet dezelfde medewerker');

  // wie belangstelling had, ziet hoe het afliep en kan ervan af
  await f.o('ruil/sluit', { id, status: 'weg' }, eigenaar.token);
  let mijn = await f.o('ruil/mijn', {}, een.token);
  assert.deepEqual(mijn.gevolgd.map(g => [g.titel, g.status]), [['Kinderfiets', 'weg']]);
  for (let i = 0; i < 2; i++) await f.o('ruil/interesse', { id, weg: true }, een.token);
  assert.equal((await f.o('ruil/mijn', {}, een.token)).gevolgd.length, 0);
});

test('4. marktplaats: drie meldingen verbergen, een mens zet terug, het gezin hoort het', async () => {
  const ouder = await f.lid('Verkopende Ouder');
  await f.ok('/api/rtf/eigen-gezin/maak', { gezinsnaam: 'Verkoop', naam: 'Ouder', bevoegdGezin: true, privacyAkkoord: true }, ouder.token);
  const s = await f.ok('/api/rtf/eigen-gezin/sessie', {}, ouder.token), wie = { code: s.code, token: s.token };
  const F = (pad, body) => f.ok('/api/foundation/' + pad, body);
  const ad = (await F('markt/plaats', { ...wie, titel: 'Houten stoel', beschrijving: 'Stevige stoel', prijs: 10, akkoord: true })).ad;
  for (let i = 0; i < 3; i++) {
    const g = await F('gezin/maak', { gezinsnaam: 'M' + i, naam: 'Ouder', pin: '1357' });
    for (let j = 0; j < 2; j++) await F('markt/meld', { code: g.code, token: g.token, id: ad.id, reden: 'Nep ' + i });
  }
  assert.equal((await f.berichten(ouder, 'Uw advertentie staat even niet')).length, 1);
  const r = await rij('markt', ad.id);
  assert.deepEqual([r.melders, r.verborgen, r.redenen], [3, true, ['Nep 0', 'Nep 1', 'Nep 2']], 'elke melder telt een keer');
  assert.equal((await beslis('markt', ad.id, 'terugzetten')).status, 200);
  assert.equal((await f.berichten(ouder, 'Uw advertentie staat er weer')).length, 1);
  const g = await F('gezin/maak', { gezinsnaam: 'Kijkt', naam: 'Ouder', pin: '1357' }), kijkt = { code: g.code, token: g.token };
  assert.ok((await F('markt/lijst', kijkt)).ads.some(x => x.id === ad.id));
  await F('markt/meld', { ...kijkt, id: ad.id, reden: 'Toch nep' });
  assert.ok((await F('markt/lijst', kijkt)).ads.some(x => x.id === ad.id), 'een teruggezette advertentie verdwijnt niet vanzelf');
  assert.equal((await beslis('markt', ad.id, 'weghalen')).status, 200);
  assert.ok(!(await F('markt/lijst', kijkt)).ads.some(x => x.id === ad.id));
  assert.equal((await f.ok('/api/bezwaar/stand', { soort: 'markt', id: ad.id }, ouder.token)).besluit.magBezwaar, true);
});

test('5. stilte loopt af, en wissen haalt het lid eruit', async () => {
  const lid = await f.lid('Vergeetachtig');
  await f.o('casus/maak', { stad: f.stad, soort: 'voedsel', vraag: 'Pakket nodig', urgentie: 'acuut' }, f.coord.kantoor);
  await f.o('ruil/plaats', { stad: f.stad, soort: 'zoek', titel: 'Een wieg', idem: 'w' }, lid.token);
  await f.herstart({ RTG_KLOK: '+61d' });
  assert.equal((await wacht(lid, 'Is dit er nog?')).length, 1);
  assert.ok((await wacht(f.coord, 'Een hulpvraag staat stil')).length >= 1);
  const uit = await f.ok('/api/privacy/export', {}, lid.token);
  assert.equal(uit.foundation.buurtruil.aanbod[0].titel, 'Een wieg');
  await f.herstart({ RTG_KLOK: '+91d' });
  assert.equal((await wacht(lid, 'Je aanbod is uit de lijst')).length, 1);
  await f.o('ruil/plaats', { stad: f.stad, soort: 'zoek', titel: 'Toch een wieg', idem: 'w2' }, lid.token);
  await f.ok('/api/privacy/delete', {}, lid.token);
  assert.ok(!JSON.stringify(await f.o('ruil/lijst', { stad: f.stad }, ander.token)).includes(lid.codenaam));
});
