/* DE TIJDMACHINE EN DE UITVALANALYSE: twee vragen die niet meer beweren dan ze
   meten.

   TOEN (bedrijf/toen.js) -- de organisatie op een datum.
   1. HIJ ANTWOORDT OVER BESTAAN EN NIET OVER TOESTAND, en zegt dat zelf. Wat er
      op die dag stond is geteld uit het aanmaakmoment; of een contract toen al
      actief was, is niet vast te stellen.
   2. HIJ ERFT DE TWEE SCOPE-ASSEN. Wie een soort niet mag zien, ziet hem ook in
      het verleden niet.
   3. WAT NIET IN DE TIJD TE PLAATSEN IS, WORDT GETELD en verdwijnt niet stil
      uit de uitslag.

   UITVAL (bedrijf/uitval.js) -- wat valt er om als deze leverancier wegvalt.
   4. DE EERSTE STAP GAAT OP NAAM, EN DAT STAAT ERBIJ. Een leverancier bestaat
      hier niet als object; alles daarna loopt over echte sleutels, en per rij
      staat met "via" welke van de twee het was.
   5. DE KETEN LOOPT DOOR TOT DE KLANT EN ZIJN WERK -- gemeten, niet geraden.
   6. WAT DIT HUIS NIET WEET, STAAT ERBIJ: kans, kosten en onderaannemers.

   VERLOOP (bedrijf/toen.js) -- hoe is het daar gekomen.
   7. DE GEBEURTENISSEN ZELF, met wie en waarom. De route gaf altijd een lege lijst.
      Van een contract staat elke stap erin, van het concept tot de opzegging.
   8. WAT DE GEWONE WEG AFSCHERMT, SCHERMT DEZE OOK AF: per soort, per rij en per
      gebeurtenis.
   9. KIJKEN SCHRIJFT NIETS OP: wie leest, zit niemand in de weg die doorwerkt.
  10. DE REDEN IS ZO GESLOTEN ALS DE MEEST GESLOTEN REGEL VAN DEZELFDE HANDELING, ook in het
      dossier.
  11. WAT ER NIET STAAT, WORDT GEZEGD: afgeschermd, een soort die u niet ziet, of ingekort.
  12. WIE HET DEED STAAT ER MET ZIJN NAAM, en een nieuwe uitvoerder geeft een regel.

   Draai los: node --test test/werktoen.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer } = require('./helper');

let BASE, child;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werktoen-'));
const api = (pad, body) => fetch(BASE + '/api/bedrijf' + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const vandaag = new Date().toISOString().slice(0, 10);

let W, B, DIR, JU, KLANT;

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const w = (await api('/werkruimte/maak', { naam: 'Noordkaap Holding', land: 'NL' })).body;
  W = w.werkruimte; B = w.beheerToken;
  DIR = { werkruimte: W, beheerToken: B };
  const a = (await api('/lid/aanmeld', { werkruimte: W, naam: 'Joris' })).body;
  await api('/lid/besluit', { werkruimte: W, beheerToken: B, lidId: a.lidId, akkoord: true });
  await api('/lid/rollen', { werkruimte: W, beheerToken: B, lidId: a.lidId, rollen: ['jurist'] });
  JU = { werkruimte: W, lidToken: a.lidToken };

  KLANT = (await api('/klant/zet', Object.assign({ naam: 'Havenbedrijf', branche: 'logistiek' }, DIR))).body.klant;
  await api('/contract/zet', Object.assign({ titel: 'Vervoer', wederpartij: 'Fjordlijn Transport',
    soort: 'leverancier', klantId: KLANT.id, eindigt: '2027-01-01', waarde: 120000 }, DIR));
  await api('/contract/zet', Object.assign({ titel: 'Koeling', wederpartij: 'Fjordlijn Transport',
    soort: 'leverancier', eindigt: '2027-06-01', waarde: 40000 }, DIR));
  await api('/contract/zet', Object.assign({ titel: 'Planten', wederpartij: 'Groenhof',
    soort: 'leverancier', eindigt: '2027-06-01' }, DIR));
  await api('/ticket/maak', Object.assign({ onderwerp: 'Lading te laat', klantId: KLANT.id }, DIR));
  await api('/kans/maak', Object.assign({ klantId: KLANT.id, titel: 'Uitbreiding noord', bedrag: 50000 }, DIR));
});

test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. "toen" gaat over bestaan en niet over toestand, en zegt dat zelf', async () => {
  const nu = (await api('/toen', Object.assign({ datum: vandaag }, DIR))).body;
  const contract = nu.soorten.find(s => s.type === 'contract');
  assert.equal(contract.bestond, 3, 'alle drie de contracten bestonden vandaag');
  assert.equal(nu.wat, 'bestaan');
  /* Het antwoord moet ZELF zeggen dat dit over bestaan gaat en niet over
     toestand. De zin daarvoor is bijgewerkt toen de gebeurtenislaag er kwam:
     eerst luidde hij "NIET de toestand van toen -- er is geen gebeurtenislaag",
     nu wijst hij de laag aan die er inmiddels WEL is. De bewering blijft
     dezelfde, dus toetst hij de betekenis en niet de oude formulering: het
     woord bestaan, het woord toestand, en de route waar je die haalt. Alleen
     de oude tekst blijven eisen zou een toets zijn die vraagt of het gat er
     nog is. */
  assert.match(nu.let, /bestond|bestaan/i, 'het antwoord noemt zichzelf een bestaanstelling');
  assert.match(nu.let, /toestand/i, 'en zet zich af tegen de toestand van toen');
  assert.match(nu.let, /toen\/object/i, 'met de route waar de toestand wel te halen is');

  const eerder = (await api('/toen', Object.assign({ datum: '2020-01-01' }, DIR))).body;
  assert.equal(eerder.soorten.find(s => s.type === 'contract').bestond, 0,
    'in 2020 bestond er nog niets');
  assert.equal(eerder.soorten.find(s => s.type === 'contract').nu, 3, 'terwijl er nu drie zijn');
});

