/* Bijles over echte leden- en gezinsroutes, met een gecontroleerde provider. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('node:http');
const { startServer, stop } = require('./helper');

let srv, base, token, provider, providerTekst = '', pauze, schoolContext, schoolHeropen;
const gezien = [];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bijles-'));

const post = (pad, body, headers) => fetch(base + pad, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}),
  body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const lid = (pad, body) => post('/api' + pad, body, { Authorization: 'Bearer ' + token });
const rtf = (pad, body) => post((pad.startsWith('/api/') ? pad : '/api/foundation' + pad), body);

const herhalingen = (pad, body, headers = {}) =>
  ['idem', 'idempotentieSleutel', 'idempotencyKey', 'header'].map(v => () => post(pad,
    { ...body, ...(v === 'header' ? {} : { [v]: 'bijles-herhaal-' + v }) },
    { ...headers, ...(v === 'header' ? { 'Idempotency-Key': 'bijles-herhaal-' + v } : {}) }));

test.before(async () => {
  provider = http.createServer((req, res) => {
    let body = ''; req.on('data', d => { body += d; });
    req.on('end', async () => {
      gezien.push(JSON.parse(body));
      if (pauze) { const p = pauze; p.binnen(); await p.wacht; }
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
  const herlees = herhalingen('/api/bijles/gesprek', {}, { Authorization: 'Bearer ' + token });
  for (const lees of herlees) assert.equal((await lees()).status, 200);
  assert.equal((await lid('/logout', {})).status, 200);
  for (const lees of herlees) assert.equal((await lees()).status, 401);

});

test('2. het schoolkind krijgt zonder model dezelfde handmatige route zonder gesprek', async () => {
  const sch = await rtf('/api/foundation/school/school/maak', { naam: 'De Bijlesboom', plaats: 'Zwolle' });
  const login = await post('/api/office/login', { code: 'RTG-OFFICE' });
  await post('/api/office/school/decide', { code: sch.body.schoolCode, action: 'goedkeuren' }, { Authorization: 'Bearer ' + login.body.token });
  const p = await rtf('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.body.schoolCode, naam: 'Juf Bijles', rol: 'leraar' });
  await rtf('/api/foundation/school/personeel/besluit', { schoolCode: sch.body.schoolCode, beheerToken: sch.body.beheerToken, personeelId: p.body.personeelId, akkoord: true });
  const kl = await rtf('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.body.schoolCode, personeelToken: p.body.personeelToken, naam: 'PRIVE-KLAS' });
  const g = await rtf('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Bijles', naam: 'Ouder Bijles', pin: '1234' });
  const kind = await rtf('/api/foundation/gezin/profiel/maak', { code: g.body.code, token: g.body.token, naam: 'PRIVE-LEERLING', rol: 'kind', groep: 'kind' });
  const kindToken = (await rtf('/api/foundation/gezin/profiel/kies', { gezinscode: g.body.gezinscode, profielId: kind.body.profiel.id })).body.token;
  await rtf('/api/foundation/school/koppel', { code: g.body.code, token: kindToken, klasCode: kl.body.code });
  schoolContext = { code: g.body.code, token: kindToken, klasCode: kl.body.code };
  schoolHeropen = { gezinscode: g.body.gezinscode, profielId: kind.body.profiel.id };
  await rtf('/api/foundation/school/huiswerk/maak', { klasCode: kl.body.code, leraarToken: p.body.personeelToken,
    titel: 'PRIVE-HUISWERK', vak: 'rekenen', doel: 'rekenen.g3.optellen-tot-20' });
  const r = await rtf('/api/foundation/school/bijles/vraag', { code: g.body.code, token: kindToken, klasCode: kl.body.code, tekst: 'Ik vind keersommen moeilijk.' });
  assert.equal(r.status, 200);
  assert.equal(r.body.ai, false);
  assert.equal(r.body.modus, 'handmatig');
  assert.equal(r.body.werkkaart.uitvoering, 'handmatig');
  const gesprek = await rtf('/api/foundation/school/bijles/gesprek', { code: g.body.code, token: kindToken });
  assert.equal(gesprek.body.beurten.length, 0);
  const ouderGesprek = await rtf('/api/foundation/school/bijles/gesprek', { code: g.body.code, token: g.body.token });
  assert.equal(ouderGesprek.body.beurten.length, 0, 'ook de ouder heeft nog geen coachgesprek; dit bewijst op zichzelf geen privacyscheiding');
  const los = await rtf('/api/foundation/school/bijles/vraag', { code: g.body.code, token: g.body.token, tekst: 'Mag ik ook meedoen als ouder?' });
  assert.equal(los.status, 200);
  assert.equal(los.body.handmatig, true);
  providerTekst = 'Gecontroleerd stubantwoord voor het kind.';
  const gevuld = await rtf('/api/foundation/school/bijles/vraag', {
    code: g.body.code, token: kindToken, klasCode: kl.body.code, tekst: 'Een eigen testvraag.'
  });
  assert.equal(gevuld.body.ai, true);
  assert.doesNotMatch(JSON.stringify(gezien.at(-1)), /PRIVE-/);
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

test('intrekking van het gezinstoken stopt een lopende bijlesbeurt', { timeout: 20000 }, async () => {
  let vrij, binnen;
  const gestart = new Promise(r => { binnen = r; });
  const voor = await rtf('/school/bijles/gesprek', schoolContext);
  const herlees = herhalingen('/api/foundation/school/bijles/gesprek', schoolContext);
  for (const lees of herlees) assert.equal((await lees()).status, 200);
  pauze = { binnen, wacht: new Promise(r => { vrij = r; }) };
  providerTekst = 'Dit late antwoord mag niet worden bewaard.';
  const bezig = rtf('/school/bijles/vraag', { ...schoolContext, tekst: 'Een laatste vraag' });
  try {
    assert.equal(await Promise.race([gestart.then(() => 'model'), bezig.then(() => 'te vroeg')]), 'model');
    const weg = await rtf('/gezin/sessie/intrek', schoolContext);
    assert.equal(weg.status, 200); assert.equal(weg.body.gesloten, 1);
  } finally { pauze = null; vrij(); }
  const r = await bezig;
  assert.equal(r.status, 403);
  assert.equal(r.body.text, undefined);
  for (const lees of herlees) assert.equal((await lees()).status, 403);
  assert.equal((await rtf('/school/bijles/gesprek', schoolContext)).status, 403);
  const opnieuw = await rtf('/gezin/profiel/kies', schoolHeropen);
  assert.equal(opnieuw.status, 200);
  const na = await rtf('/school/bijles/gesprek', { ...schoolContext, token: opnieuw.body.token });
  assert.deepEqual(na.body, voor.body, 'geen late coachbeurt bewaard');
});
