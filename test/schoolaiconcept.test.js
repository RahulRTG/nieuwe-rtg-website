/* RTG School: AI bereidt een les of toetsvragen voor, de leraar kijkt na.

   Wat hier hard wordt gemaakt:
   - het voorstel bewaart niets;
   - een les met een stuk dat niemand nakeek, gaat niet open voor de klas, ook
     niet als de oproep het merk weglaat;
   - een naam uit de klas komt niet bij het model;
   - zonder bruikbaar antwoord komt er geen verzonnen les;
   - alleen de docent van de klas mag het vragen.
   De modelserver is een stub op dit apparaat, geen model.
   Draai los: node --test test/schoolaiconcept.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const http = require('node:http');
const { startServer, stop } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-aiconcept-'));
const DOEL = 'rekenen.g3.optellen-tot-20';
const LANG = 'Neem eerst het getal dat je kent en tel van daaruit verder tot je er bent.';
let srv, base, model, klas, juf, kind, school, pauze, antwoord = '', gezien = [];
const post = (pad, body) => fetch(base + (pad.startsWith('/api/') ? pad : '/api/foundation' + pad), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const kl = (pad, body) => post('/school' + pad, Object.assign({ klasCode: klas.code, personeelToken: juf.personeelToken }, body));
const vraag = (body) => post('/api/foundation/school/ai-concept', Object.assign({ klasCode: klas.code, personeelToken: juf.personeelToken, wat: 'les', doel: DOEL }, body));

test.before(async () => {
  model = http.createServer((req, res) => {
    let lijf = ''; req.on('data', d => { lijf += d; });
    req.on('end', async () => { gezien.push(lijf);
      if (pauze) { const p = pauze; p.binnen(); await p.wacht; }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: antwoord }, finish_reason: 'stop' }] })); });
  });
  await new Promise(r => model.listen(0, '127.0.0.1', r));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_AI_UIT: '0', RTG_EXTERNE_AI_UIT: '1', ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '',
    GEMINI_API_KEY: '', GOOGLE_API_KEY: '', LOCAL_AI_URL: 'http://127.0.0.1:' + model.address().port, LOCAL_AI_MODEL: 'les-teststub', LOCAL_AI_CONTEXT: '32768' } });
  base = srv.base;
  const sch = school = (await post('/school/school/maak', { naam: 'De Linde', plaats: 'Zwolle' })).body;
  const kantoor = await fetch(base + '/api/office/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"code":"RTG-OFFICE"}' }).then(r => r.json());
  await fetch(base + '/api/office/school/decide', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + kantoor.token }, body: JSON.stringify({ code: sch.schoolCode, action: 'goedkeuren' }) });
  juf = (await post('/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Noor', rol: 'leraar' })).body;
  await post('/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: juf.personeelId, akkoord: true });
  klas = (await post('/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' })).body;
  const g = (await post('/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' })).body;
  const p = (await post('/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind' })).body.profiel;
  const token = (await post('/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id })).body.token;
  assert.equal((await post('/school/koppel', { code: g.code, token, klasCode: klas.code })).status, 200);
  kind = { code: g.code, token, klasCode: klas.code };
});
test.after(async () => { await stop(srv && srv.child); await new Promise(r => model.close(r)); fs.rmSync(TMP, { recursive: true, force: true }); });

test('een voorbereide les bewaart niets en gaat pas open als de docent elk stuk nakeek', async () => {
  gezien = [];
  antwoord = 'Hier is hij:\n' + JSON.stringify({ titel: 'Optellen tot 20', intro: 'Samen naar de twintig.', stukken: [
    { titel: 'De uitleg', tekst: LANG }, { titel: 'Probeer <b>zelf</b>', tekst: LANG + ' Doe het nu zelf met zeven en acht.' }, { titel: 'Te kort', tekst: 'Klaar.' }] });
  const r = await vraag({ wens: 'gebruik appels' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.ai, true);
  assert.equal(r.body.stukken.length, 2, 'een stuk zonder inhoud valt af');
  assert.ok(r.body.stukken.every(s => s.ai.nagekeken === false && s.doel === DOEL));
  assert.ok(!r.body.stukken[1].titel.includes('<'));
  assert.ok(gezien[0].includes('gebruik appels') && gezien[0].includes('groep 3'), 'het niveau en de wens gaan mee');
  assert.deepEqual((await kl('/module/lijst')).body.modules, [], 'er is niets bewaard');

  const les = { titel: r.body.titel, stukken: r.body.stukken };
  const dicht = await kl('/module/maak', Object.assign({ zichtbaar: true }, les));
  assert.equal(dicht.status, 400);
  assert.match(dicht.body.error, /Lees eerst na.*De uitleg/);
  const m = (await kl('/module/maak', les)).body.module;
  // het merk weglaten helpt niet: de server houdt het vast
  const zonder = m.stukken.map(s => { const x = Object.assign({}, s); delete x.ai; return x; });
  assert.equal((await kl('/module/zet', { moduleId: m.id, titel: m.titel, zichtbaar: true, stukken: zonder })).status, 400);
  const half = m.stukken.map((s, i) => Object.assign({}, s, { ai: { nagekeken: i === 0 } }));
  assert.match((await kl('/module/zet', { moduleId: m.id, titel: m.titel, zichtbaar: true, stukken: half })).body.error, /zelf/);
  assert.deepEqual((await post('/school/module/mijn', kind)).body.modules, [], 'de klas ziet nog niets');

  const klaar = m.stukken.map(s => Object.assign({}, s, { tekst: s.tekst + ' Verbeterd door de juf.', ai: { nagekeken: true } }));
  assert.equal((await kl('/module/zet', { moduleId: m.id, titel: m.titel, zichtbaar: true, stukken: klaar })).status, 200);
  const ziet = (await post('/school/module/mijn', kind)).body.modules[0];
  assert.match(ziet.stukken[0].tekst, /Verbeterd door de juf/);
  assert.ok(ziet.stukken[0].ai, 'de leerling kan zien dat er AI bij hielp');
});

test('voorbereide vragen: alleen met precies een goed antwoord, en het merk blijft in de vragenbank', async () => {
  antwoord = JSON.stringify({ vragen: [
    { vraag: '7 + 8?', opties: ['14', '15', '16'], antwoord: '15' },
    { vraag: '6 + 6?', opties: ['11', '13'], antwoord: '12' },
    { vraag: '5 + 5?', opties: ['10', '10', '9'], antwoord: '10' }] });
  const r = await vraag({ wat: 'vragen' });
  assert.deepEqual(r.body.vragen.map(v => v.vraag), ['7 + 8?'], 'een vraag zonder goed antwoord of met dubbele keuzes valt af');
  assert.equal((await kl('/vraag/lijst')).body.vragen.length, 0, 'er is niets bewaard');
  assert.equal((await kl('/vraag/bewaar', { vragen: r.body.vragen.map(v => Object.assign({ doel: DOEL }, v)) })).body.bewaard, 1);
  assert.equal((await kl('/vraag/lijst')).body.vragen[0].ai, true);
});

test('een naam uit de klas komt niet bij het model, en een vreemde komt er niet in', async () => {
  gezien = [];
  assert.equal((await vraag({ wens: 'extra uitleg voor AYA graag' })).status, 400);
  assert.equal((await vraag({ personeelToken: 'fout' })).status, 403);
  assert.equal((await vraag({ doel: 'bestaat.niet' })).status, 400);
  assert.equal((await vraag({ wat: 'iets' })).status, 400);
  assert.equal(gezien.length, 0, 'er is niets verstuurd');
});

test('zonder bruikbaar antwoord zegt de route dat, en verzint hij niets', async () => {
  for (const slecht of ['', 'Dat kan ik niet.', '{"stukken":"geen lijst"}', '[]', '{"stukken":[null,3]}']) {
    antwoord = slecht;
    const r = await vraag();
    assert.equal(r.status, 200);
    assert.equal(r.body.ai, false, slecht);
    assert.ok(!('stukken' in r.body) && /zelf/.test(r.body.uitleg));
  }
});

test('intrekking tijdens het modelantwoord levert geen lesvoorstel uit', { timeout: 20000 }, async () => {
  let vrij, binnen;
  const aangekomen = new Promise(r => { binnen = r; });
  pauze = { binnen, wacht: new Promise(r => { vrij = r; }) };
  antwoord = JSON.stringify({ titel: 'Late les', stukken: [{ titel: 'Uitleg', tekst: LANG }] });
  const lopend = vraag({ wens: 'een laatste les' });
  try {
    assert.equal(await Promise.race([aangekomen.then(() => 'model'), lopend.then(() => 'te vroeg')]), 'model');
    const weg = await post('/school/personeel/besluit', { schoolCode: school.schoolCode,
      beheerToken: school.beheerToken, personeelId: juf.personeelId, akkoord: false });
    assert.equal(weg.status, 200);
  } finally { pauze = null; vrij(); }
  const r = await lopend;
  assert.equal(r.status, 403, 'intrekking stopt een reeds begonnen modelantwoord');
  assert.equal(r.body.stukken, undefined);
  assert.equal(r.body.titel, undefined);
  assert.equal((await vraag()).status, 403, 'een nieuwe aanvraag blijft ook gesloten');
});
