/* Integratietest: functieschakelaars met bevestiging. Een schakelactie maakt
   een AANVRAAG; er verandert pas iets nadat de eigenaar (Rahul) accepteert.
   Weigeren laat alles zoals het was. Draait tegen een echte server.
   Draai los: node --test test/techniek-functies.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('./helper');

let BASE;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtf-func-'));
const OWNER = 'roellie.i@gmail.com'; // standaard-eigenaar (RTG_OWNER_EMAIL)
let child, techToken;

function post(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  return fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
}
// hulp: dien een aanvraag in en laat de eigenaar hem meteen accepteren
async function schakelMetAkkoord(body) {
  const vz = await (await post('/api/techniek/functie', body, techToken)).json();
  assert.equal(vz.status, 'wacht', 'de schakelactie wordt eerst een aanvraag');
  const b = await (await post('/api/techniek/functie/besluit', { verzoekId: vz.verzoekId }, techToken)).json();
  assert.equal(b.status, 'akkoord');
  return b;
}

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  // in demo-modus is het eigenaarsaccount (Rahul/Imran) al geseed; log daarmee in
  const login = await (await post('/api/techniek/inloggen', { login: OWNER, wachtwoord: 'Imran' })).json();
  assert.ok(login.token && login.eigenaar, 'de eigenaar kan inloggen op de technische pagina');
  techToken = login.token;
});
test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('schakelen maakt een aanvraag; pas na accepteren gaat de functie echt om', async () => {
  // een school aanmelden lukt normaal
  assert.equal((await post('/api/foundation/school/school/maak', { naam: 'Testschool', plaats: 'Utrecht' })).status, 200);

  // de aanvraag "RTF School uit" verandert nog NIETS
  const vz = await (await post('/api/techniek/functie', { id: 'foundation-school', aan: false }, techToken)).json();
  assert.equal(vz.status, 'wacht');
  assert.ok(vz.verzoekId);
  assert.equal((await post('/api/foundation/school/school/maak', { naam: 'Nog gewoon open' })).status, 200,
    'zolang de eigenaar niet accepteert blijft de functie aan');

  // de aanvraag staat op het bord (status-endpoint)
  const st = await (await fetch(BASE + '/api/techniek/status', { headers: { Authorization: 'Bearer ' + techToken } })).json();
  const bewaard = st.verzoeken.find(v => v.vid === vz.verzoekId && v.status === 'wacht');
  assert.ok(bewaard);
  assert.equal(bewaard.doorNaam, 'user-' + bewaard.doorId, 'het operationele verzoek bewaart de interne actor, geen kluisnaam');

  // de eigenaar accepteert -> nu geeft het schoolkanaal 503
  const b = await (await post('/api/techniek/functie/besluit', { verzoekId: vz.verzoekId }, techToken)).json();
  assert.equal(b.status, 'akkoord');
  const r = await post('/api/foundation/school/school/maak', { naam: 'Nu dicht' });
  assert.equal(r.status, 503);
  /* WELKE functie er dicht ging, staat er alleen voor een beller die zich heeft
     bekendgemaakt. Hier werd dat op een anonieme aanroep nagekeken; sinds 18
     augustus 2026 krijgt die alleen de neutrale zin, want de catalogus van
     functies is geen publieke informatie (besluit, zie de kop van
     server/middleware/schakelaar-antwoord.js). Deze route heeft zelf geen deur,
     dus dit is precies het geval dat die keuze kost: een school aanmelden kan
     iedereen, en wie het probeert leest nu "tijdelijk uitgeschakeld" zonder de
     naam erbij. Beide kanten staan hier, zodat een omkering van dat besluit
     hier zakt en niet stilletjes doorgaat. */
  const anoniem = await r.json();
  assert.equal(anoniem.error, 'Deze functie is tijdelijk uitgeschakeld door de beheerder.');
  assert.equal('functie' in anoniem, false, 'een vreemde hoort de naam van de functie niet te krijgen');
  const bekend = await post('/api/foundation/school/school/maak', { naam: 'Nu dicht' }, techToken);
  assert.equal(bekend.status, 503);
  assert.equal((await bekend.json()).functie, 'foundation-school',
    'wie zich bekend heeft gemaakt leest wel WELKE functie uitstaat');

  // dezelfde aanvraag kan geen tweede keer behandeld worden
  assert.equal((await post('/api/techniek/functie/besluit', { verzoekId: vz.verzoekId }, techToken)).status, 409);

  // de rest van de onderwijs-app bleef gewoon werken
  assert.notEqual((await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam', naam: 'Ouder', pin: '1234' })).status, 503);

  // weer aan (aanvraag + akkoord) -> werkt weer
  await schakelMetAkkoord({ id: 'foundation-school', aan: true });
  assert.equal((await post('/api/foundation/school/school/maak', { naam: 'Weer open' })).status, 200);
});