test('2. "toen" erft de twee scope-assen van het register', async () => {
  const joris = (await api('/toen', Object.assign({ datum: vandaag }, JU))).body;
  const soorten = joris.soorten.map(s => s.type).concat(joris.leeg);
  assert.ok(soorten.includes('contract'), 'de jurist ziet contracten');
  assert.ok(!soorten.includes('klant'), 'en klanten niet: die soort staat niet in zijn register');
});

test('3. wat niet in de tijd te plaatsen is, wordt geteld', async () => {
  const nu = (await api('/toen', Object.assign({ datum: vandaag }, DIR))).body;
  assert.equal(typeof nu.zonderDatum, 'number', 'er staat een telling');
  const perSoort = nu.soorten.every(s => typeof s.zonderDatum === 'number');
  assert.ok(perSoort, 'en per soort ook');
});

test('4. de eerste stap van de uitvalanalyse gaat op naam, en dat staat erbij', async () => {
  const u = (await api('/uitval', Object.assign({ wederpartij: 'Fjordlijn Transport' }, DIR))).body;
  assert.equal(u.contracten.length, 2, 'twee contracten op deze wederpartij');
  assert.equal(u.contracten[0].via, 'wederpartij op naam');
  assert.equal(u.waardeCenten, 16000000, 'met de opgetelde waarde uit de contracten zelf');
  assert.match(u.naamgrens.let, /bestaat in deze laag NIET als object/i);
});

