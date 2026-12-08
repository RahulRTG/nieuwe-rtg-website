/* RTG Office voor het hele ecosysteem: leden (alle passen), elke
   leverancier en partner (team-drive per zaak), de eigen RTG-kantoren
   (kantoor-drive) en RTF-leden (per gezinsprofiel, met delen binnen het
   gezin). Bewaakt de vier ingangen, de scheiding tussen drives,
   presentaties, meeschrijf-rechten bij delen, de versiegeschiedenis met
   terugzetten, sjablonen en de AI-schrijfhulp met eerlijke lokale uitwijk.
   Draai los: node --test test/kantoorpakket-alle.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let srv, base, lidA, lidB, codeB, zaakChef, zaakBediening, anderTeam, kantoor;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kpa-'));

function api(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}
let seq = 0;
async function lid() {
  const u = (Date.now() + (++seq)).toString().slice(-8);
  const reg = await api('/api/auth/register', { name: 'Lid ' + seq, email: 'kp' + u + '@x.nl', phone: '06' + u,
    password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, 'kp' + u + '@x.nl');
  const st = await api('/api/state', {}, reg.body.token);
  return { token: reg.body.token, codenaam: st.body.state.user.codename };
}
async function zaak(code, wieNaam) {
  const roster = await api('/api/supplier/roster', { code });
  const wie = wieNaam ? roster.body.staff.find(x => x.name === wieNaam) : roster.body.staff.find(x => x.role === 'manager');
  const pin = wie.role === 'manager' ? '1234' : '5678';
  return (await api('/api/supplier/login', { code, staffId: wie.id, pin })).body.token;
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_BIND: '127.0.0.1', STUN_UIT: '1' } });
  base = srv.base;
  const a = await lid(); const b = await lid();
  lidA = a.token; lidB = b.token; codeB = b.codenaam;
  zaakChef = await zaak('KIKUNOI');
  zaakBediening = await zaak('KIKUNOI', 'Nora Prins');
  anderTeam = await zaak('PONTO');
  kantoor = (await api('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  assert.ok(lidA && lidB && zaakChef && zaakBediening && anderTeam && kantoor, 'alle rollen zijn binnen');
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. de team-drive van de zaak: het hele team werkt in dezelfde map', async () => {
  const m = await api('/api/supplier/kantoorpakket/maak', { soort: 'tekst', titel: 'Weekmenu' }, zaakChef);
  assert.equal(m.status, 200);
  const id = m.body.id;
  await api('/api/supplier/kantoorpakket/bewaar', { id, inhoud: { tekst: 'Maandag: paella.' } }, zaakChef);
  // een collega van dezelfde zaak ziet het document en schrijft gewoon mee
  const mijn = await api('/api/supplier/kantoorpakket/mijn', {}, zaakBediening);
  assert.ok(mijn.body.docs.some(d => d.id === id), 'de collega ziet het teamdocument');
  const bw = await api('/api/supplier/kantoorpakket/bewaar', { id, inhoud: { tekst: 'Maandag: paella. Dinsdag: vis.' } }, zaakBediening);
  assert.equal(bw.status, 200, 'het hele team heeft schrijfrechten');
  // een andere zaak ziet er niets van
  const ander = await api('/api/supplier/kantoorpakket/mijn', {}, anderTeam);
  assert.ok(!ander.body.docs.some(d => d.id === id), 'de drive is per zaak gescheiden');
  assert.equal((await api('/api/supplier/kantoorpakket/open', { id }, anderTeam)).status, 403);
});

test('2. de kantoor-drive van de eigen RTG-kantoren', async () => {
  const m = await api('/api/office/kantoorpakket/maak', { soort: 'blad', titel: 'Kwartaal' }, kantoor);
  assert.equal(m.status, 200);
  const bw = await api('/api/office/kantoorpakket/bewaar', { id: m.body.id, inhoud: { cellen: { A1: '10', A2: '=SOM(A1:A1)' } } }, kantoor);
  assert.equal(bw.status, 200);
  const op = await api('/api/office/kantoorpakket/open', { id: m.body.id }, kantoor);
  assert.equal(op.body.door, 'RTG Kantoor', 'de kantoor-drive heeft een eigen naam');
  // de zaak-drive en de kantoor-drive zijn strikt gescheiden
  assert.equal((await api('/api/supplier/kantoorpakket/open', { id: m.body.id }, zaakChef)).status, 403);
});

test('3. presentaties: dia\'s maken, bewaren en netjes begrensd', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'presentatie', titel: 'Pitch juli' }, lidA);
  assert.equal(m.status, 200);
  const id = m.body.id;
  const bw = await api('/api/kantoorpakket/bewaar', { id, inhoud: { dias: [
    { titel: 'Opening', tekst: 'Welkom.' }, { titel: 'De cijfers', tekst: 'Groei per kwartaal.' }, { onzin: 'x' }
  ] } }, lidA);
  assert.equal(bw.status, 200);
  const op = await api('/api/kantoorpakket/open', { id }, lidA);
  assert.equal(op.body.soort, 'presentatie');
  assert.equal(op.body.inhoud.dias.length, 3);
  assert.equal(op.body.inhoud.dias[1].titel, 'De cijfers');
  assert.equal(op.body.inhoud.dias[2].titel, '', 'vreemde velden worden schoongemaakt');
});

test('4. delen met meeschrijf-rechten: B schrijft mee; met leesrechten niet', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Samen stuk' }, lidA);
  const id = m.body.id;
  await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: 'Eerste zin.' } }, lidA);
  await api('/api/kantoorpakket/deel', { id, codenaam: codeB, rechten: 'bewerken' }, lidA);
  const opB = await api('/api/kantoorpakket/open', { id }, lidB);
  assert.equal(opB.body.magBewerken, true, 'B is meeschrijver');
  assert.equal(opB.body.eigenaar, false);
  const bwB = await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: 'Eerste zin. Tweede zin van B.' } }, lidB);
  assert.equal(bwB.status, 200);
  // terugschakelen naar alleen lezen
  await api('/api/kantoorpakket/deel', { id, codenaam: codeB, rechten: 'lezen' }, lidA);
  assert.equal((await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: 'x' } }, lidB)).status, 403, 'als meelezer niet meer');
  assert.equal((await api('/api/kantoorpakket/open', { id }, lidB)).body.magBewerken, false);
});

test('5. de versiegeschiedenis: elke wijziging bewaart de vorige stand, en terugzetten kan', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Concept' }, lidA);
  const id = m.body.id;
  await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: 'Versie een.' } }, lidA);
  await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: 'Versie twee.' } }, lidA);
  const v = await api('/api/kantoorpakket/versies', { id }, lidA);
  assert.equal(v.status, 200);
  assert.ok(v.body.versies.length >= 1, 'er staat geschiedenis');
  // nr 0 is de jongste bewaarde vorige stand; terugzetten haalt die terug
  const t = await api('/api/kantoorpakket/terug', { id, nr: 0, herstelVersie: v.body.herstelVersie }, lidA);
  assert.equal(t.status, 200);
  assert.equal(t.body.inhoud.tekst, 'Versie een.', 'de vorige stand staat terug');
  const vers = await api('/api/kantoorpakket/versies', { id }, lidA);
  assert.equal((await api('/api/kantoorpakket/terug', { id, nr: 99, herstelVersie: vers.body.herstelVersie }, lidA)).status, 404);
});

test('6. sjablonen: een vliegende start met een factuurblad en een pitch', async () => {
  const lijst = await api('/api/kantoorpakket/mijn', {}, lidA);
  assert.ok((lijst.body.sjablonen || []).length >= 5, 'de sjablonen staan in de mappenlijst');
  const f = await api('/api/kantoorpakket/maak', { sjabloon: 'factuurblad' }, lidA);
  const opF = await api('/api/kantoorpakket/open', { id: f.body.id }, lidA);
  assert.equal(opF.body.soort, 'blad');
  assert.equal(opF.body.inhoud.cellen.D6, '=SOM(D2:D4)', 'de totaalformule staat klaar');
  const p = await api('/api/kantoorpakket/maak', { sjabloon: 'pitch' }, lidA);
  const opP = await api('/api/kantoorpakket/open', { id: p.body.id }, lidA);
  assert.equal(opP.body.soort, 'presentatie');
  // een echt deck: meerdere dia's, elk met een titel en een indeling. Het
  // aantal dia's staat hier bewust niet vast; de sjabloonkast mag groeien.
  assert.ok(opP.body.inhoud.dias.length >= 4, 'de pitch is een heel deck');
  assert.ok(opP.body.inhoud.dias.every(d => d.titel && d.indeling),
    'elke dia heeft een titel en een indeling');
});

test('7. de AI-schrijfhulp: lokale hulp blijft werken, en alleen voor wie mag schrijven', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'AI-stuk' }, lidA);
  const id = m.body.id;
  await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: 'Wij plannen de zomercampagne.' } }, lidA);
  const s = await api('/api/kantoorpakket/ai', { id, opdracht: 'samenvatten' }, lidA);
  assert.equal(s.status, 200);
  assert.equal(s.body.stand, 'lokaal');
  assert.ok(s.body.voorstel && s.body.voorstel.length > 10, 'er komt een voorstel');
  const fm = await api('/api/kantoorpakket/ai', { id, opdracht: 'formule', vraag: 'tel kolom A op' }, lidA);
  assert.equal(fm.status, 422, 'geen geraden eindrij bij een hele kolom');
  const exact = await api('/api/kantoorpakket/ai', { id, opdracht: 'formule', vraag: 'som A1:A10' }, lidA);
  assert.equal(exact.body.voorstel, '=SOM(A1:A10)');
  assert.equal((await api('/api/kantoorpakket/ai', { id, opdracht: 'hack' }, lidA)).status, 400);
  assert.equal((await api('/api/kantoorpakket/ai', { id, opdracht: 'samenvatten' }, lidB)).status, 403, 'zonder schrijfrechten geen AI-hulp');
});

test('9. RTF: elk gezinsprofiel een eigen map en delen binnen het gezin', async () => {
  // een gezin met twee profielen
  const t = Date.now().toString().slice(-8);
  const g = await api('/api/foundation/gezin/maak', { gezinsnaam: 'Office ' + t, naam: 'Mama ' + t, pin: '1234' });
  const code = g.body.code;
  async function profiel(naam, groep) {
    const p = await api('/api/foundation/gezin/profiel/maak', { code, token: g.body.token, naam, rol: 'kind', groep });
    const kies = await api('/api/foundation/gezin/profiel/kies', { gezinscode: g.body.gezinscode, profielId: p.body.profiel.id });
    return kies.body.token;
  }
  const mamaTok = g.body.token;
  const kindTok = await profiel('Noor', 'kind');
  const rtf = (pad, body, tok) => api('/api/rtf/kantoorpakket' + pad, Object.assign({ code, token: tok }, body || {}));

  // mama maakt een document; het kind ziet het pas na delen met het gezin
  const m = await rtf('/maak', { soort: 'tekst', titel: 'Vakantieplan' }, mamaTok);
  assert.equal(m.status, 200);
  const id = m.body.id;
  await rtf('/bewaar', { id, inhoud: { tekst: 'Naar Ibiza met het gezin.' } }, mamaTok);
  assert.equal((await rtf('/open', { id }, kindTok)).status, 403, 'niet gedeeld is niet zichtbaar');
  await rtf('/gezin', { id, rechten: 'lezen' }, mamaTok);
  const kindZiet = await rtf('/mijn', {}, kindTok);
  assert.ok(kindZiet.body.gedeeld.some(d => d.id === id), 'het kind ziet het gezinsdocument');
  assert.equal((await rtf('/open', { id }, kindTok)).body.magBewerken, false, 'meelezen is niet meeschrijven');
  await rtf('/gezin', { id, rechten: 'bewerken' }, mamaTok);
  assert.equal((await rtf('/bewaar', { id, inhoud: { tekst: 'Naar Ibiza. Noor wil snorkelen.' } }, kindTok)).status, 200, 'samen schrijven kan');
  assert.equal((await rtf('/gezin', { id, rechten: 'bewerken' }, kindTok)).status, 403, 'alleen de maker deelt');
  assert.equal((await rtf('/weg', { id }, kindTok)).status, 403, 'alleen de maker verwijdert');
  // een controleerbare lokale bewerking werkt ook hier zonder AI-provider
  const ai = await rtf('/ai', { id, opdracht: 'samenvatten' }, mamaTok);
  assert.equal(ai.status, 200);
  assert.ok(ai.body.voorstel && ai.body.voorstel.length > 10);
  // een ander gezin ziet niets, en het lid-kanaal kan er ook niet bij
  const g2 = await api('/api/foundation/gezin/maak', { gezinsnaam: 'Ander ' + t, naam: 'Papa ' + t, pin: '1234' });
  assert.equal((await api('/api/rtf/kantoorpakket/open', { code: g2.body.code, token: g2.body.token, id })).status, 403, 'buiten het gezin bestaat het niet');
  assert.equal((await api('/api/kantoorpakket/open', { id }, lidA)).status, 403);
});

test('10. RTF-gast (oppas of familielid): meelezen mag, maken en bewerken niet', async () => {
  const t = Date.now().toString().slice(-8);
  const g = await api('/api/foundation/gezin/maak', { gezinsnaam: 'Gast ' + t, naam: 'Mama ' + t, pin: '1234' });
  const code = g.body.code;
  const rtf = (pad, body, tok) => api('/api/rtf/kantoorpakket' + pad, Object.assign({ code, token: tok }, body || {}));
  const m = await rtf('/maak', { soort: 'tekst', titel: 'Weekbrief' }, g.body.token);
  await rtf('/gezin', { id: m.body.id, rechten: 'lezen' }, g.body.token);
  assert.equal(m.status, 200, 'het gedeelde document bestaat');
  // Een gast accepteert een persoonlijke uitnodiging met eigen toestemming.
  // Een ontbrekende fixture mag de rechtencontroles nooit stil overslaan.
  const uitnodiging = await api('/api/foundation/gezin/uitnodiging/maak', {
    code, token: g.body.token, naam: 'Oppas Els', rol: 'gast'
  });
  assert.equal(uitnodiging.status, 200, 'de beheerder kan een gast uitnodigen');
  assert.ok(uitnodiging.body.uitnodiging, 'de persoonlijke uitnodiging is aanwezig');
  const koppel = await api('/api/foundation/gezin/uitnodiging/accepteer', {
    uitnodiging: uitnodiging.body.uitnodiging, akkoord: true, privacyAkkoord: true, pin: '5656'
  });
  assert.equal(koppel.status, 200, 'de gast accepteert de uitnodiging');
  assert.equal(koppel.body.profiel.rol, 'gast');
  const gastTok = koppel.body.token;
  assert.ok(gastTok, 'de gast heeft een eigen sessie');
  assert.equal((await rtf('/open', { id: m.body.id }, gastTok)).status, 200, 'de gast leest het gezinsdocument mee');
  assert.equal((await rtf('/maak', { soort: 'tekst' }, gastTok)).status, 403, 'de gast maakt niets aan');
  assert.equal((await rtf('/bewaar', { id: m.body.id, inhoud: { tekst: 'x' } }, gastTok)).status, 403);
});

test('8. de oude poorten blijven staan: gasten niet, en eigendom blijft beschermd', async () => {
  const gast = (await api('/api/login', { tier: 'guest', pasApp: 'rtg' })).body.token;
  assert.equal((await api('/api/kantoorpakket/mijn', {}, gast)).status, 403, 'de gratis app heeft geen Office');
  assert.equal((await api('/api/supplier/kantoorpakket/mijn', {})).status, 401, 'de team-drive vraagt een zaak-inlog');
  assert.equal((await api('/api/office/kantoorpakket/mijn', {})).status, 401, 'de kantoor-drive vraagt een kantoor-inlog');
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst' }, lidA);
  assert.equal((await api('/api/kantoorpakket/weg', { id: m.body.id }, lidB)).status, 403, 'alleen de eigenaar verwijdert');
});
