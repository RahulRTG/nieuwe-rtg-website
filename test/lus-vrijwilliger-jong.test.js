/* VRIJWILLIGER VAN 16 OF 17 (besluit eigenaar, 30 december 2026): een ouder zegt ja met het eigen
   account, het werk is licht en gemarkeerd, en intrekken stopt alles. Langs de echte routes. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), rtflus = require('./lib/rtflus-fixture');
const { gezinAanAccount } = require('./gezinaccount');
const grens = require('../server/kern/rtfos/vrijwilligerleeftijd');
const geboren = (jaar, dagen = 0) => { const d = new Date(Date.now() + dagen * 86400000); return (d.getUTCFullYear() - jaar) + d.toISOString().slice(4, 10); };
const JARIG = geboren(18, 20); // wordt over twintig dagen 18
const WAAROM = 'Ik wil helpen bij de voedselronde.';
let f, ouder, gezin, noor, id, act, zwaar;
const meld = (l, body = {}) => f.post('/api/rtfos/vrijwilliger-mijn/aanmelden', { stad: f.stad, waarom: WAAROM, voornaam: 'Noor', gezin: gezin.code, ...body }, l.token);
const beslis = (akkoord, wie = ouder, welk = id) => f.post('/api/rtfos/vrijwilliger-ouder/beslis', { id: welk, akkoord }, wie.token);
const rijen = async () => (await f.o('vrijwilligers', { stad: f.stad }, f.coord.kantoor)).vrijwilligers;
const kantoor = (pad, body) => f.post('/api/rtfos/' + pad, body, f.coord.kantoor);
const wachtOp = (l, titel) => h.wachtOpWaarde(async () => { const r = await f.berichten(l, titel); return r.length && r; }, { ms: 10000, wat: 'het bericht: ' + titel });

test.before(async () => {
  f = await rtflus('jong', { rol: 'projectleider', vlaggen: ['volunteer_management', 'food_distribution', 'youth_programs', 'events'],
    env: { OFFICE_CODE: 'RTG-OFFICE', RTG_DEMO: '1', RTF_GEZIN_ACCOUNTPLICHT: '1' } });
  gezin = await gezinAanAccount(f.srv.base, { kind: { naam: 'Noor', geboortedatum: JARIG } });
  ouder = gezin.ouder;
  noor = await f.lid('Noor Echtenaam', { geboren: JARIG });
});
test.after(() => f && f.klaar());

test('0. de grens staat op een plek, en een nieuwe soort is dicht', () => {
  const VOG = require('../server/kern/rtfos/vrijwilligers').VOG_VERPLICHT;
  assert.deepEqual([grens.VANAF, grens.VOLWASSEN], [16, 18]);
  assert.ok(!grens.LICHT.project.some(s => VOG.includes(s) || ['noodfonds', 'schuldhulp', 'eenzaamheid'].includes(s)));
  assert.deepEqual(['10:00', '10:00-13:00', '', 'avond', '21:00-01:00', '06:30', '22:30'].map(grens.overdag), [true, true, false, false, false, false, false]);
});

test('1. onder 16 dicht; 16 en 17 alleen met een ouder uit een echt gezin; het kantoor ziet nog niets', async () => {
  const kind = await f.lid('Te Jong', { geboren: geboren(15, -30) });
  assert.equal((await meld(kind)).status, 403);
  const mijn = await f.o('vrijwilliger-mijn', {}, noor.token);
  assert.deepEqual([mijn.vanaf, mijn.ouderNodig], [16, true]);
  assert.equal((await meld(noor, { voornaam: '', gezin: '' })).status, 403, 'zonder ouder niet');
  assert.equal((await meld(noor, { ouderAkkoord: true, voornaam: '' })).status, 403, 'een eigen vinkje telt niet');
  const ander = await f.lid('Andere Tiener', { geboren: geboren(17, -40) });
  const mis = await meld(ander); // een andere geboortedatum hoort niet bij dit profiel, en dat hoort hij niet
  const [a, b] = await Promise.all([meld(noor), meld(noor)]);
  assert.deepEqual([a.status, b.status], [200, 200], JSON.stringify(a.body)); id = a.body.dossier.id;
  assert.equal(b.body.dossier.id, id); assert.equal(a.body.dossier.wachtOpOuder, true);
  const zelfde = d => ({ ...d, id: 0, sinds: 0 });
  assert.deepEqual([mis.status, zelfde(mis.body.dossier)], [200, zelfde(a.body.dossier)], 'raak of mis: hetzelfde antwoord');
  assert.equal((await kantoor('vrijwilliger/besluit', { id: mis.body.dossier.id, besluit: 'aannemen' })).status, 409);
  for (const wie of [ander, ouder]) assert.equal((await beslis(true, wie, mis.body.dossier.id)).status, 404, 'op een aanmelding zonder ouder zegt niemand ja');
  const bel = await f.berichten(ouder, 'Uw kind wil vrijwilliger worden');
  assert.equal(bel.length, 1); assert.ok(!/\bNoor\b/.test(JSON.stringify(bel)));
  assert.equal((await rijen()).length, 0); assert.equal((await f.berichten(f.coord, 'Nieuwe aanmelding')).length, 0);
  assert.equal((await kantoor('vrijwilliger/besluit', { id, besluit: 'aannemen' })).status, 409);
});

test('2. alleen de eigen ouder beslist, en ja is een keer ja', async () => {
  assert.equal((await beslis(true, noor)).status, 404, 'de jongere zelf niet');
  assert.equal((await beslis(true, f.coord)).status, 404, 'een vreemde niet');
  assert.equal((await f.post('/api/rtfos/vrijwilliger-ouder/beslis', { id, akkoord: true })).status, 401);
  assert.equal((await beslis('ja')).status, 400);
  const k = (await f.o('vrijwilliger-ouder', {}, ouder.token)).kinderen;
  assert.deepEqual([k.length, k[0].naam, k[0].stad, k[0].stand], [1, 'Noor', 'Zwolle', 'gevraagd']);
  const r = await Promise.all([beslis(true), beslis(true)]);
  assert.deepEqual(r.map(x => x.status), [200, 200]);
  assert.equal((await f.berichten(noor, 'Uw ouder geeft toestemming')).length, 1);
  assert.equal((await f.berichten(f.coord, 'Nieuwe aanmelding')).length, 1);
  const [v] = await rijen();
  assert.equal(v.jongere, true); assert.equal(v.naam, noor.codenaam);
  // zonder de codenaam zelf: er bestaat een codenaam "Noordelijke Ster"
  assert.ok(!/\bNoor\b|user-|profielId/.test(JSON.stringify({ ...v, naam: '' })), 'het kantoor ziet geen naam en geen ouder: ' + JSON.stringify(v));
  assert.equal((await kantoor('vrijwilliger/besluit', { id, besluit: 'aannemen' })).status, 200);
  assert.equal((await kantoor('vrijwilliger/zet', { id, gedragscode: true, vogGeldigTot: '2030-01-01' })).status, 200);
});

test('3. alleen licht werk dat de organisatie zelf markeert; geen jeugd, geen geld, geen nacht', async () => {
  // ZAKT OP: vrijwilligers-inzet.js of activiteiten-beheer.js zonder weigerJongere
  const maak = async (pad, b) => (await f.o(pad + '/maak', { stad: f.stad, capaciteit: 10, budget: 0, ...b }, f.coord.kantoor));
  const voedsel = (await maak('project', { naam: 'Voedselronde', soort: 'voedsel' })).project;
  const huiswerk = (await maak('project', { naam: 'Huiswerkklas', soort: 'huiswerk' })).project;
  const koppel = projectId => kantoor('vrijwilliger/koppel', { id, projectId });
  assert.equal((await koppel(voedsel.id)).status, 403, 'niet gemarkeerd');
  assert.equal((await koppel(huiswerk.id)).status, 403, 'kinderen: ook met een geldige VOG niet');
  assert.equal(voedsel.kanVanaf16, true); assert.equal(huiswerk.kanVanaf16, false);
  assert.equal((await kantoor('project/zet', { id: huiswerk.id, vanaf16: true, lichtBevestigd: true })).status, 403);
  assert.equal((await kantoor('project/zet', { id: voedsel.id, vanaf16: true })).status, 400, 'eerst bevestigen');
  for (let i = 0; i < 2; i++) assert.equal((await kantoor('project/zet', { id: voedsel.id, vanaf16: true, lichtBevestigd: true })).body.project.vanaf16, true);
  assert.equal((await koppel(voedsel.id)).status, 200);

  act = (await maak('activiteit', { naam: 'Buurtmaaltijd', soort: 'buurtmaaltijd', tijd: '17:00-20:00', wanneer: '2030-01-01' })).activiteit;
  zwaar = (await maak('activiteit', { naam: 'Collecte', soort: 'fondsenwerving', tijd: '12:00' })).activiteit;
  const nacht = (await maak('activiteit', { naam: 'Late maaltijd', soort: 'buurtmaaltijd', tijd: '21:00-01:00' })).activiteit;
  const erbij = a => kantoor('activiteit/begeleiders', { id: a.id, ids: [id] });
  for (const a of [act, zwaar, nacht]) assert.equal((await erbij(a)).status, 403, a.naam);
  for (const a of [zwaar, nacht]) assert.equal((await kantoor('activiteit/zet', { id: a.id, vanaf16: true, lichtBevestigd: true })).status, 403, a.naam);
  assert.equal((await kantoor('activiteit/zet', { id: act.id, vanaf16: true, lichtBevestigd: true })).status, 200);
  assert.equal((await erbij(act)).status, 200);
  const werk = (await f.o('vrijwilliger-ouder', {}, ouder.token)).kinderen[0].werk.map(w => w.naam);
  assert.deepEqual(werk, ['Voedselronde', 'Buurtmaaltijd'], 'de ouder ziet waarvoor');
  // de tijd schuift naar de nacht: de markering vervalt en de jongere gaat eraf, met bericht
  const later = (await kantoor('activiteit/zet', { id: act.id, tijd: '23:00' })).body.activiteit;
  assert.deepEqual([later.vanaf16, later.begeleiders], [false, 0]);
  assert.equal((await f.berichten(noor, 'U bent van een taak af')).length, 1);
  assert.equal((await kantoor('activiteit/zet', { id: act.id, tijd: '17:00', vanaf16: true, lichtBevestigd: true })).status, 200);
  assert.equal((await erbij(act)).status, 200);
  assert.equal((await kantoor('uitleen/vraag', { vrijwilligerId: id, naarStad: f.stad, tot: '2030-01-01', reden: 'hulp nodig' })).status >= 400, true);
});

test('3b. zonder account bevestigt het kantoor "18 of ouder"; tot dan geen nieuwe inzet, wat liep blijft', async () => {
  // ZAKT OP: vrijwilligerleeftijd.js zonder onbevestigd in weigerJongere
  const maakV = async b => (await kantoor('vrijwilliger/maak', { stad: f.stad, ...b })).body.vrijwilliger;
  const p = (await f.o('project/maak', { stad: f.stad, naam: 'Voedselbank', soort: 'voedsel', capaciteit: 10, budget: 0 }, f.coord.kantoor)).project;
  const a = await maakV({ naam: 'Zonder Bevestiging', volwassen: 'ja' }), b = await maakV({ naam: 'Met Bevestiging', volwassen: true });
  assert.deepEqual([a.leeftijdOnbevestigd, b.leeftijdOnbevestigd], [true, false], 'alleen een echt ja telt');
  for (const v of [a, b]) assert.equal((await kantoor('vrijwilliger/zet', { id: v.id, status: 'actief', gedragscode: true, vogGeldigTot: '2030-01-01' })).status, 200);
  const koppel = v => kantoor('vrijwilliger/koppel', { id: v.id, projectId: p.id }), plan = ids => kantoor('activiteit/begeleiders', { id: act.id, ids });
  const nee = await koppel(a);
  assert.equal(nee.status, 403); assert.match(nee.body.error, /18 of ouder/);
  assert.equal((await plan([id, a.id])).status, 403);
  assert.equal((await koppel(b)).status, 200);
  assert.equal((await f.post('/api/rtfos/vrijwilliger/zet', { id: a.id, volwassen: true }, noor.token)).status, 401, 'een lid bevestigt niets');
  const lijst = async () => f.o('vrijwilligers', { stad: f.stad }, f.coord.kantoor);
  assert.equal((await lijst()).teBevestigen, 1);
  assert.equal((await kantoor('vrijwilliger/zet', { id, volwassen: true })).status, 403, 'nooit tegen het account in');
  for (let i = 0; i < 2; i++) assert.equal((await kantoor('vrijwilliger/zet', { id: a.id, volwassen: true })).body.vrijwilliger.leeftijdOnbevestigd, false);
  assert.equal((await lijst()).teBevestigen, 0);
  assert.equal((await plan([id, a.id])).status, 200);
  // vervalt de bevestiging (zo staan de rijen van vroeger erbij), dan blijft wat liep en kan er niets bij
  await kantoor('vrijwilliger/zet', { id: a.id, volwassen: false });
  assert.equal((await plan([id, a.id])).status, 200, 'hij stond er al'); assert.equal((await koppel(a)).status, 403);
  await plan([id]);
});

test('4. de ouder trekt in: alles stopt, jongere en coordinator horen het een keer', async () => {
  const [a, b] = await Promise.all([beslis(false), beslis(false)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 404]);
  assert.equal((await f.berichten(noor, 'Uw ouder trok de toestemming in')).length, 1);
  assert.equal((await f.berichten(f.coord, 'Een vrijwilliger stopt')).length, 1);
  const v = (await rijen()).find(x => x.id === id);
  assert.deepEqual([v.status, v.projecten], ['gestopt', []]);
  assert.equal((await f.o('activiteiten', { stad: f.stad }, f.coord.kantoor)).activiteiten.find(x => x.id === act.id).begeleiders, 0);
  assert.equal((await kantoor('vrijwilliger/zet', { id, status: 'actief' })).status, 403, 'het kantoor zet hem niet terug');
  assert.equal((await f.o('vrijwilliger-mijn', {}, noor.token)).dossiers[0].besluit.uitslag, 'ouder');
});

test('5. weigeren hoort het kantoor niet; op de 18e verjaardag beslist de jongere zelf', async () => {
  id = (await meld(noor)).body.dossier.id;
  const voor = (await f.berichten(f.coord, '')).length;
  assert.equal((await beslis(false)).status, 200);
  assert.equal((await f.berichten(noor, 'Uw ouder geeft geen toestemming')).length, 1);
  assert.equal((await f.berichten(f.coord, '')).length, voor);
  id = (await meld(noor)).body.dossier.id;
  assert.equal((await beslis(true)).status, 200);
  await f.herstart({ RTG_KLOK: '+21d' });
  assert.equal((await wachtOp(noor, 'U beslist nu zelf over uw vrijwilligerswerk')).length, 1);
  assert.equal((await beslis(false)).status, 404, 'de ouder trekt niets meer in');
  assert.deepEqual((await f.o('vrijwilliger-ouder', {}, ouder.token)).kinderen, []);
  assert.equal((await kantoor('vrijwilliger/besluit', { id, besluit: 'aannemen' })).status, 200);
  assert.equal((await rijen()).find(x => x.id === id).jongere, false);
});

test('6. verdwijnt de ouder, dan vervalt de toestemming; geen antwoord sluit na dertig dagen', async () => {
  await f.herstart({ RTG_KLOK: '+0d' });
  const g2 = await gezinAanAccount(f.srv.base, { kind: { naam: 'Sam', geboortedatum: geboren(16, -10) } });
  const sam = await f.lid('Sam Tiener', { geboren: geboren(16, -10) });
  const een = (await meld(sam, { voornaam: 'Sam', gezin: g2.code })).body.dossier.id;
  assert.equal((await beslis(true, g2.ouder, een)).status, 200);
  assert.equal((await kantoor('vrijwilliger/besluit', { id: een, besluit: 'aannemen' })).status, 200);
  await f.ok('/api/privacy/delete', {}, g2.ouder.token);
  assert.equal((await f.berichten(sam, 'Er is geen toestemming meer')).length, 1);
  assert.equal((await rijen()).find(x => x.id === een).status, 'gestopt');

  const g3 = await gezinAanAccount(f.srv.base, { kind: { naam: 'Mees', geboortedatum: geboren(16, -10) } });
  // een ouder die vertrekt voordat hij antwoordde: de jongere hoort niets wat een ander niet hoort
  const g4 = await gezinAanAccount(f.srv.base, { kind: { naam: 'Lot', geboortedatum: geboren(16, -10) } });
  const lot = await f.lid('Lot Tiener', { geboren: geboren(16, -10) }), fout = await f.lid('Fout Tiener', { geboren: geboren(16, -10) });
  for (const [wie, gezin] of [[lot, g4.code], [fout, 'ZZZZZZ']]) assert.equal((await meld(wie, { voornaam: 'Lot', gezin })).status, 200);
  await f.ok('/api/privacy/delete', {}, g4.ouder.token);
  assert.equal((await f.berichten(lot, 'Er is geen toestemming meer')).length, 0);
  assert.equal((await f.o('vrijwilliger-mijn', {}, lot.token)).dossiers[0].wachtOpOuder, true);
  const mees = await f.lid('Mees Tiener', { geboren: geboren(16, -10) });
  assert.equal((await meld(mees, { voornaam: 'Mees', gezin: g3.code })).status, 200);
  await f.herstart({ RTG_KLOK: '+31d' });
  for (const wie of [mees, lot, fout]) assert.equal((await wachtOp(wie, 'Uw aanmelding is gesloten')).length, 1);
  assert.equal((await beslis(true, g3.ouder, een)).status, 404);
});
