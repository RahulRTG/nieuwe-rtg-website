/* Het AI-stuur: Rahul voert acties uit op elk toegestaan API-pad via een
   interne aanroep met de eigen inlog van de gebruiker. Dezelfde rechten en
   dezelfde schakelkast als de app-knoppen; infrastructuur is verboden
   terrein en geld-acties vragen eerst een bevestiging. Draai los:
   node --test test/stuur.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let srv, base, lid, zaak, office;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-stuur-'));

function api(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}
const doe = (pad, body, token, extra) => api('/api/member/doe', { pad, body, ...(extra || {}) }, token);
const bevestig = (voorstel, token) => api('/api/member/doe/bevestig',
  { goedkeuringId: voorstel.body.goedkeuring.id, akkoord: true }, token);

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  const u = Date.now().toString().slice(-8);
  lid = (await api('/api/auth/register', { name: 'Stuurlid', email: 'stuur' + u + '@x.nl', phone: '06' + u,
    password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' })).body.token;
  maakBetaaldRtgTestaccount(TMP, 'stuur' + u + '@x.nl');
  zaak = (await api('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  // boardroom-werk vraagt de eigenaar zelf (de boardroom-poort): zijn accountlogin opent ook het kantoor
  office = (await api('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).body.token;
  assert.ok(lid && zaak && office, 'lid, zaak en backoffice zijn ingelogd');
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. de AI doet een echte actie via het stuur: een Office-document maken en teruglezen', async () => {
  const voorstel = await doe('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Via Rahul' }, lid);
  assert.equal(voorstel.status, 428, 'maken verandert gegevens en wacht op de mens');
  const m = await bevestig(voorstel, lid);
  assert.equal(m.status, 200);
  assert.equal(m.body.ok, true, 'de actie zelf is gelukt');
  assert.ok(m.body.bon, 'de bestaande ontvangstbon bereikt ook de HTTP-client');
  assert.equal(m.body.bon.uitkomst.geverifieerd, false, 'een routeantwoord is geen onafhankelijke domeinverificatie');
  const id = m.body.antwoord.id;
  assert.ok(id, 'het document bestaat echt');
  const op = await doe('/api/kantoorpakket/open', { id }, lid);
  assert.equal(op.body.antwoord.titel, 'Via Rahul', 'en is met het stuur terug te lezen');
});

test('2. nooit meer rechten dan de persoon zelf: leden-token blijft leden-token', async () => {
  // een lid dat via het stuur een zaak-pad probeert, ketst op de gewone auth
  const fout = await doe('/api/supplier/state', {}, lid);
  assert.equal(fout.status, 403, 'de rol-allowlist stopt het pad al voor de interne aanroep');
  // en de zaak kan via haar eigen stuur wel bij haar eigen state
  const goed = await api('/api/supplier/doe', { pad: '/api/supplier/state', body: {} }, zaak);
  assert.equal(goed.body.ok, true, 'de zaak kan dat via haar eigen stuur wel');
  assert.ok(goed.body.antwoord.state && goed.body.antwoord.state.supplier, 'met echt antwoord');
  const onbekendeDeur = await api('/api/supplier/door/zet',
    { id: 'geen-deur', locked: true }, zaak);
  assert.equal(onbekendeDeur.status, 404, 'de idempotente deuractie weigert een verzonnen deur');
  const geenPersoneel = await api('/api/staff/doe/bevestig',
    { goedkeuringId: 'geen-voorstel', akkoord: true }, zaak);
  assert.equal(geenPersoneel.status, 403, 'een zaaklogin kan geen personeelsvoorstel bevestigen');
});

test('3. infrastructuur is verboden terrein en het stuur zingt niet rond', async () => {
  for (const pad of ['/api/auth/register', '/api/techniek/inloggen', '/api/login', '/api/member/doe']) {
    const r = await doe(pad, {}, lid);
    assert.equal(r.status, 403, pad + ' is dicht voor het stuur');
  }
});

test('4. een wijziging vraagt een exact, eenmalig serverakkoord', async () => {
  const eerst = await doe('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Mens beslist' }, lid);
  assert.equal(eerst.status, 428, 'een mutatie komt eerst terug als voorstel');
  assert.equal(eerst.body.bevestigNodig, true);
  const nep = await doe('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Mens beslist' }, lid, { bevestigd: true });
  assert.equal(nep.status, 428, 'een door client of model verzonnen boolean is geen akkoord');
  const dan = await bevestig(eerst, lid);
  assert.equal(dan.status, 200, 'het aparte endpoint voert exact het vastgezette voorstel uit');
  assert.equal(dan.body.ok, true);
  const replay = await bevestig(eerst, lid);
  assert.equal(replay.status, 404, 'het akkoord kan niet opnieuw worden gebruikt');
  const onbekendZaakvoorstel = await api('/api/supplier/doe/bevestig',
    { goedkeuringId: 'geen-voorstel', akkoord: true }, zaak);
  assert.equal(onbekendZaakvoorstel.status, 404, 'de zaakbevestiging accepteert geen verzonnen voorstel');
});

test('5. de schakelkast geldt ook hier: boardroom zet het stuur uit voor de RTG Pass', async () => {
  const zet = await api('/api/office/boardroom/schakel', { functie: 'stuur', doelgroep: 'rtg', aan: false }, office);
  assert.equal(zet.status, 200);
  const dicht = await doe('/api/kantoorpakket/mijn', {}, lid);
  assert.equal(dicht.status, 503, 'het stuur is dicht voor deze pas');
  await api('/api/office/boardroom/schakel', { functie: 'stuur', doelgroep: 'rtg', aan: true }, office);
  const open = await doe('/api/kantoorpakket/mijn', {}, lid);
  assert.equal(open.status, 200, 'en weer open');
});

test('6. de kaart: leden zien leden-paden, de zaak ziet werk-paden', async () => {
  const kl = await api('/api/member/doe/kaart', {}, lid);
  assert.equal(kl.status, 200);
  assert.ok(kl.body.paden.includes('/api/kantoorpakket/open'), 'een beoordeeld leespad staat op de kaart');
  assert.ok(kl.body.paden.includes('/api/kantoorpakket/maak'), 'een beoordeeld voorstelpad staat op de kaart');
  assert.ok(!kl.body.paden.includes('/api/auth/register'), 'een nieuw/verboden pad staat er niet op');
  assert.ok(!kl.body.paden.some(p => p.startsWith('/api/supplier')), 'zonder werk-paden');
  const kz = await api('/api/supplier/doe/kaart', {}, zaak);
  assert.ok(kz.body.paden.some(p => p.startsWith('/api/supplier')), 'de zaak ziet haar werk-paden');
  assert.ok(!kz.body.paden.some(p => p.startsWith('/api/member')), 'en geen leden-paden');
});

/* ---- de pure hulpfuncties: dynamisch stappen-budget + deeltaken ---- */
const { classificeer, parseSubs } = require('../server/kern/stuur');