test('5. de keten loopt door tot de klant en zijn werk, over echte sleutels', async () => {
  const u = (await api('/uitval', Object.assign({ wederpartij: 'Fjordlijn Transport' }, DIR))).body;
  assert.equal(u.klanten.length, 1, 'een klant hangt eraan');
  assert.equal(u.klanten[0].naam, 'Havenbedrijf');
  assert.equal(u.klanten[0].via, 'klantId op het contract', 'die stap is geen naamgok');
  assert.equal(u.tickets.length, 1, 'met zijn open ticket');
  assert.equal(u.kansen.length, 1, 'en zijn open verkoopkans');

  /* De jurist mag contracten zien maar geen klanten: dan houdt de keten op bij
     de contracten, en er wordt geen nul geteld. */
  const joris = (await api('/uitval', Object.assign({ wederpartij: 'Fjordlijn Transport' }, JU))).body;
  assert.equal(joris.contracten.length, 2);
  assert.equal(joris.klanten.length, 0, 'zonder recht "klant" komt de keten daar niet');
  assert.equal(joris.tickets.length, 0, 'en zonder klant ook geen tickets');
  /* De jurist heeft WEL het recht "besluit" (elke rol die contracten mag zien
     heeft dat vandaag), dus hier hoort een lege lijst en geen null: gekeken en
     niets gevonden. De null-tak is een grendel voor een rollenmodel dat kan
     veranderen; dat staat als zodanig in uitval.js en wordt hier niet als een
     bereikbaar pad voorgesteld. */
  assert.deepEqual(joris.besluiten, [], 'besluiten: gekeken, niets gevonden');
});

test('6. wat dit huis niet weet, staat erbij', async () => {
  const u = (await api('/uitval', Object.assign({ wederpartij: 'Fjordlijn Transport' }, DIR))).body;
  const namen = u.nietGemeten.map(n => n.wat).join(' | ');
  assert.match(namen, /waarschijnlijk/i, 'de kans op uitval');
  assert.match(namen, /kosten|kost/i, 'wat het zou kosten');
  assert.match(namen, /onderaannemers/i, 'en de keten erachter');

  const leeg = (await api('/uitval', Object.assign({ wederpartij: 'Nooitbestaan BV' }, DIR))).body;
  assert.deepEqual(leeg.contracten, []);
  assert.match(leeg.let, /geen geruststelling/i, 'niets gevonden is een uitslag, geen rust');
});

test('7. het verloop toont de gebeurtenissen zelf, met wie en waarom', async () => {
  const contract = (await api('/contract/zet', Object.assign({ titel: 'Schoonmaak', wederpartij: 'Glans BV',
    soort: 'leverancier', eindigt: '2027-06-01' }, DIR))).body.contract;
  const reden = 'de prijs ging voor de derde keer omhoog';
  assert.equal((await api('/contract/opzeggen', Object.assign({ contractId: contract.id, reden }, DIR))).status, 200);
  const ticket = (await api('/ticket/maak', Object.assign({ onderwerp: 'Deur klemt', klantId: KLANT.id }, DIR))).body.ticket;
  assert.equal((await api('/ticket/sluit', Object.assign({ ticketId: ticket.id, oplossing: 'scharnier vervangen' }, DIR))).status, 200);

  const alles = (await api('/verloop', DIR)).body;
  const [regel] = alles.regels.filter(r => r.objectId === contract.id);
  assert.equal(regel.eventType, 'contract.status');
  assert.equal(regel.naar.status, 'opgezegd');
  assert.equal(regel.reden, reden);
  assert.ok(regel.actor && regel.occurredAt);
  assert.equal(alles.aantal, alles.regels.length);
  assert.equal(alles.afgekapt, false);

  const een = (await api('/verloop', Object.assign({ type: 'ticket', id: ticket.id }, DIR))).body.regels;
  assert.deepEqual(een.map(r => [r.objectId, r.reden]), [[ticket.id, 'scharnier vervangen']], 'gevraagd naar een object');

  const joris = (await api('/verloop', JU)).body.regels;
  assert.ok(joris.some(r => r.objectId === contract.id), 'de jurist ziet het contract');
  assert.deepEqual([...new Set(joris.map(r => r.objectType))], ['contract'], 'en van tickets hoort hij niets');
});

