/* RTG Boardroom: de complete schakelkast. Elke functie heeft een stoplicht-status
   (aan/uit/storing), de eigenaar schakelt direct, kan een storing melden, alles
   resetten en de AI om een voorstel vragen. Een uitgezette functie wordt door de
   middleware echt geblokkeerd. Draai: npm test */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, elevateTier, kantoorAlsPersoon } = require('./helper');

const OWNER = 'boardroom-owner@x.nl';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function api(base, pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

let srv, base, owner, lidToken, lidEmail, esToken, deToken;

test.before(async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-board-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_OWNER_EMAIL: OWNER } });
  base = srv.base;
  const u = Date.now().toString().slice(-8);
  // het eigenaar-account wordt in demo-modus geseed met e-mail = RTG_OWNER_EMAIL
  // en wachtwoord DEMO_PASS (standaard 'Imran'); daarmee loggen we in.
  const li = await api(base, '/api/techniek/inloggen', { login: OWNER, wachtwoord: 'Imran' });
  owner = li.body.token;
  // een gewoon lid (geen eigenaar, geen land) voor de toegangs- en per-pas-tests.
  // Zelf-registreren geeft altijd RTG; de per-pas-test (8) heeft een echt
  // Business-lid nodig, dus tillen we het op langs de menselijke akkoord-flow.
  lidEmail = 'g' + u + '@x.nl';
  const reg = await api(base, '/api/auth/register', { name: 'Gewoon Lid', email: lidEmail,
    phone: '067' + u, password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  lidToken = reg.body.token;
  await elevateTier(base, lidToken, 'business', owner);
  // een lid met land ES voor de per-land-test
  const regEs = await api(base, '/api/auth/register', { name: 'Lid Spanje', email: 'es' + u + '@x.nl',
    phone: '068' + u, password: 'geheim123', geboortedatum: '1990-01-01', land: 'ES', tier: 'business', pasApp: 'business' });
  esToken = regEs.body.token;
  // een Duits lid ZONDER landcode, maar met "Duitse" nationaliteit op het
  // geverifieerde paspoort: de per-land-regel moet dit alsnog herkennen
  const office = await kantoorAlsPersoon(base, 'RTG-OFFICE', OWNER);
  const regDe = await api(base, '/api/auth/register', { name: 'Lid Duitsland', email: 'de' + u + '@x.nl',
    phone: '069' + u, password: 'geheim123', geboortedatum: '1990-01-01', tier: 'business', pasApp: 'business' });
  deToken = regDe.body.token;
  const stDe = await api(base, '/api/state', {}, deToken);
  await api(base, '/api/verify/upload', { image: PNG }, deToken);
  await api(base, '/api/verify/selfie', { image: PNG }, deToken);
  const pend = await api(base, '/api/office/verifications', {}, office);
  const mijDe = (pend.body.pending || []).find(p => p.codename === stDe.body.state.user.codename);
  assert.ok(office && mijDe, 'het kantoor ziet de wachtende verificatie: ' + JSON.stringify(pend.body).slice(0, 160));
  await api(base, '/api/office/verify', { userId: mijDe.id, decision: 'approve', nationaliteit: 'Duitse' }, office);
});
test.after(() => stop(srv && srv.child));

/* Hoeveel functies horen er standaard UIT te staan? Dat was er ooit geen een,
   en toen luidde deze toets "alles groen". Sinds het eigen domein buiten het
   RTG-web bestaat er wel zo'n functie, en de belofte is scherper: er staat niets
   uit BEHALVE wat standaard uit hoort te staan. */
const UIT_STANDAARD = require('../server/functies').FUNCTIES.filter(f => f.standaard === false).length;

test('1. de eigenaar logt in en ziet alle functies op hun standaard', async () => {
  const st = await api(base, '/api/boardroom/status', {}, owner);
  assert.equal(st.status, 200);
  assert.equal(st.body.eigenaar, true);
  assert.ok(st.body.samenvatting.totaal >= 20, 'een flink aantal functies');
  assert.ok(UIT_STANDAARD >= 1, 'er is minstens een functie die standaard uit staat');
  assert.equal(st.body.samenvatting.uit, UIT_STANDAARD, 'niets staat uit behalve wat standaard uit hoort');
  assert.equal(st.body.samenvatting.storing, 0);
  // elke functie heeft een geldige stoplicht-status
  const alle = st.body.functies.flatMap(g => g.functies);
  assert.ok(alle.every(f => ['aan', 'uit', 'storing'].includes(f.status)));
  assert.ok(alle.some(f => f.id === 'charter') && alle.some(f => f.id === 'ontmoetingen'), 'nieuwe genres staan erin');
});