test('7. classificeer: lichte taken krijgen 4 stappen', () => {
  for (const q of ['zet een timer van 10 minuten', 'zoek lid Amara', 'hoe laat is het', 'wat is mijn saldo']) {
    const c = classificeer(q);
    assert.equal(c.zwaar, false, q);
    assert.equal(c.maxStappen, 4, q);
  }
});

test('8. classificeer: zware taken krijgen 24 stappen', () => {
  for (const q of [
    'plan een complete reis voor 4 personen naar Ibiza met hotel, taxi en tafel',
    'boek een tafel voor vanavond en regel daarna een taxi en bestel bloemen',
    'organiseer een heel weekend weg met diner, hotel en tickets'
  ]) {
    const c = classificeer(q);
    assert.equal(c.zwaar, true, q);
    assert.equal(c.maxStappen, 24, q);
  }
});

test('9. parseSubs: leest JSON of een genummerde lijst, kapt op 3', () => {
  assert.deepEqual(parseSubs('Prima. ["Hotel boeken","Taxi regelen","Tafel reserveren"]'),
    ['Hotel boeken', 'Taxi regelen', 'Tafel reserveren']);
  assert.deepEqual(parseSubs('1. Vlucht zoeken\n2. Hotel boeken\n3. Auto huren\n4. teveel'),
    ['Vlucht zoeken', 'Hotel boeken', 'Auto huren']);
  assert.deepEqual(parseSubs('   '), []);
});

