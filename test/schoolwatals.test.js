/* RTG School: directie en bestuur rekenen een verandering door.

   Wat hier hard wordt gemaakt:
   - de som klopt, en zonder norm van de school komt er geen antwoord op die vraag;
   - een klas zonder rooster wordt genoemd en telt niet stil mee als nul;
   - twee lessen op hetzelfde uur gaan nooit naar dezelfde collega of hetzelfde lokaal;
   - er verandert niets aan de school, en een leraar zonder bestuursrol krijgt 403.
   Draai los: node --test test/schoolwatals.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop } = require('./helper');
const R = require('../server/school/watals-regels');

const vol = (n) => Array.from({ length: n }, (_, i) => ({ sleutel: 'L' + i }));
const klas = (naam, aantal, leraarId, rooster) => ({ naam, code: naam, leraarId, leraar: leraarId, leerlingen: vol(aantal), rooster });
const r = (dag, van, tot, lokaal, vak) => ({ dag, van, tot, lokaal, vak: vak || 'rekenen' });

test('meer leerlingen: klassen, lesuren en docenten volgen uit de normen van de school', () => {
  const klassen = [klas('1A', 25, 'a', [r('ma', '08:30', '10:30', '1')]), klas('1B', 25, 'b', [r('ma', '08:30', '12:30', '2')])];
  const uit = R.leerlingen(klassen, { procent: 20, maxPerKlas: 25, urenPerDocent: 2 });
  assert.deepEqual(uit.leerlingen, { nu: 50, dan: 60 });
  assert.deepEqual([uit.teVol, uit.klassenNodig, uit.extraKlassen, uit.lesurenPerKlas, uit.extraLesuren, uit.extraDocenten], [2, 3, 1, 3, 3, 1.5]);
  const zonderNorm = R.leerlingen(klassen, { procent: 20, maxPerKlas: null, urenPerDocent: null });
  assert.deepEqual([zonderNorm.teVol, zonderNorm.klassenNodig, zonderNorm.extraDocenten], [null, null, null], 'geen norm, geen antwoord');
  assert.equal(R.leerlingen(klassen, { procent: -100, maxPerKlas: 25 }).klassenNodig, 0);
});

test('uitval: een collega met een eigen klas op dat uur telt niet, en een collega neemt maar een les tegelijk', () => {
  const klassen = [klas('1A', 20, 'a', [r('ma', '09:00', '10:00', '1'), r('di', '09:00', '10:00', '1')]),
    klas('1B', 20, 'a', [r('ma', '09:30', '10:30', '2')]), klas('1C', 20, 'b', [r('di', '08:30', '09:30', '3')]),
    Object.assign(klas('1D', 20, 'a', [r('wo', '09:00', '10:00', '4')]), { leraren: [{ id: 'a' }, { id: 'c' }] })];
  const docenten = [{ id: 'a', naam: 'Ada' }, { id: 'b', naam: 'Bo' }];
  const uit = R.uitval(klassen, docenten, ['a']);
  assert.deepEqual([uit.zonderDocent, uit.deels, uit.lesuren], [['1A', '1B', '1D'], [], 4], 'een vast teamlid dat hier niet meer werkt vangt niets op');
  assert.deepEqual(uit.lessen.find(l => l.klas === '1A' && l.dag === 'di').vrij, [], 'Bo geeft dan zelf les');
  assert.equal(uit.nietOpTeVangen, 2, 'de les van dinsdag, en een van de twee tegelijk op maandag');
  const metC = R.uitval(klassen, [...docenten, { id: 'c', naam: 'Cas' }], ['a']);
  assert.deepEqual([metC.deels, metC.nietOpTeVangen], [['1D'], 0]);
});

test('een lokaal dicht: elk leeg lokaal wordt een keer vergeven', () => {
  const klassen = [klas('1A', 20, 'a', [r('ma', '09:00', '10:00', 'B1')]), klas('1B', 20, 'b', [r('ma', '09:00', '10:00', 'b1 ')]),
    klas('1C', 20, 'c', [r('di', '09:00', '10:00', 'B2'), r('wo', '09:00', '10:00', '')])];
  assert.deepEqual(R.lokalenVan(klassen), ['b1', 'B2'], 'hoofdletters en spaties maken geen tweede lokaal');
  const uit = R.lokaalDicht(klassen, ['b1']);
  assert.deepEqual([uit.lessen.length, uit.verplaatsbaar, uit.zonderPlek, uit.zonderLokaal], [2, 1, 1, 1]);
});

test('budget: wat al is uitgegeven telt mee, en een onleesbare tijd telt als geen rooster', () => {
  const uit = R.budget([{ naam: 'Boeken', centen: 10000, besteed: 9500 }, { naam: 'Sport', centen: 5000 }], -10);
  assert.deepEqual([uit.totaal, uit.tekort, uit.budgetten[0].over], [{ nu: 15000, dan: 13500, besteed: 9500 }, 1, -500]);
  assert.deepEqual(R.zonderRooster([klas('X', 1, 'a', [r('ma', 'half 9', '10:00', '1')]), klas('Y', 1, 'a', []), klas('Z', 1, 'a', [r('ma', '08:30', '10:00')])]), ['X', 'Y']);
});

test('over de lijn: alleen directie en bestuur, en er verandert niets', async (t) => {
  const srv = await startServer({ env: { SMTP_URL: '' } }); t.after(() => stop(srv.child));
  const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
    .then(async x => ({ status: x.status, body: await x.json().catch(() => ({})) }));
  const F = '/api/foundation/school/';
  const sch = (await post(F + 'school/maak', { naam: 'De Linde', plaats: 'Zwolle' })).body;
  const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
  const dir = { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken }, mens = {};
  for (const naam of ['Noor', 'Sem', 'Bestuurslid']) {
    mens[naam] = (await post(F + 'personeel/aanmeld', { schoolCode: sch.schoolCode, naam, rol: 'leraar' })).body;
    await post(F + 'personeel/besluit', { ...dir, personeelId: mens[naam].personeelId, akkoord: true });
  }
  assert.equal((await post(F + 'personeel/rollen', { ...dir, personeelId: mens.Bestuurslid.personeelId, rollen: ['bestuur'] })).status, 200);
  const alsNoor = { schoolCode: sch.schoolCode, personeelToken: mens.Noor.personeelToken };
  assert.equal((await post('/api/foundation/school/watals', { ...dir, soort: 'leerlingen', procent: 10 })).status, 409, 'zonder klassen valt er niets te rekenen');
  const k = (await post(F + 'leraar/klas/maak', { ...alsNoor, naam: '3A', trap: 'po', fase: 'po-g3' })).body;
  await post(F + 'leraar/klas/maak', { ...alsNoor, naam: '3B', trap: 'po', fase: 'po-g3' });
  assert.equal((await post(F + 'rooster/zet', { ...alsNoor, klasCode: k.code, rooster: [r('ma', '08:30', '10:30', '12')] })).status, 200);
  assert.match((await post('/api/foundation/school/watals', { ...dir, soort: 'leerlingen', procent: 10 })).body.error, /nog geen leerlingen/);
  const g = (await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' })).body;
  const kind = (await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind' })).body.profiel;
  const kindToken = (await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.id })).body.token;
  assert.equal((await post(F + 'koppel', { code: g.code, token: kindToken, klasCode: k.code })).status, 200);
  await post(F + 'budget/zet', { ...dir, naam: 'Boeken', bedrag: 100, besteding: 95 });

  const stand = async () => JSON.stringify([(await post(F + 'directie/cockpit', dir)).body.klassen, (await post(F + 'organisatie', dir)).body, (await post(F + 'journaal', dir)).body.aantal]);
  const voor = await stand(), wa = (v, wie) => post('/api/foundation/school/watals', { ...(wie || dir), ...v });
  const begin = (await wa({})).body;
  assert.deepEqual([begin.docenten.map(d => d.naam), begin.lokalen, begin.budgetten, begin.klassen], [['Noor', 'Sem'], ['12'], 1, 2], 'een bestuurslid is geen docent');
  const uitval = (await wa({ soort: 'uitval', docenten: [mens.Noor.personeelId] })).body;
  assert.deepEqual([uitval.uitkomst.zonderDocent, uitval.uitkomst.lesuren, uitval.uitkomst.lessen[0].vrij], [['3A', '3B'], 2, ['Sem']]);
  assert.match(uitval.ontbreekt[0], /3B/, 'de klas zonder rooster staat erbij');
  assert.equal((await wa({ soort: 'lokaal', lokalen: ['12'] })).body.uitkomst.zonderPlek, 1);
  assert.equal((await wa({ soort: 'budget', procent: '-10' })).body.uitkomst.tekort, 1);
  const groei = (await wa({ soort: 'leerlingen', procent: 100 })).body;
  assert.deepEqual(groei.uitkomst.leerlingen, { nu: 1, dan: 2 });
  assert.match(groei.ontbreekt.join(' '), /Geteld zijn de 1 .*staan er 0 ingeschreven.*Zonder grootste klas/);
  for (const v of [{ soort: 'leerlingen', procent: '' }, { soort: 'leerlingen', procent: 10, maxPerKlas: 'veel' }, { soort: 'uitval', docenten: ['x'] }, { soort: 'lokaal', lokalen: 'nee' }, { soort: 'kans' }])
    assert.equal((await wa(v)).status, 400, JSON.stringify(v));
  assert.equal(await stand(), voor, 'geen enkele vraag liet iets achter');

  const bestuur = { schoolCode: sch.schoolCode, personeelToken: mens.Bestuurslid.personeelToken };
  assert.equal((await wa({ soort: 'budget', procent: 5 }, bestuur)).status, 200);
  assert.equal((await wa({}, alsNoor)).status, 403, 'een leraar zonder bestuursrol');
  assert.equal((await wa({}, { schoolCode: sch.schoolCode, beheerToken: 'fout' })).status, 403);
});
