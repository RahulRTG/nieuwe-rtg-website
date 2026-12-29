/* RTG School: de praktijkcasus in een les. De leraar schrijft wat er gebeurt, de
   leerling kiest, en alleen dat hij hem uitspeelde wordt bewaard.
   Draai los: node --test test/schoolcasus.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop } = require('./helper');
const { leesCasus, speel, voorLeerling } = require('../server/kern/lescasus');

const schoon = (x, n) => String(x == null ? '' : x).trim().slice(0, n);
const CASUS = { begin: 'Je staat achter de balie. Een gast komt boos binnen.', stappen: [
  { vraag: 'Wat doe je eerst?', keuzes: [{ tekst: 'Ik luister.', gevolg: 'De gast vertelt wat er mis is.', goed: true }, { tekst: 'Ik loop weg.', gevolg: 'De gast wordt nog bozer.' }] },
  { vraag: 'De kamer is niet klaar. Wat zeg je?', keuzes: [{ tekst: 'Dat is niet mijn schuld.', gevolg: 'De gast vraagt naar je baas.' }, { tekst: 'Ik zoek het uit en kom bij u terug.', gevolg: 'De gast gaat rustig zitten.', goed: true }] }
] };

test('een casus zegt bij elke keuze wat er gebeurt, en er valt echt iets te kiezen', () => {
  const met = (doe) => { const c = JSON.parse(JSON.stringify(CASUS)); doe(c); return leesCasus(c, schoon).error; };
  assert.equal(met(() => {}), undefined);
  assert.match(met(c => { c.begin = ' '; }), /situatie/);
  assert.match(met(c => { c.stappen = []; }), /1 tot 8/);
  assert.match(met(c => { c.stappen = Array(9).fill(c.stappen[0]); }), /1 tot 8/);
  assert.match(met(c => { c.stappen[1].vraag = ''; }), /^Stap 2: .*beslissen/);
  assert.match(met(c => { c.stappen[0].keuzes.pop(); }), /2 tot 4/);
  assert.match(met(c => { c.stappen[0].keuzes[1].gevolg = ''; }), /wat er dan gebeurt/);
  assert.match(met(c => { c.stappen[0].keuzes[0].goed = false; }), /verder mag/);
  assert.match(met(c => { c.stappen[0].keuzes[1].goed = true; }), /niets te beslissen/);
  assert.match(leesCasus(null, schoon).error, /situatie/);
});

test('de regels bepalen de uitslag, en het scherm krijgt nooit vooraf de goede keuze', () => {
  const { casus } = leesCasus(CASUS, schoon);
  assert.equal(JSON.stringify(voorLeerling(casus)).includes('goed'), false);
  assert.equal(JSON.stringify(voorLeerling(casus)).includes('kamer is niet klaar'), false, 'de volgende stap staat er nog niet');
  assert.deepEqual(speel(casus, [1]), { goed: false, gevolg: 'De gast wordt nog bozer.', klaar: false, volgende: null });
  const een = speel(casus, [0]);
  assert.deepEqual([een.goed, een.klaar, een.volgende.nr, een.volgende.keuzes.length], [true, false, 2, 2]);
  assert.deepEqual(speel(casus, [0, 1]), { goed: true, gevolg: 'De gast gaat rustig zitten.', klaar: true, volgende: null });
  assert.match(speel(casus, [1, 1]).error, /veranderd/, 'een foute stap overslaan kan niet');
  for (const fout of [[], null, [0, 1, 0]]) assert.match(speel(casus, fout).error, /Kies wat je doet/);
  for (const fout of [[7], ['0'], [-1], [0.5]]) assert.match(speel(casus, fout).error, /staat er niet bij/);
});

let srv, base;
const post = (pad, body, tok) => fetch(base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
test.before(async () => { srv = await startServer({ env: { SMTP_URL: '' } }); base = srv.base; });
test.after(() => stop(srv && srv.child));

test('van schrijven tot uitspelen: een foute keuze laat niets achter, en een ouder speelt niet', async () => {
  const sch = (await post('/api/foundation/school/school/maak', { naam: 'De Linde', plaats: 'Zwolle' })).body;
  await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token);
  const juf = (await post('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Noor', rol: 'leraar' })).body;
  await post('/api/foundation/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: juf.personeelId, akkoord: true });
  const klas = (await post('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' })).body;
  const g = (await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' })).body;
  const p = (await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind' })).body.profiel;
  const token = (await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id })).body.token;
  const aya = { code: g.code, token, klasCode: klas.code }, leraar = { klasCode: klas.code, personeelToken: juf.personeelToken };
  await post('/api/foundation/school/koppel', aya);

  const maak = (casus, zichtbaar) => post('/api/foundation/school/module/maak', { ...leraar, titel: 'Omgaan met een klacht', zichtbaar, stukken: [{ soort: 'casus', titel: 'Aan de balie', casus }] });
  assert.equal((await maak({ begin: '' }, true)).status, 400);
  const m = (await maak(CASUS, true)).body.module, stukId = m.stukken[0].id;
  const speelt = (keuzes, wie) => post('/api/foundation/school/module/casus', Object.assign({ moduleId: m.id, stukId, keuzes }, wie || aya));
  const mijn = async () => (await post('/api/foundation/school/module/mijn', aya)).body.modules[0].stukken[0];
  const lijst = async () => (await post('/api/foundation/school/module/lijst', leraar)).body;

  const s = await mijn();
  assert.deepEqual([s.af, s.zelfAf, s.casus.stap.vraag], [false, false, 'Wat doe je eerst?']);
  assert.equal(JSON.stringify(s).includes('bozer'), false, 'een gevolg staat er pas na de keuze');
  assert.equal((await post('/api/foundation/school/module/stuk-af', { ...aya, moduleId: m.id, stukId, af: true })).status, 400, 'afvinken zonder spelen kan niet');
  const voor = JSON.stringify(await lijst());
  assert.equal((await speelt([1])).body.gevolg, 'De gast wordt nog bozer.');
  assert.equal((await speelt([0])).body.volgende.nr, 2);
  assert.equal(JSON.stringify(await lijst()), voor, 'onderweg wordt niets bewaard');
  assert.equal((await mijn()).af, false);
  assert.notEqual((await speelt([0, 1], { code: g.code, token: g.token, klasCode: klas.code, profielId: p.id })).status, 200, 'het werk is van het kind');
  for (let i = 0; i < 2; i++) assert.equal((await speelt([0, 1])).body.klaar, true);
  assert.equal((await mijn()).af, true);
  assert.equal((await lijst()).modules[0].af, 1);

  // een concept bestaat voor de leerling niet
  await post('/api/foundation/school/module/zet', { ...leraar, moduleId: m.id, titel: m.titel, zichtbaar: false, stukken: m.stukken });
  assert.equal((await speelt([0])).status, 404);
  // en een andere klas neemt de hele casus over
  const k2 = (await post('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam: '3B', trap: 'po', fase: 'po-g3' })).body;
  const kopie = (await post('/api/foundation/school/module/kopieer', { klasCode: k2.code, vanKlas: klas.code, personeelToken: juf.personeelToken, moduleId: m.id })).body.module;
  assert.deepEqual(kopie.stukken[0].casus, m.stukken[0].casus);
});