test('weigeren laat alles zoals het was; dubbel schakelen is "ongewijzigd"', async () => {
  const vz = await (await post('/api/techniek/functie', { id: 'betalen', aan: false }, techToken)).json();
  assert.equal(vz.status, 'wacht');
  const b = await (await post('/api/techniek/functie/besluit', { verzoekId: vz.verzoekId, akkoord: false }, techToken)).json();
  assert.equal(b.status, 'geweigerd');
  // betalen staat nog gewoon aan (geen 503 door de functieschakelaar)
  assert.notEqual((await post('/api/betaal/checkout', {})).status, 503);
  // iets aanzetten dat al aan staat: geen aanvraag nodig
  const nop = await (await post('/api/techniek/functie', { id: 'betalen', aan: true }, techToken)).json();
  assert.equal(nop.status, 'ongewijzigd');
});

test('een open aanvraag is zichtbaar in het actiecentrum van de Backoffice', async () => {
  const vz = await (await post('/api/techniek/functie', { id: 'verificatie', aan: false }, techToken)).json();
  assert.equal(vz.status, 'wacht');
  // de backoffice (demo-code) ziet de waarschuwing in het actiecentrum
  const login = await (await post('/api/office/login', { code: 'RTG-OFFICE' })).json();
  const alert = (login.state.alerts || []).find(a => a.kind === 'functie');
  assert.ok(alert, 'het actiecentrum meldt de wachtende functieaanvraag');
  assert.match(alert.text, /bevestiging/);
  // na het besluit (weigeren) verdwijnt de melding weer
  await post('/api/techniek/functie/besluit', { verzoekId: vz.verzoekId, akkoord: false }, techToken);
  const officeToken = login.token;
  const st = await (await fetch(BASE + '/api/office/state', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + officeToken }, body: '{}' })).json();
  assert.ok(!(st.state.alerts || []).some(a => a.kind === 'functie'), 'na het besluit is het actiecentrum weer schoon');
});