test('7b. van een contract staat elke stap erin, met wie en waarom', async () => {
  const basis = { titel: 'Catering', soort: 'leverancier' }, reden = 'zij leveren vanaf nu ook het servies';
  const { id } = (await api('/contract/zet', Object.assign({ wederpartij: 'Glans BV', eindigt: '2027-06-01', waarde: 777,
    opzegtermijnDagen: 90, verplichtingen: ['borden'] }, basis, DIR))).body.contract;
  const na = (await api('/contract/zet', Object.assign({ contractId: id, wederpartij: 'Schim BV', eindigt: '2029-06-01', waarde: 77700,
    begint: '2027-03-01', opzegtermijnDagen: 5, stilzwijgend: true, verplichtingen: ['borden', 'glazen'], reden }, basis, JU))).body.contract;
  assert.deepEqual([na.verplichtingen, na.opzegtermijnDagen, na.stilzwijgend], [['borden', 'glazen'], 5, true], 'op het contract zelf staat het zoals het is');
  const { voorwaardenVersie } = (await api('/contracten', JU)).body.contracten.find(c => c.id === id);
  for (const partij of ['wij', 'wederpartij'])
    assert.equal((await api('/contract/teken', Object.assign({ contractId: id, voorwaardenVersie, partij, naam: 'R. Rahul' }, JU))).status, 200);
  await api('/contract/opzeggen', Object.assign({ contractId: id, reden: 'te duur' }, DIR));

  const { regels } = (await api('/verloop', Object.assign({ type: 'contract', id }, JU))).body;
  assert.ok(regels.every(r => r.occurredAt && !r.ongemeten), 'geen stap ging buitenom');
  assert.deepEqual(regels.reverse().map(r => [r.eventType, Object.values(r.van || {})[0], Object.values(r.naar).pop(), r.actor, r.reden]), [
    ['contract.aangemaakt', undefined, 77700, 'beheer', null],
    ['contract.wederpartij', 'Glans BV', 'Schim BV', 'Joris', reden],
    ['contract.begint', null, '2027-03-01', 'Joris', reden],
    ['contract.eindigt', '2027-06-01', '2029-06-01', 'Joris', reden],
    ['contract.waardeCenten', '77700', '7770000', 'Joris', reden],
    ['contract.opzegtermijnDagen', '90', '5', 'Joris', reden],
    ['contract.stilzwijgend', 'false', 'true', 'Joris', reden],
    ['contract.verplichtingen', '"borden"', '"borden", "glazen"', 'Joris', reden],
    ['contract.status', 'concept', 'actief', 'Joris', 'beide handtekeningen en alle goedkeuringen zijn rond'],
    ['contract.status', 'actief', 'opgezegd', 'beheer', 'te duur']]);
  const toen = (await api('/toen/object', Object.assign({ type: 'contract', id, datum: vandaag }, JU))).body;
  assert.deepEqual([toen.zeker, toen.toestand.status, toen.toestand.wederpartij], [true, 'opgezegd', 'Schim BV']);

  const besluit = (await api('/besluit/maak', Object.assign({ titel: 'Nieuwe keuken', onderbouwing: 'De oude lekt.' }, JU))).body.besluit;
  const b = (await api('/toen/object', Object.assign({ type: 'besluit', id: besluit.id, datum: vandaag }, JU))).body;
  assert.deepEqual([b.zeker, b.toestand.status], [true, 'advies'], 'ook van een besluit is het ontstaan bekend');

  const issue = (await api('/issue/maak', Object.assign({ titel: 'Knop doet niets' }, DIR))).body.issue;
  await api('/issue/stand', Object.assign({ issueId: issue.id, status: 'vervalt', reden: 'dubbel gemeld' }, DIR));
  const [vervallen] = (await api('/verloop', Object.assign({ type: 'issue', id: issue.id }, DIR))).body.regels;
  assert.deepEqual([vervallen.naar.status, vervallen.reden], ['vervalt', 'dubbel gemeld'], 'een verplichte reden staat er ook');
});

/* De volgende draaien de route zelf op een werkruimte die hier wordt neergezet: zo staat er
   per gebeurtenis precies een reden waarom iemand hem niet mag zien. */
