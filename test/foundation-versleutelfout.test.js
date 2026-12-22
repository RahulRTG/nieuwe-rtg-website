/* ============================================================================
   VALT DE VERSLEUTELING UIT, DAN GAAT DE SCHRIJFACTIE NIET DOOR
   (server/foundation/basis.js, encS en decS; 22 december 2026)

   De plek van een kind, een medicijn, een allergie en de gezinsberichten staan
   per veld versleuteld in de opslag. encS gaf bij elke fout de KLARE TEKST terug
   en de route zei "ok": bij een storing in de cipher of de willekeur stond dan
   alles leesbaar op schijf, zonder dat iemand het zag. decS deed het spiegelbeeld:
   met een verkeerde foundation.key las elk veld als leeg, zonder een woord.

   Op een ECHTE server, langs elke route die versleutelt:
   1. tijdens de storing weigert de route (500) en staat er niets nieuws, niet
      in het antwoord en niet op schijf; wat er stond blijft staan;
   2. na de storing werkt alles weer;
   3. met een andere foundation.key blijft de pagina werken en staat er precies
      een melding in het log, zonder inhoud; met de oude sleutel terug is de
      tekst er weer.

   De storing is echt voor de server: een voorgeladen bestand laat createCipheriv
   gooien, en alleen als foundation/basis.js hem aanroept, zodat de rest van de
   server (die ook versleutelt) gewoon doorloopt.

   Draai los: node --test test/foundation-versleutelfout.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, stopNet, verwachtServerfout } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-versleutelfout-'));
const DATA = path.join(TMP, 'data'), VLAG = path.join(TMP, 'cipher-is-stuk'), STORING = path.join(TMP, 'storing.js');
fs.mkdirSync(DATA);
fs.writeFileSync(STORING, `
  const crypto = require('crypto'), fs = require('fs');
  const echt = crypto.createCipheriv;
  crypto.createCipheriv = function (...a) {
    if (fs.existsSync(${JSON.stringify(VLAG)}) && /foundation[\\\\/]basis\\.js/.test(new Error().stack)) throw new Error('uitgelokt');
    return echt.apply(crypto, a);
  };
`);

let srv, uitvoer = '';
const start = async () => {
  uitvoer = '';
  srv = await startServer({ env: { RTG_DATA_DIR: DATA, SMTP_URL: '', RTG_ENC_KEY: '', NODE_OPTIONS: '-r ' + STORING } });
  srv.child.stderr.on('data', b => { uitvoer += b; });
};
const api = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const fn = (pad, body) => api('/api/foundation' + pad, Object.assign({}, G, body));
const haal = pad => fetch(srv.base + '/api/foundation/gezin/' + G.code + pad, { headers: { Authorization: 'Bearer ' + G.token } }).then(r => r.json());

/* Alles wat de server op schijf heeft gezet, als tekst. */
function opSchijf(map = DATA) {
  return fs.readdirSync(map, { withFileTypes: true }).map(e => {
    const p = path.join(map, e.name);
    return e.isDirectory() ? opSchijf(p) : fs.readFileSync(p, 'latin1');
  }).join('\n');
}
async function totOpSchijf(tekst) {
  for (let i = 0; i < 200 && !opSchijf().includes(tekst); i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(opSchijf().includes(tekst), 'de server heeft na de storing weer weggeschreven');
}

let G = {}, SCHOOL, OPPAS, kind;
/* Elke route die encS gebruikt, met een eigen woord erin dat nergens anders staat. */
const schrijf = w => [
  ['bericht', () => fn('/gezin/bericht', { tekst: w + '-bericht' })],
  ['chat', () => fn('/gezin/chat', { naar: kind, tekst: w + '-chat' })],
  ['locatie', () => fn('/gezin/locatie', { status: 'onderweg', lat: w === 'voor' ? 52.09123 : 51.44321, lon: 5.12345 })],
  ['oppasinfo', () => fn('/gezin/oppasinfo', { allergie: w + '-allergie', eten: w + '-eten', huisregels: w + '-regel',
    noodcontacten: [{ naam: w + '-oma', telefoon: '0612345678', wie: 'oma' }] })],
  ['medicijn', () => fn('/gezin/gezondheid/medicijn', { voor: kind, naam: w + '-medicijn', dosis: w + '-dosis' })],
  ['afspraak', () => fn('/gezin/gezondheid/afspraak', { voor: kind, wat: w + '-afspraak', datum: '2030-01-01', waar: w + '-waar' })],
  ['personeel', () => api('/api/foundation/school/personeel/uitnodig',
    Object.assign({}, SCHOOL, { naam: 'Leraar', email: w + '-leraar@school.test', rollen: ['leraar'] }))],
  ['gast', () => api('/api/rtf/bericht', { code: G.code, tekst: w + '-gast', idem: 'versleutelfout-' + w }, OPPAS)]
];
async function stand() {
  const [berichten, chat, locaties, oppas, zorg] = await Promise.all(
    ['/berichten', '/chat/' + kind, '/locaties', '/oppasinfo', '/gezondheid'].map(haal));
  const school = await api('/api/foundation/school/personeel/uitnodigingen', SCHOOL);
  return JSON.stringify({ berichten, chat, locaties, oppas, zorg, school: school.body });
}

test.before(async () => {
  await start();
  const lid = async n => (await api('/api/auth/register', { name: 'Lid ' + n, email: 'vf' + n + '@x.nl', phone: '061234567' + n,
    password: 'geheim12345', geboortedatum: '1985-05-05', tier: 'rtg' })).body.token;
  const ouder = await lid(1); OPPAS = await lid(2);
  const g = await api('/api/rtf/eigen-gezin/maak', { gezinsnaam: 'Gezin Slot', naam: 'Ouder', bevoegdGezin: true, privacyAkkoord: true }, ouder);
  const s = (await api('/api/rtf/eigen-gezin/sessie', { profielId: g.body.profielen[0].id }, ouder)).body;
  G = { code: s.code, token: s.token };
  kind = (await fn('/gezin/profiel/maak', { naam: 'Noor', rol: 'kind', geboortedatum: '2017-03-01' })).body.profiel.id;
  assert.equal((await fn('/gezin/toestemming/gezondheid', { aan: true })).status, 200);
  const u = (await fn('/gezin/uitnodiging/maak', { naam: 'Oppas', rol: 'gast', relatie: 'oppas' })).body;
  assert.equal((await api('/api/rtf/uitnodiging/accepteer', { uitnodiging: u.uitnodiging }, OPPAS)).status, 200);
  const sch = (await api('/api/foundation/school/school/maak', { naam: 'De Proefschool', plaats: 'Utrecht' })).body;
  const kantoor = (await api('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  await api('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
  SCHOOL = { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken };
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('tijdens een storing weigert elke route, en komt er niets leesbaars op schijf', async () => {
  for (const [wat, doe] of schrijf('voor')) assert.equal((await doe()).status, 200, wat + ' werkt zonder storing');
  const ervoor = await stand();
  for (const w of ['bericht', 'chat', 'allergie', 'medicijn', 'afspraak', 'leraar', 'gast'])
    assert.ok(ervoor.includes('voor-' + w), 'controle: ' + w + ' staat er en is te lezen');

  verwachtServerfout(/kon niet worden versleuteld/, 'de uitgelokte storing in de cipher');
  fs.writeFileSync(VLAG, '');
  for (const [wat, doe] of schrijf('tijdens')) {
    const r = await doe();
    assert.equal(r.status, 500, wat + ' hoort te weigeren: ' + JSON.stringify(r.body).slice(0, 160));
    assert.ok(!JSON.stringify(r.body).includes('tijdens-'), wat + ': de tekst komt niet terug in de fout');
  }
  fs.unlinkSync(VLAG);

  assert.equal(await stand(), ervoor, 'wat er stond staat er nog precies zo, en er is niets bij');
  // een open veld NA de storing: staat dat op schijf, dan is alles ervoor ook geschreven
  assert.equal((await fn('/gezin/profiel/maak', { naam: 'Openbaremarkering', rol: 'gezinslid', geboortedatum: '1990-01-01' })).status, 200);
  await totOpSchijf('Openbaremarkering');
  const schijf = opSchijf();
  assert.ok(!schijf.includes('tijdens-'), 'geen enkel woord van tijdens de storing staat op schijf, ook niet in een uitgaande mail');
  assert.ok(!schijf.includes('51.44321'), 'en de plek ook niet');
  for (const [wat, doe] of schrijf('erna')) assert.notEqual((await doe()).status, 500, wat + ' werkt weer');
});

test('met een andere foundation.key: een melding, geen inhoud, en niets kapot', async () => {
  const LEESFOUT = /een versleuteld gezinsgegeven is niet te lezen/g;
  assert.equal((uitvoer.match(LEESFOUT) || []).length, 0, 'controle: met de goede sleutel wordt er niets gemeld');
  const sleutel = path.join(DATA, 'foundation.key'), echt = fs.readFileSync(sleutel);
  await stopNet(srv.child, 15000);
  fs.writeFileSync(sleutel, crypto.randomBytes(32));
  await start();
  for (let i = 0; i < 2; i++) {
    const b = (await haal('/berichten')).berichten;
    assert.ok(b.length >= 2 && b.every(x => x.tekst === ''), 'de berichten staan er, maar leeg');
    assert.equal((await haal('/oppasinfo')).oppasinfo.allergie, '');
  }
  const gemeld = uitvoer.split('\n').filter(r => r.match(LEESFOUT));
  assert.equal(gemeld.length, 1, 'een keer gemeld, niet per veld');
  assert.match(gemeld[0], /foundation\.key/, 'de beheerder leest waar hij moet kijken');
  assert.ok(!/enc:|voor-|erna-/.test(uitvoer), 'geen klare tekst en geen cijfertekst in het log');
  await stopNet(srv.child, 15000);
  fs.writeFileSync(sleutel, echt);
  await start();
  assert.ok((await haal('/berichten')).berichten.some(x => x.tekst === 'voor-bericht'), 'met de oude sleutel is de tekst er weer');
});