test('2. een functie uitzetten kleurt hem rood en blokkeert hem echt', async () => {
  const zet = await api(base, '/api/boardroom/zet', { id: 'charter', aan: false }, owner);
  assert.equal(zet.status, 200);
  assert.equal(zet.body.status, 'uit');
  /* De middleware blokkeert nu het charter-pad, en dat wordt bewezen op het LID
     -- de mens voor wie de functie bedoeld was. Hier stond "ook zonder inlog"
     met een vreemde als proefpersoon; sinds 18 augustus 2026 krijgt die alleen
     de neutrale zin, want de catalogus van functies is geen publieke informatie
     (besluit, zie de kop van server/middleware/schakelaar-antwoord.js). Dat is
     een strengere eis dan hiervoor: een vreemde loopt sowieso tegen de deur, een
     lid komt erdoorheen en hoort alsnog geblokkeerd te worden. */
  const geblokt = await api(base, '/api/charter/aanbod', { city: 'Ibiza' }, lidToken);
  assert.equal(geblokt.status, 503, 'charter is uitgeschakeld');
  assert.equal(geblokt.body.functie, 'charter');
  const vreemde = await api(base, '/api/charter/aanbod', { city: 'Ibiza' });
  assert.equal(vreemde.status, 503, 'ook een vreemde komt er niet door');
  for (const veld of ['functie', 'naam', 'reden', 'doelgroep']) {
    assert.equal(veld in vreemde.body, false,
      'een beller zonder inlog hoort de schakelkast niet te kunnen natekenen; kreeg "' +
      veld + '" in ' + JSON.stringify(vreemde.body));
  }
  const st = await api(base, '/api/boardroom/status', {}, owner);
  assert.equal(st.body.samenvatting.uit, UIT_STANDAARD + 1, 'de charter erbij');
});

test('3. een storing melden kleurt de functie oranje maar blokkeert niet', async () => {
  const s = await api(base, '/api/boardroom/storing', { id: 'retail', storing: true, reden: 'Catalogus laadt traag' }, owner);
  assert.equal(s.status, 200);
  assert.equal(s.body.status, 'storing');
  // retail blijft bereikbaar (storing is alleen een statusvlag)
  const cat = await api(base, '/api/retail/catalogus', {}, lidToken);
  assert.notEqual(cat.status, 503, 'een storing blokkeert het verkeer niet');
  const st = await api(base, '/api/boardroom/status', {}, owner);
  assert.ok(st.body.samenvatting.storing >= 1);
});

test('4. uit wint van storing (rood boven oranje)', async () => {
  await api(base, '/api/boardroom/storing', { id: 'tickets', storing: true, reden: 'x' }, owner);
  await api(base, '/api/boardroom/zet', { id: 'tickets', aan: false }, owner);
  const st = await api(base, '/api/boardroom/status', {}, owner);
  const tickets = st.body.functies.flatMap(g => g.functies).find(f => f.id === 'tickets');
  assert.equal(tickets.status, 'uit', 'een uitgezette functie is rood, ook met een storing');
});

test('5. reset zet alles terug naar de standaard', async () => {
  const r = await api(base, '/api/boardroom/reset', {}, owner);
  assert.equal(r.status, 200);
  assert.equal(r.body.samenvatting.uit, UIT_STANDAARD, 'terug naar de standaard, niet naar "alles aan"');
  assert.equal(r.body.samenvatting.storing, 0);
  // charter werkt weer (niet meer 503)
  const na = await api(base, '/api/charter/aanbod', { city: 'Ibiza' });
  assert.notEqual(na.status, 503, 'na reset is charter weer aan');
});

test('6. AI-hulp stelt een wijziging voor uit gewone taal', async () => {
  const ai = await api(base, '/api/boardroom/ai', { vraag: 'zet de charter uit' }, owner);
  assert.equal(ai.status, 200);
  assert.ok(Array.isArray(ai.body.voorstel));
  assert.ok(ai.body.voorstel.some(w => w.id === 'charter' && w.aan === false), 'stelt voor charter uit te zetten');
  // en toepassen voert het door
  const toe = await api(base, '/api/boardroom/toepassen', { voorstel: ai.body.voorstel }, owner);
  assert.equal(toe.status, 200);
  assert.ok(toe.body.toegepast >= 1);
  await api(base, '/api/boardroom/reset', {}, owner); // opruimen
});

test('7. een gewoon lid heeft geen toegang tot de schakelaars', async () => {
  const zet = await api(base, '/api/boardroom/zet', { id: 'charter', aan: false }, lidToken);
  assert.ok(zet.status === 403 || zet.status === 401, 'geen toegang zonder eigenaarsrecht');
});

test('8. per pas: een functie uit voor Business blokkeert alleen die pas', async () => {
  const zet = await api(base, '/api/boardroom/zet', { id: 'charter', doelgroep: 'business', aan: false }, owner);
  assert.equal(zet.status, 200);
  const geblokt = await api(base, '/api/charter/aanbod', { city: 'Ibiza' }, lidToken);
  assert.equal(geblokt.status, 503);
  assert.equal(geblokt.body.reden, 'pas');
  // globaal staat charter nog aan (status blijft 'aan' op het bord)
  await api(base, '/api/boardroom/reset', {}, owner);
});