const { SOORTEN } = require('../server/kern/werkcommand/soorten');
function route(w, wie, pad = '/api/bedrijf/verloop', body = {}) {
  const routes = {}; let bewaard = 0;
  const huis = { app: { post: (p, f) => { routes[p] = f; } }, db: { data: { werkruimtes: { [w.code]: w } } },
    save: () => { bewaard++; }, schoon: v => String(v || ''), besluitenOver: () => [], werkPoort: () => Object.assign({ w }, wie) };
  for (const deel of ['toen', 'inzicht']) require('../server/bedrijf/' + deel)(huis);
  let antwoord; const res = { json: a => { antwoord = a; }, status: () => res };
  routes[pad]({ body }, res);
  return Object.assign({}, antwoord, { bewaard });
}
const rij = (id, extra) => ({ [id]: Object.assign({ id, naam: id, titel: id, at: '2027-01-01T09:00:00.000Z' }, extra) });
const ALLES = [...new Set(SOORTEN.map(s => s.recht))].concat('geld', 'werkruimte');

test('8. wat de gewone weg afschermt, schermt het verloop ook af', () => {
  const event = (eventType, objectId, extra) => Object.assign({ id: eventType, objectType: eventType.split('.')[0], objectId, eventType,
    actor: 'Lisa', reden: 'daarom', bron: 'werk/proef', occurredAt: '2027-02-01T09:00:00.000Z' }, extra);
  const w = { code: 'PROEF', projecten: rij('P1'), taken: rij('T1'), kennis: rij('K1', { recht: 'geld' }), gebeurtenissen: [
    event('project.status', 'P1'), event('taak.kolom', 'T1'),
    event('project.aangemaakt', 'P1', { naar: { naam: 'P1', budgetCenten: 5000 } }),
    event('project.budgetCenten', 'P1'), event('project.praktijk-budget', 'P1', { bron: 'werk/praktijk' }),
    event('project.praktijk-plannen', 'P1', { bron: 'werk/praktijk' }), event('taak.wie', 'T1', { bron: 'werk/overdracht' }),
    event('kennis.version', 'K1'), event('project.status', 'P-WEG', { id: 'weg' })] };
  const ziet = (rechten, extern) => route(w, { l: { extern }, rechten }).regels.map(r => r.eventType).sort();
  const zonder = (...weg) => ALLES.filter(r => !weg.includes(r));

  const alle = ['kennis.version', 'project.aangemaakt', 'project.budgetCenten', 'project.praktijk-budget', 'project.praktijk-plannen',
    'project.status', 'taak.kolom', 'taak.wie'];
  assert.deepEqual(ziet(ALLES), alle, 'met alle rechten alles, behalve van wat er niet meer is');
  const behalve = (...weg) => alle.filter(e => !weg.includes(e));
  assert.deepEqual(ziet(zonder('geld')), behalve('kennis.version', 'project.budgetCenten', 'project.praktijk-budget'));
  assert.deepEqual(ziet(zonder('klant')), behalve('project.praktijk-budget', 'project.praktijk-plannen'));
  assert.deepEqual(ziet(zonder('mens')), behalve('taak.wie'));
  assert.deepEqual(ziet(ALLES, true), behalve('project.praktijk-budget', 'project.praktijk-plannen', 'taak.wie'), 'een externe');
  assert.deepEqual(ziet(['project']), ['project.aangemaakt', 'project.status', 'taak.kolom']);
  assert.deepEqual(ziet([]), []);

  const begin = rechten => route(w, { l: {}, rechten }).regels.find(r => r.eventType === 'project.aangemaakt').naar;
  assert.deepEqual(begin(['project']), { naam: 'P1' }, 'het project wel, het budget waarmee het begon niet');
  assert.equal(begin(['project', 'geld']).budgetCenten, 5000);
  assert.equal(w.gebeurtenissen[2].naar.budgetCenten, 5000, 'het log zelf blijft heel');
});