test('10. besluit A5: het spoor ziet dat de AI handelde, namens de mens, en dat is niet te vervalsen', async () => {
  const viaAi = await doe('/api/kantoorpakket/mijn', {}, lid);
  assert.equal(viaAi.status, 200, JSON.stringify(viaAi.body).slice(0, 160));
  assert.equal(viaAi.body.ok, true, 'de handeling zelf lukt, met dezelfde rechten als het lid');
  assert.equal(viaAi.body.agent, 'ai:rahul', 'de route legde vast dat een agent handelde: ' + JSON.stringify(viaAi.body).slice(0, 300));

  const kop = (extra) => fetch(base + '/api/kantoorpakket/mijn', { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + lid }, extra), body: '{}' });
  const mens = await kop({});
  assert.equal(mens.status, 200);
  assert.equal(mens.headers.get('x-rtg-handelaar'), null, 'een gewone klik van het lid is geen agent');
  const vals = await kop({ 'x-rtg-agent': 'rahul.' + 'a'.repeat(48) });
  assert.equal(vals.status, 200, 'een vals kenmerk breekt het verzoek niet');
  assert.equal(vals.headers.get('x-rtg-handelaar'), null, 'maar maakt er ook geen agent van: het geheim bestaat alleen in het proces');
  const kaal = await kop({ 'x-rtg-agent': 'rahul' });
  assert.equal(kaal.headers.get('x-rtg-handelaar'), null);
});

test('11. I11: de interne aanroep draagt het verzoek waarin Rahul werd gevraagd als oorzaak', async () => {
  /* Een echte keten: de buitenste /doe krijgt van de server een correlatie
     (X-Request-Id), en het frame van de BINNENSTE aanroep moet die als oorzaak
     dragen -- anders breekt de keten bij elke handeling van de AI. */
  const r = await fetch(base + '/api/member/doe', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lid },
    body: JSON.stringify({ pad: '/api/kantoorpakket/mijn', body: {} }) });
  const body = await r.json();
  assert.equal(body.ok, true, JSON.stringify(body).slice(0, 160));
  const buiten = r.headers.get('x-request-id');
  assert.ok(buiten, 'de buitenste aanroep heeft een correlatie');
  assert.equal(body.oorzaak, buiten, 'de binnenste aanroep noemt de buitenste als oorzaak');
  /* En een mens kan die kop niet zelf meesturen om zijn klik aan een andere keten te hangen. */
  const vals = await fetch(base + '/api/kantoorpakket/mijn', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lid, 'x-rtg-oorzaak': buiten }, body: '{}' });
  assert.equal(vals.status, 200);
  assert.equal(vals.headers.get('x-rtg-oorzaak'), null, 'een kale kop zet geen oorzaak');
});

test('vreemde en onbekende voorstellen geven dezelfde HTTP-uitkomst zonder het eigen akkoord te verbruiken', async () => {
  const email = 'stuur-vreemd-' + Date.now() + '@x.nl';
  const registratie = await api('/api/auth/register', { name: 'Ander stuurlid', email,
    phone: '0612345678', password: 'geheim123', geboortedatum: '1990-05-05',
    geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
  const ander = registratie.body.token;
  assert.ok(ander);
  maakBetaaldRtgTestaccount(TMP, email);
  const voorstel = await doe('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Alleen van de eigenaar' }, lid);
  assert.equal(voorstel.status, 428);
  const onbekend = await api('/api/member/doe/bevestig', { goedkeuringId: 'onbekend', akkoord: true }, ander);
  const vreemd = await bevestig(voorstel, ander);
  assert.equal(onbekend.status, 404);
  assert.deepEqual(vreemd, onbekend, 'Een vreemd voorstel mag via HTTP zijn bestaan niet prijsgeven.');
  assert.equal(vreemd.body.bon, undefined, 'zonder toegestane handeling is er geen effectbon');
  const uitgevoerd = await bevestig(voorstel, lid);
  assert.equal(uitgevoerd.status, 200, 'de poging van een ander verbruikt het eigen akkoord niet');
  const id = uitgevoerd.body.antwoord.id;
  assert.ok(id);
  const document = await doe('/api/kantoorpakket/open', { id }, lid);
  assert.equal(document.body.antwoord.titel, 'Alleen van de eigenaar');
  assert.deepEqual(await bevestig(voorstel, lid), onbekend, 'een verbruikt akkoord blijft onbruikbaar');
});