test('beveiliging: mislukte tech-login wordt gemeld; een kritieke melding komt in het actiecentrum', async () => {
  // een mislukte inlog op de technische pagina -> waarschuwing op het bord
  assert.equal((await post('/api/techniek/inloggen', { login: 'indringer@x.nl', wachtwoord: 'fout' })).status, 401);
  let st = await (await fetch(BASE + '/api/techniek/status', { headers: { Authorization: 'Bearer ' + techToken } })).json();
  assert.ok(st.beveiliging.open >= 1, 'de mislukte login staat op het bord');
  assert.ok(st.beveiliging.recent.some(m => m.type === 'tech-login-mislukt'));

  /* Een echt account dat correct inlogt maar geen recht heeft = kritiek OP HET
     BORD, maar naar buiten toe exact hetzelfde antwoord als een fout wachtwoord.
     Hier stond 403 met een eigen tekst, en dat was een orakel: wie het verschil
     zag wist dat het wachtwoord klopte -- en dat wachtwoord opent elders in het
     huis wel deuren. De melding is voor ons, niet voor wie aanklopt. */
  await post('/api/auth/register', { name: 'Nieuwsgierig Lid', email: 'lid@x.nl', phone: '0611112222', password: 'welkom123', geboortedatum: '1995-05-05' });
  const zonderRecht = await post('/api/techniek/inloggen', { login: 'lid@x.nl', wachtwoord: 'welkom123' });
  assert.equal(zonderRecht.status, 401, 'zelfde status als bij een fout wachtwoord');
  assert.equal((await zonderRecht.json()).error, 'Onjuiste inloggegevens.', 'en exact dezelfde tekst');
  st = await (await fetch(BASE + '/api/techniek/status', { headers: { Authorization: 'Bearer ' + techToken } })).json();
  assert.ok(st.beveiliging.kritiek >= 1, 'een geldig account zonder recht is een kritieke melding');

  // die kritieke melding staat als rode regel in het actiecentrum van de Backoffice
  const office = await (await post('/api/office/login', { code: 'RTG-OFFICE' })).json();
  const alert = (office.state.alerts || []).find(a => a.kind === 'beveiliging');
  assert.ok(alert && alert.level === 'rood', 'het actiecentrum toont de kritieke beveiligingsmelding');

  // de eigenaar markeert alles als gezien -> het bord en het actiecentrum zijn schoon
  await post('/api/techniek/beveiliging/afhandelen', {}, techToken);
  st = await (await fetch(BASE + '/api/techniek/status', { headers: { Authorization: 'Bearer ' + techToken } })).json();
  assert.equal(st.beveiliging.open, 0);
  const office2 = await (await fetch(BASE + '/api/office/state', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + office.token }, body: '{}' })).json();
  assert.ok(!(office2.state.alerts || []).some(a => a.kind === 'beveiliging'));
});

test('noodrem: staat standaard aan; alleen de eigenaar schakelt hem', async () => {
  let st = await (await fetch(BASE + '/api/techniek/status', { headers: { Authorization: 'Bearer ' + techToken } })).json();
  assert.equal(st.beveiliging.autoReactie, true, 'de noodrem staat standaard aan');
  // zonder token: geen toegang tot de schakelaar
  assert.equal((await post('/api/techniek/beveiliging/auto', { aan: false })).status, 401);
  // de eigenaar zet hem uit en weer aan
  const uit = await (await post('/api/techniek/beveiliging/auto', { aan: false }, techToken)).json();
  assert.equal(uit.autoReactie, false);
  st = await (await fetch(BASE + '/api/techniek/status', { headers: { Authorization: 'Bearer ' + techToken } })).json();
  assert.equal(st.beveiliging.autoReactie, false);
  const aan = await (await post('/api/techniek/beveiliging/auto', { aan: true }, techToken)).json();
  assert.equal(aan.autoReactie, true);
});

test('alleen de eigenaar besluit; techniek blijft altijd bereikbaar', async () => {
  // zonder token: geen aanvraag kunnen doen
  assert.equal((await post('/api/techniek/functie', { id: 'betalen', aan: false })).status, 401);
  // zonder token: zeker geen besluit
  assert.equal((await post('/api/techniek/functie/besluit', { verzoekId: 'x' })).status, 401);

  // hele platform uit via aanvraag + akkoord
  await schakelMetAkkoord({ alles: true, aan: false });
  assert.equal((await post('/api/foundation/gezin/maak', { gezinsnaam: 'X', naam: 'Y', pin: '1234' })).status, 503);
  // maar de technische pagina blijft bereikbaar om alles weer aan te zetten
  assert.equal((await fetch(BASE + '/api/techniek/status', { headers: { Authorization: 'Bearer ' + techToken } })).status, 200);
  // alles weer aan
  const weer = await schakelMetAkkoord({ alles: true, aan: true });
  assert.ok(weer.functies.flatMap(g => g.functies).every(f => f.aan));
  assert.notEqual((await post('/api/foundation/gezin/maak', { gezinsnaam: 'Z', naam: 'W', pin: '1234' })).status, 503);
});