test('9. kijken schrijft niets op', () => {
  const w = { code: 'PROEF', projecten: rij('P1', { status: 'loopt' }), gebeurtenisStand: { 'project P1 status': 'loopt' } };
  const wie = { l: {}, rechten: ALLES };
  const leest = (pad, body) => { const voor = JSON.stringify(w), uit = route(w, wie, pad, body);
    assert.equal(uit.bewaard, 0); assert.equal(JSON.stringify(w), voor, 'geen veld erbij, ook geen lege lijst'); return uit; };
  const toen = { type: 'project', id: 'P1', datum: '2027-03-01' };
  assert.deepEqual(leest().regels, []);
  assert.match(leest('/api/bedrijf/toen/object', toen).let, /niet vanaf zijn ontstaan/);

  w.projecten.P1.status = 'gestopt';
  const [regel, ...rest] = leest().regels;
  assert.deepEqual(rest, []);
  assert.deepEqual([regel.van, regel.naar, regel.ongemeten, regel.occurredAt], [{ status: 'loopt' }, { status: 'gestopt' }, true, null],
    'een wijziging buiten de laag om staat er wel');
  assert.deepEqual(leest().regels, [regel], 'voor elke lezer dezelfde regel');
  assert.deepEqual([leest('/api/bedrijf/toen/object', toen).zeker, leest('/api/bedrijf/toen/object', toen).onzeker], [false, 1]);
  assert.deepEqual(leest('/api/bedrijf/verloop', { type: 'taak' }).regels, []);
});

test('10. de reden is zo gesloten als de meest gesloten regel van dezelfde handeling', () => {
  const event = (id, eventType, reden, extra) => Object.assign({ id, objectType: eventType.split('.')[0], objectId: eventType[0].toUpperCase() + '1',
    eventType, actor: 'Lisa', reden, bron: 'werk/project', occurredAt: '2027-02-01T09:00:00.000Z' }, extra);
  const w = { code: 'PROEF', projecten: rij('P1'), kennis: rij('K1'), journaal: [
    { id: 'j1', wat: 'praktijk-budget', waarover: 'P1', wie: 'Lisa', reden: 'de marge op deze klant', at: '2027-02-01T09:00:00.000Z' },
    { id: 'j2', wat: 'project-gewijzigd', waarover: 'P1', wie: 'Lisa', reden: 'status', at: '2027-02-01T09:00:00.000Z' }], gebeurtenissen: [
    event('a', 'project.status', 'de aannemer is failliet'), event('b', 'project.budgetCenten', 'de aannemer is failliet'),
    event('c', 'project.eigenaar', 'Eef is langdurig ziek'), event('d', 'project.werkvorm', 'Eef is langdurig ziek'),
    event('e', 'project.status', 'de vergunning is binnen'), event('f', 'project.status', null),
    event('g', 'kennis.version', 'Personeel: drie mensen vertrekken', { bron: 'workos/loop' }),
    event('h', 'lid.rollen', 'neemt over van wie geschorst is')], leden: rij('L1') };
  const leest = (rechten, extern) => Object.fromEntries(route(w, { l: { extern }, rechten }).regels
    .map(r => [r.id, r.redenAfgeschermd ? 'afgeschermd' : r.reden]));
  const open = { a: 'de aannemer is failliet', b: 'de aannemer is failliet', c: 'Eef is langdurig ziek', d: 'Eef is langdurig ziek',
    e: 'de vergunning is binnen', f: null, g: 'Personeel: drie mensen vertrekken', h: 'neemt over van wie geschorst is' };
  const zonder = (...weg) => ALLES.filter(r => !weg.includes(r));
  assert.deepEqual(leest(ALLES), open);
  assert.deepEqual(leest(zonder('geld')), (({ b, ...rest }) => ({ ...rest, a: 'afgeschermd' }))(open), 'budget en status in een keer');
  assert.deepEqual(leest(zonder('mens')), (({ h, ...rest }) => ({ ...rest, c: 'afgeschermd', d: 'afgeschermd' }))(open), 'waarom het werk van iemand anders werd');
  assert.deepEqual(leest(ALLES, true), { ...open, c: 'afgeschermd', d: 'afgeschermd' }, 'een externe leest dat ook niet');
  assert.deepEqual(leest(zonder('besluit')), { ...open, g: 'afgeschermd' }, 'de titel van een besluit');
  assert.deepEqual(leest(zonder('werkruimte')), { ...open, h: 'afgeschermd' }, 'waarom iemand een rol kreeg');
  assert.equal(w.gebeurtenissen[0].reden, 'de aannemer is failliet', 'het log zelf blijft heel');

  const dossier = (rechten, extern) => route(w, { l: { extern }, rechten }, '/api/bedrijf/dossier', { type: 'project', id: 'P1' })
    .tijdlijn.filter(r => r.bron === 'werkruimte').map(r => [r.wat, r.reden]);
  const [praktijk, gewoon] = [['praktijk-budget', 'de marge op deze klant'], ['project-gewijzigd', 'status']];
  assert.deepEqual(dossier(ALLES), [praktijk, gewoon]);
  assert.deepEqual(dossier(zonder('klant')), [['praktijk-budget', null], gewoon], 'het dossier vertelt niet wat er met de klant is besproken');
  assert.deepEqual(dossier(ALLES, true), [['praktijk-budget', null], gewoon]);
});