test('9. per persoon: een functie uit voor een account blokkeert alleen die persoon', async () => {
  const zet = await api(base, '/api/boardroom/zet', { id: 'retail', persoon: lidEmail, aan: false }, owner);
  assert.equal(zet.status, 200);
  const ik = await api(base, '/api/retail/catalogus', {}, lidToken);
  assert.equal(ik.status, 503, 'de genoemde persoon is geblokkeerd');
  assert.equal(ik.body.reden, 'persoon');
  const ander = await api(base, '/api/retail/catalogus', {}, esToken);
  assert.notEqual(ander.status, 503, 'een ander account is niet geblokkeerd');
  // en het bord toont de persoonsbeperking met een label
  const st = await api(base, '/api/boardroom/status', {}, owner);
  const retail = st.body.functies.flatMap(g => g.functies).find(f => f.id === 'retail');
  assert.ok(retail.persoonUit.length >= 1 && retail.persoonUit[0].label, 'persoonsbeperking met naam');
  await api(base, '/api/boardroom/reset', {}, owner);
});

test('10. per land: een functie uit in ES blokkeert alleen leden uit ES', async () => {
  const zet = await api(base, '/api/boardroom/zet', { id: 'tickets', land: 'ES', aan: false }, owner);
  assert.equal(zet.status, 200);
  const es = await api(base, '/api/tickets/aanbod', {}, esToken);
  assert.equal(es.status, 503, 'lid uit ES is geblokkeerd');
  assert.equal(es.body.reden, 'land');
  const nl = await api(base, '/api/tickets/aanbod', {}, lidToken);
  assert.notEqual(nl.status, 503, 'lid zonder land ES is niet geblokkeerd');
  await api(base, '/api/boardroom/reset', {}, owner);
});

test('11. per land werkt ook op de paspoort-nationaliteit (Duitsland uit)', async () => {
  const zet = await api(base, '/api/boardroom/zet', { id: 'tickets', land: 'DE', aan: false }, owner);
  assert.equal(zet.status, 200);
  const de = await api(base, '/api/tickets/aanbod', {}, deToken);
  assert.equal(de.status, 503, 'Duits lid (via nationaliteit) is geblokkeerd');
  assert.equal(de.body.reden, 'land');
  const nl = await api(base, '/api/tickets/aanbod', {}, lidToken);
  assert.notEqual(nl.status, 503, 'een niet-Duits lid mag wel');
  await api(base, '/api/boardroom/reset', {}, owner);
});

test('boardroom persoonslabels gebruiken codenamen zonder de persoonlijke naamkluis te lezen', async () => {
  const routes = {}, doel = { id: 71, codename: 'Zilveren Valk A8F2' }, beheerder = { id: 99 };
  const stand = { functies: { retail: { perPersoon: { 'user-71': false } } }, zekeringen: {} };
  let kluisLezingen = 0;
  const accounts = {
    getUserById: id => id === doel.id ? doel : null,
    findByLogin: login => login === 'synthetisch@example.invalid' ? doel : null,
    realNameOf: u => { if (u === beheerder) return 'Eigen profielnaam'; kluisLezingen++; return 'GEHEIME PERSOONLIJKE NAAM'; }
  };
  require('../server/routes/techniek/boardroom')({ app: { post(p, ...f) { routes[p] = f.at(-1); } },
    accounts, db: { data: {} }, staat: () => stand, isEigenaar: () => true,
    keyVanCodenaam: async s => s === doel.codename ? 'user-71' : null });
  const antwoord = () => ({ status(v) { this.code = v; return this; }, json(v) { this.body = v; return this; } });
  for (const persoon of ['user-71', 'synthetisch@example.invalid', doel.codename]) {
    const res = antwoord(); await routes['/api/boardroom/persoon']({ body: { persoon } }, res);
    assert.equal(res.body.key, 'user-71'); assert.equal(res.body.label, doel.codename);
  }
  const res = antwoord(); routes['/api/boardroom/status']({ techUser: beheerder }, res);
  assert.equal(res.body.naam, 'Eigen profielnaam');
  const retail = res.body.functies.flatMap(g => g.functies).find(f => f.id === 'retail');
  assert.deepEqual(retail.persoonUit, [{ key: 'user-71', label: doel.codename }]);
  delete doel.codename;
  const zonder = antwoord(); await routes['/api/boardroom/persoon']({ body: { persoon: 'user-71' } }, zonder);
  assert.equal(zonder.body.label, 'user-71', 'ontbrekende codenaam opent nooit de naamkluis');
  assert.equal(kluisLezingen, 0, 'geen onnodige ontsleuteling in technische labels');
});
