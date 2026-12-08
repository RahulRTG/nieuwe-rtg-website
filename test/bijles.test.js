/* Rahul Bijles: iedereen een eigen, geduldige bijles-AI die op niveau werkt
   en positief laat leren. Twee werelden, een motor: het RTG-lid (niveau uit
   het leerpaspoort) en het schoolkind (niveau uit de klas, doelen uit het
   open huiswerk). Zonder ANTHROPIC_API_KEY verschijnt een expliciete
   handmatige route; er wordt dan geen nagebootste coachbeurt bewaard.
   Draai los: node --test test/bijles.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('node:http');
const { startServer, stop } = require('./helper');

let srv, base, token, provider, providerTekst = '';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bijles-'));

const post = (pad, body, headers) => fetch(base + pad, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}),
  body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const lid = (pad, body) => post('/api' + pad, body, { Authorization: 'Bearer ' + token });
const rtf = (pad, body) => post((pad.startsWith('/api/') ? pad : '/api/foundation' + pad), body);

test.before(async () => {
  // Een loopback-stub, geen model: zo beproeven we zowel gevulde gesprekken
  // als de uitweg bij een leeg antwoord over dezelfde echte HTTP-routes.
  provider = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: providerTekst }, finish_reason: 'stop' }] }));
    });
  });
  await new Promise(resolve => provider.listen(0, '127.0.0.1', resolve));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP,
    RTG_AI_UIT: '0', RTG_EXTERNE_AI_UIT: '1', ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '',
    GEMINI_API_KEY: '', GOOGLE_API_KEY: '', LOCAL_AI_URL: 'http://127.0.0.1:' + provider.address().port,
    LOCAL_AI_MODEL: 'bijles-teststub', LOCAL_AI_CONTEXT: '32768' } });
  base = srv.base;
  const u = Date.now().toString().slice(-8);
  const r = await fetch(base + '/api/auth/register', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Levenslang Lerende', email: 'bl' + u + '@x.nl', phone: '06' + u,
      password: 'geheim123', geboortedatum: '1990-01-15', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' }) });
  token = (await r.json()).token;
});
test.after(async () => {
  await stop(srv && srv.child);
  if (provider) await new Promise(resolve => provider.close(resolve));
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. het lid krijgt zonder model een handmatige route zonder coachgeheugen', async () => {
  await lid('/onderwijs/inschrijf', { fase: 'po-g3' });
  const r = await lid('/bijles/vraag', { tekst: 'Ik snap optellen over het tiental niet.' });
  assert.equal(r.status, 200);
  assert.equal(r.body.ai, false);
  assert.equal(r.body.modus, 'handmatig');
  assert.equal(r.body.persoonlijkAntwoord, false);
  assert.equal(r.body.bewaarAlsCoachbeurt, false);
  assert.equal(r.body.werkkaart.uitvoering, 'handmatig');
  assert.match(r.body.text, /geen persoonlijke bijlesuitleg/i);
  await lid('/bijles/vraag', { tekst: 'En hoe zit het met 8 + 5?' });
  const g = await lid('/bijles/gesprek');
  assert.equal(g.body.beurten.length, 0, 'een handmatige kaart wordt niet als persoonlijk coachgesprek bewaard');
  // zonder vraag geen beurt, zonder token geen bijles
  assert.equal((await lid('/bijles/vraag', { tekst: '' })).status, 400);
  assert.equal((await post('/api/bijles/vraag', { tekst: 'hoi' })).status, 401);
  providerTekst = 'Gecontroleerd stubantwoord voor het lid.';
  const gevuld = await lid('/bijles/vraag', { tekst: 'Een beantwoordbare testvraag.' });
  assert.equal(gevuld.body.ai, true);
  const voor = await lid('/bijles/gesprek');
  assert.equal(voor.body.beurten.length, 2);
  assert.equal(voor.body.beurten[1].tekst, providerTekst);
  providerTekst = '';
  assert.equal((await lid('/bijles/vraag', { tekst: 'Niet aan het bestaande gesprek toevoegen.' })).body.handmatig, true);
  assert.deepEqual((await lid('/bijles/gesprek')).body, voor.body);
});

test('2. het schoolkind krijgt zonder model dezelfde handmatige route zonder gesprek', async () => {
  // school + klas + kind (zelf aangesloten)
  const sch = await rtf('/api/foundation/school/school/maak', { naam: 'De Bijlesboom', plaats: 'Zwolle' });
  const login = await post('/api/office/login', { code: 'RTG-OFFICE' });
  await post('/api/office/school/decide', { code: sch.body.schoolCode, action: 'goedkeuren' }, { Authorization: 'Bearer ' + login.body.token });
  const p = await rtf('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.body.schoolCode, naam: 'Juf Bijles', rol: 'leraar' });
  await rtf('/api/foundation/school/personeel/besluit', { schoolCode: sch.body.schoolCode, beheerToken: sch.body.beheerToken, personeelId: p.body.personeelId, akkoord: true });
  const kl = await rtf('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.body.schoolCode, personeelToken: p.body.personeelToken, naam: 'Groep 6' });
  const g = await rtf('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Bijles', naam: 'Ouder Bijles', pin: '1234' });
  const kind = await rtf('/api/foundation/gezin/profiel/maak', { code: g.body.code, token: g.body.token, naam: 'Kind Bijles', rol: 'kind', groep: 'kind' });
  const kindToken = (await rtf('/api/foundation/gezin/profiel/kies', { gezinscode: g.body.gezinscode, profielId: kind.body.profiel.id })).body.token;
  await rtf('/api/foundation/school/koppel', { code: g.body.code, token: kindToken, klasCode: kl.body.code });
  await rtf('/api/foundation/school/huiswerk/maak', { klasCode: kl.body.code, leraarToken: p.body.personeelToken,
    titel: 'Oefen optellen', vak: 'rekenen', doel: 'rekenen.g3.optellen-tot-20' });
  // de eigen Rahul: niveau = de klas, en het gesprek hoort bij dit kind
  const r = await rtf('/api/foundation/school/bijles/vraag', { code: g.body.code, token: kindToken, klasCode: kl.body.code, tekst: 'Ik vind keersommen moeilijk.' });
  assert.equal(r.status, 200);
  assert.equal(r.body.ai, false);
  assert.equal(r.body.modus, 'handmatig');
  assert.equal(r.body.werkkaart.uitvoering, 'handmatig');
  const gesprek = await rtf('/api/foundation/school/bijles/gesprek', { code: g.body.code, token: kindToken });
  assert.equal(gesprek.body.beurten.length, 0);
  // de ouder heeft een EIGEN gesprek (zelfde gezin, ander profiel)
  const ouderGesprek = await rtf('/api/foundation/school/bijles/gesprek', { code: g.body.code, token: g.body.token });
  assert.equal(ouderGesprek.body.beurten.length, 0, 'ook de ouder heeft nog geen coachgesprek; dit bewijst op zichzelf geen privacyscheiding');
  // en zonder klas werkt de bijles ook, alleen zonder niveau-vermelding
  const los = await rtf('/api/foundation/school/bijles/vraag', { code: g.body.code, token: g.body.token, tekst: 'Mag ik ook meedoen als ouder?' });
  assert.equal(los.status, 200);
  assert.equal(los.body.handmatig, true);
  providerTekst = 'Gecontroleerd stubantwoord voor het kind.';
  const gevuld = await rtf('/api/foundation/school/bijles/vraag', {
    code: g.body.code, token: kindToken, klasCode: kl.body.code, tekst: 'Een eigen testvraag.'
  });
  assert.equal(gevuld.body.ai, true);
  const voor = await rtf('/api/foundation/school/bijles/gesprek', { code: g.body.code, token: kindToken });
  assert.equal(voor.body.beurten.length, 2);
  assert.equal(voor.body.beurten[1].tekst, providerTekst);
  const ouderNa = await rtf('/api/foundation/school/bijles/gesprek', { code: g.body.code, token: g.body.token });
  assert.deepEqual(ouderNa.body.beurten, [], 'de ouder leest niet de daadwerkelijk gevulde kindgeschiedenis');
  providerTekst = '';
  assert.equal((await rtf('/api/foundation/school/bijles/vraag', {
    code: g.body.code, token: kindToken, tekst: 'Niet aan het bestaande gesprek toevoegen.'
  })).body.handmatig, true);
  assert.deepEqual((await rtf('/api/foundation/school/bijles/gesprek', { code: g.body.code, token: kindToken })).body, voor.body);
});

test('3. een bestaande coachgeschiedenis blijft intact bij modeluitval en de harde AI-vrije stand', async () => {
  const { maakBijles } = require('../server/kern/bijles');
  const oudeStand = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = '0';
  const opslag = {};
  let bewaard = 0, aangeroepen = 0, antwoord = 'Probeer eerst 8 + 2.';
  const motor = maakBijles({ winkel: () => opslag, save: () => { bewaard++; },
    schoon: tekst => String(tekst || '').trim(),
    anthropic: { messages: { create: async () => {
      aangeroepen++;
      if (antwoord instanceof Error) throw antwoord;
      return { content: [{ text: antwoord }] };
    } } }
  });
  try {
    assert.equal((await motor.vraag({ sleutel: 'kind', tekst: 'Hoe reken ik 8 + 5?' })).ai, true);
    const gevuld = motor.gesprek('kind');
    assert.equal(gevuld.beurten.length, 2);
    assert.deepEqual(gevuld.beurten.map(b => [b.rol, b.tekst]), [
      ['user', 'Hoe reken ik 8 + 5?'], ['rahul', 'Probeer eerst 8 + 2.']
    ]);
    assert.equal(bewaard, 1);
    const voor = structuredClone(opslag);
    for (antwoord of [new Error('provider niet bereikbaar'), '']) {
      for (const sleutel of ['kind', 'ouder']) {
        const uit = await motor.vraag({ sleutel, tekst: 'Deze onbeantwoorde vraag niet bewaren.' });
        assert.equal(uit.bewaarAlsCoachbeurt, false);
        assert.deepEqual(opslag, voor, 'ook in het geheugen mag een mislukte modelbeurt niets achterlaten');
        assert.equal(bewaard, 1);
      }
    }
    process.env.RTG_AI_UIT = '1';
    const aanroepenVoor = aangeroepen;
    antwoord = 'Mag niet worden gebruikt.';
    assert.equal((await motor.vraag({ sleutel: 'kind', tekst: 'Een vrije vraag zonder AI.' })).handmatig, true);
    assert.equal(aangeroepen, aanroepenVoor);
    assert.deepEqual(motor.gesprek('kind'), gevuld);
    assert.deepEqual(motor.gesprek('ouder').beurten, [], 'de ouder leest niet de daadwerkelijk gevulde kindgeschiedenis');
    assert.deepEqual(opslag, voor, 'alleen lezen maakt ook geen leeg dossier');
    assert.equal(bewaard, 1);
  } finally {
    if (oudeStand === undefined) delete process.env.RTG_AI_UIT;
    else process.env.RTG_AI_UIT = oudeStand;
  }
});