test('10b. de werkinstructie bij een overdracht volgt het kennisartikel erachter', () => {
  const zin = 'boek het verlies op 4900', act = { bron: 'werk/overdracht', reden: zin, actor: 'L2', occurredAt: '2027-02-01T09:00:00.000Z', objectType: 'taak', objectId: 'T1' };
  const w = { code: 'PROEF', leden: rij('L2'), kennis: { ...rij('K1', { recht: 'geld' }), ...rij('K2') },
    taken: rij('T1', { overdracht: { id: 'O2', artikelId: 'K2' }, overdrachtHistorie: [{ id: 'h1', overdrachtId: 'O1', artikelId: 'K1' }] }), gebeurtenissen: [
      { id: 'a', eventType: 'taak.wie', naar: { wie: 'Vera' }, ...act },
      { id: 'b', eventType: 'taak.overdracht-aannemen', naar: { overdrachtId: 'O1' }, ...act },
      { id: 'c', eventType: 'taak.overdracht-voorstellen', naar: { overdrachtId: 'O2' }, ...act, reden: 'bel eerst de klant' },
      { id: 'd', eventType: 'taak.wie', naar: { wie: 'Eef' }, ...act, reden: 'gekoppeld op naam' }] };
  const leest = rechten => Object.fromEntries(route(w, { l: { id: 'L9' }, rechten }).regels.map(r => [r.id, r.redenAfgeschermd ? 'afgeschermd' : r.reden]));
  assert.deepEqual(leest(ALLES), { a: zin, b: zin, c: 'bel eerst de klant', d: 'gekoppeld op naam' });
  const zonderGeld = leest(ALLES.filter(r => r !== 'geld'));
  assert.deepEqual(zonderGeld, { a: 'afgeschermd', b: 'afgeschermd', c: 'bel eerst de klant', d: 'gekoppeld op naam' });
  w.taken.T1.overdrachtHistorie = [];
  assert.equal(leest(ALLES).b, 'afgeschermd', 'is de overdracht niet te vinden, dan blijft de zin dicht');
});

test('11. wat er niet staat, wordt gezegd: afgeschermd, een soort die u niet ziet, of ingekort', () => {
  const w = { code: 'PROEF', projecten: rij('P1'), gebeurtenissen: Array.from({ length: 301 }, (_, i) => ({ id: 'g' + i, objectType: 'project',
    objectId: 'P1', eventType: 'project.status', reden: null, bron: 'werk/project', actor: 'Lisa', occurredAt: '2027-02-01T09:00:00.000Z' })) };
  const lang = route(w, { l: {}, rechten: ALLES });
  assert.deepEqual([lang.regels.length, lang.aantal, lang.totaal, lang.afgekapt, lang.regels[0].id], [300, 300, 301, true, 'g300']);
  w.gebeurtenissen.pop();
  const heel = route(w, { l: {}, rechten: ALLES });
  assert.deepEqual([heel.aantal, heel.totaal, heel.afgekapt], [300, 300, false]);

  assert.doesNotMatch(heel.let, /uw rechten/, 'wie alles mag zien, mist niets');
  assert.match(route(w, { l: {}, rechten: ['project'] }).let, /uw rechten niet tonen.*budgetten; afspraken met klanten; .*besluit/);
  const extern = route(w, { l: { extern: true }, rechten: ALLES }).let;
  assert.match(extern, /afspraken met klanten; waarom werk van iemand anders werd\)/);
  assert.doesNotMatch(extern, /budgetten/, 'alleen wat deze lezer werkelijk mist');

  /* Wie projecten niet ziet, leest anders in een lege lijst dat er niets is gebeurd. Een soort
     die niet bestaat, krijgt dezelfde zin. */
  const zonderProject = { l: {}, rechten: ALLES.filter(r => r !== 'project') };
  const [project, onzin] = ['project', 'onzin'].map(type => route(w, zonderProject, '/api/bedrijf/verloop', { type }));
  assert.deepEqual([project.regels, onzin.regels], [[], []]);
  assert.match(project.let, /onderwerpen die u elders ook niet ziet\)\. Een lege lijst betekent voor u dus niet dat er niets gebeurde/);
  assert.equal(project.let, onzin.let);
  assert.match(route(w, zonderProject).let, /elders ook niet ziet/, 'ook zonder te vragen naar een soort');
  assert.doesNotMatch(route(w, zonderProject, '/api/bedrijf/verloop', { type: 'contract' }).let, /uw rechten/, 'een soort die hij wel ziet');
});

test('12. wie het deed staat er met zijn naam, en een nieuwe eigenaar geeft een regel', () => {
  const act = { objectType: 'project', objectId: 'P1', bron: 'werk/project', reden: 'met pensioen', actor: '3da1344a', occurredAt: '2027-02-01T09:00:00.000Z' };
  const w = { code: 'PROEF', projecten: rij('P1'), leden: { '3da1344a': { id: '3da1344a', naam: 'Dirk Directeur' } }, gebeurtenissen: [
    { id: 'a', eventType: 'project.eigenaar', van: { eigenaar: 'Dirk' }, naar: { eigenaar: 'Vera' }, ...act },
    { id: 'b', eventType: 'project.eigenaarId', van: { eigenaarId: '1' }, naar: { eigenaarId: '2' }, ...act },
    { id: 'c', eventType: 'project.eigenaarId', van: { eigenaarId: '2' }, naar: { eigenaarId: '3' }, ...act, actor: 'beheer' },
    { id: 'd', eventType: 'project.status', ...act, actor: 'constructor' }, { id: 'e', eventType: 'project.status', ...act, actor: null },
    // zo schrijft een beheerder in productie zich op; en een regel over alleen het nummer, van een andere handeling dan de vorige
    { id: 'f', eventType: 'project.eigenaar', ...act, actor: 'lid:3da1344a', samen: 'f' }, { id: 'g', eventType: 'project.eigenaarId', ...act, actor: 'lid:3da1344a', samen: 'f' },
    { id: 'h', eventType: 'project.eigenaar', ...act, samen: 'h' }, { id: 'i', eventType: 'project.eigenaarId', ...act }] };
  const { regels } = route(w, { l: {}, rechten: ALLES });
  assert.deepEqual(regels.reverse().map(r => [r.id, r.actor]), [['a', 'Dirk Directeur'], ['c', 'beheer'], ['d', 'constructor'], ['e', null],
    ['f', 'Dirk Directeur'], ['h', 'Dirk Directeur'], ['i', 'Dirk Directeur']]);
  assert.ok(regels.every(r => !('samen' in r)), 'wat bij elkaar hoort is voor de laag zelf, niet voor de lezer');
  assert.equal(w.gebeurtenissen[0].actor, '3da1344a', 'het log zelf blijft heel');
});
