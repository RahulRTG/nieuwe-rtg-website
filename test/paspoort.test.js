/* End-to-end tests voor de paspoort-/identiteitslaag (kern/paspoort.js):
   het gecontroleerde, toestemmingsgestuurde kanaal waarlangs een partner de
   identiteit achter een codenaam opvraagt. Dekt: de directe ja/nee-bevestiging,
   het idkaart-/paspoortverzoek met melding en goedkeuren/weigeren, de tijdelijke
   inzage, de gezichtscontrole (selfie x paspoort) en de incident-vrijgave die
   RTG-kantoor beoordeelt. Draai: npm test */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, kantoorAlsPersoon, maakBetaaldRtgTestaccount } = require('./helper');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=';

function api(base, pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

let srv, base, brand, office, lid, TMP;
let seq = 0;
const startPaspoortServer = () => startServer({ env: {
  SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_ENC_KEY: 'test-encryptiesleutel-1234567890'
} });

// een geverifieerd lid: registreren, paspoort + selfie uploaden, RTG keurt goed
async function nieuwGeverifieerdLid() {
  const u = (Date.now() + (++seq)).toString().slice(-8);
  const reg = await api(base, '/api/auth/register', { name: 'Jamie de Vries', email: 'p' + u + '@x.nl',
    phone: '06' + u, password: 'geheim123', geboortedatum: '1991-03-12', pasApp: 'rtg' });
  assert.equal(reg.status, 200, JSON.stringify(reg.body));
  // Alleen het bestaande abonnement is fixture; identiteit en toestemming gaan echt via de routes.
  maakBetaaldRtgTestaccount(TMP, 'p' + u + '@x.nl');
  const token = reg.body.token;
  const st = await api(base, '/api/state', {}, token);
  const codename = st.body.state.user.codename;
  await api(base, '/api/verify/upload', { image: PNG }, token);
  await api(base, '/api/verify/selfie', { image: PNG }, token);
  // RTG-kantoor keurt goed met gezichtscontrole en nationaliteit
  const pend = await api(base, '/api/office/verifications', {}, office);
  const mij = (pend.body.pending || []).find(p => p.codename === codename) || (pend.body.pending || [])[0];
  await api(base, '/api/office/verify', { userId: mij.id, decision: 'approve', faceMatch: true, nationaliteit: 'Nederlandse' }, office);
  return { token, codename, email: 'p' + u + '@x.nl' };
}

test.before(async () => {
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-paspoort-'));
  srv = await startPaspoortServer();
  base = srv.base;
  const login = await api(base, '/api/supplier/login', { username: 'rahul', password: 'Imran' });
  brand = { token: login.body.token, code: login.body.state.supplier.code };
  office = await kantoorAlsPersoon(base, 'RTG-OFFICE');
  lid = await nieuwGeverifieerdLid();
});
test.after(() => stop(srv && srv.child));

test('1. bevestiging (ja/nee) komt direct terug, zonder naam of foto', async () => {
  const r = await api(base, '/api/supplier/paspoort/vraag', { codenaam: lid.codename, niveau: 'bevestiging', minLeeftijd: 21 }, brand.token);
  assert.equal(r.status, 200);
  assert.equal(r.niveau || r.body.niveau, 'bevestiging');
  const b = r.body.bevestiging;
  assert.equal(b.geverifieerd, true, 'RTG-geverifieerd');
  assert.equal(b.gezichtGecontroleerd, true, 'selfie x paspoort gematcht');
  assert.equal(b.voldoetLeeftijd, true, '34 jaar voldoet aan 21+');
  assert.ok(!('naam' in b) && !('foto' in b), 'geen persoonsgegevens in de bevestiging');
});

test('2. idkaart-verzoek: het lid krijgt het te zien en kan weigeren', async () => {
  const r = await api(base, '/api/supplier/paspoort/vraag', { codenaam: lid.codename, niveau: 'idkaart', reden: 'Leeftijdscontrole aan de deur' }, brand.token);
  assert.equal(r.status, 200);
  assert.ok(r.body.verzoek && r.body.verzoek.status === 'aangevraagd');
  const mijn = await api(base, '/api/paspoort/mijn', {}, lid.token);
  const v = mijn.body.verzoeken.find(x => x.id === r.body.verzoek.id);
  assert.ok(v, 'het verzoek staat in de app van het lid');
  // weigeren
  const w = await api(base, '/api/paspoort/beslis', { id: v.id, akkoord: false }, lid.token);
  assert.equal(w.status, 200);
  // na weigering geen inzage voor de partner
  const bekijk = await api(base, '/api/supplier/paspoort/bekijk', { id: v.id }, brand.token);
  assert.equal(bekijk.status, 403, 'geweigerd verzoek is niet in te zien');
});

test('3. idkaart-verzoek goedgekeurd: de partner ziet de geverifieerde ID-kaart', async () => {
  const r = await api(base, '/api/supplier/paspoort/vraag', { codenaam: lid.codename, niveau: 'idkaart' }, brand.token);
  const id = r.body.verzoek.id;
  const ok = await api(base, '/api/paspoort/beslis', { id, akkoord: true }, lid.token);
  assert.equal(ok.status, 200);
  const bekijk = await api(base, '/api/supplier/paspoort/bekijk', { id }, brand.token);
  assert.equal(bekijk.status, 200);
  const k = bekijk.body.inhoud;
  assert.equal(k.niveau, 'idkaart');
  assert.equal(k.naam, 'Jamie de Vries', 'de geverifieerde naam');
  assert.equal(k.nationaliteit, 'Nederlandse');
  assert.ok(typeof k.leeftijd === 'number' && k.leeftijd >= 30, 'de leeftijd (uit de paspoortdatum) staat erbij');
  assert.ok(k.foto && k.foto.startsWith('data:image/'), 'een pasfoto (selfie) staat erbij');
  assert.ok(!('scan' in k), 'de ruwe scan zit NIET in de ID-kaart');
});

test('4. volledige paspoortscan alleen na aparte goedkeuring', async () => {
  const r = await api(base, '/api/supplier/paspoort/vraag', { codenaam: lid.codename, niveau: 'paspoort' }, brand.token);
  const id = r.body.verzoek.id;
  await api(base, '/api/paspoort/beslis', { id, akkoord: true }, lid.token);
  const bekijk = await api(base, '/api/supplier/paspoort/bekijk', { id }, brand.token);
  assert.equal(bekijk.status, 200);
  assert.equal(bekijk.body.inhoud.niveau, 'paspoort');
  assert.ok(bekijk.body.inhoud.scan && bekijk.body.inhoud.scan.startsWith('data:image/'), 'de scan is zichtbaar');
});

test('5. het lid kan een gegeven goedkeuring weer intrekken', async () => {
  const r = await api(base, '/api/supplier/paspoort/vraag', { codenaam: lid.codename, niveau: 'idkaart' }, brand.token);
  const id = r.body.verzoek.id;
  await api(base, '/api/paspoort/beslis', { id, akkoord: true }, lid.token);
  const trek = await api(base, '/api/paspoort/trek-in', { id }, lid.token);
  assert.equal(trek.status, 200);
  const bekijk = await api(base, '/api/supplier/paspoort/bekijk', { id }, brand.token);
  assert.equal(bekijk.status, 403, 'na intrekken geen inzage meer');
});

test('6. incident: partner eist op, RTG beoordeelt en geeft vrij', async () => {
  const inc = await api(base, '/api/supplier/paspoort/incident', { codenaam: lid.codename, reden: 'Schade op de kamer, gast weigert te betalen.', niveau: 'idkaart' }, brand.token);
  assert.equal(inc.status, 200);
  const incidentId = inc.body.incident.id;
  // RTG-kantoor ziet het open incident
  const lijst = await api(base, '/api/office/incidenten', { alleen: 'open' }, office);
  assert.ok(lijst.body.incidenten.some(i => i.id === incidentId), 'het incident staat op de RTG-lijst');
  // vrijgeven -> er ontstaat een tijdelijke inzage voor de partner
  const besl = await api(base, '/api/office/incident/beslis', { id: incidentId, besluit: 'vrijgeven' }, office);
  assert.equal(besl.status, 200);
  assert.equal(besl.body.incident.status, 'vrijgegeven');
  // de partner vindt de vrijgegeven inzage in zijn overzicht en kan hem openen
  const overzicht = await api(base, '/api/supplier/paspoort/overzicht', {}, brand.token);
  const vrij = overzicht.body.verzoeken.find(v => v.incident && v.status === 'goedgekeurd');
  assert.ok(vrij, 'de vrijgegeven inzage staat klaar voor de partner');
  const bekijk = await api(base, '/api/supplier/paspoort/bekijk', { id: vrij.id }, brand.token);
  assert.equal(bekijk.status, 200);
  assert.equal(bekijk.body.inhoud.naam, 'Jamie de Vries');
});

test('7. incident afwijzen deelt niets', async () => {
  const inc = await api(base, '/api/supplier/paspoort/incident', { codenaam: lid.codename, reden: 'Twijfel over de leeftijd, wil zekerheid.', niveau: 'paspoort' }, brand.token);
  const incidentId = inc.body.incident.id;
  const besl = await api(base, '/api/office/incident/beslis', { id: incidentId, besluit: 'afwijzen' }, office);
  assert.equal(besl.status, 200);
  assert.equal(besl.body.incident.status, 'afgewezen');
});

test('8. een onbekende codenaam levert geen inzage op', async () => {
  const r = await api(base, '/api/supplier/paspoort/vraag', { codenaam: 'Niet Bestaand 99', niveau: 'idkaart' }, brand.token);
  assert.equal(r.status, 404);
});

test('9. het lid ziet zijn eigen verificatiestatus (regie bij het lid)', async () => {
  const mijn = await api(base, '/api/paspoort/mijn', {}, lid.token);
  assert.equal(mijn.status, 200);
  assert.equal(mijn.body.status.geverifieerd, 'verified');
  assert.equal(mijn.body.status.gezichtGecontroleerd, true);
  assert.equal(mijn.body.status.selfieAanwezig, true);
  assert.ok(mijn.body.verzoeken.length >= 1, 'de historie van verzoeken staat er');
});

/* De korte weg naar dezelfde waarheid. /api/verify/status is het antwoord waar
   de app zijn poorten op zet (reserveren mag pas na een echte keuring), en hij
   stond in geen enkele toets -- terwijl hij bij een fout GEEN fout geeft maar
   gewoon iets anders zegt dan het uitgebreide antwoord hierboven. Twee bronnen
   voor dezelfde waarheid horen niet uiteen te lopen (LAT.md regel 4).

   DE MUTATIE: laat de route `req.session.account.verified` vervangen door een
   vaste 'verified', of door `req.session.tier`. De tweede bewering zakt dan bij
   het verse lid. */
test('10. de korte statusroute zegt hetzelfde als het uitgebreide antwoord', async () => {
  const kort = await api(base, '/api/verify/status', {}, lid.token);
  assert.equal(kort.status, 200);
  const lang = await api(base, '/api/paspoort/mijn', {}, lid.token);
  assert.equal(kort.body.status, lang.body.status.geverifieerd,
    'de korte en de lange weg horen dezelfde stand te melden');

  /* En een vers lid is NIET geverifieerd. Zonder deze helft zou een route die
     altijd 'verified' teruggeeft er ook doorheen komen. */
  const u = (Date.now() + (++seq)).toString().slice(-8);
  const vers = await api(base, '/api/auth/register', { name: 'Nog Onbekend', email: 'v' + u + '@x.nl',
    phone: '06' + u, password: 'geheim123', geboortedatum: '1993-06-06', tier: 'rtg', pasApp: 'rtg' });
  const r = await api(base, '/api/verify/status', {}, vers.body.token);
  assert.equal(r.status, 200);
  assert.notEqual(r.body.status, 'verified', 'wie niets heeft ingeleverd, is niet geverifieerd');
});

/* DE MELDING DIE BIJ DIE GOEDKEURING HOORT, en het afvinken ervan.

   Deze toets staat hier omdat de goedkeuring hierboven de melding MAAKT
   (routes/office/verificaties.js roept notify aan). Een losse toets zou een
   melding moeten verzinnen, en dan meet hij de vorm in plaats van de keten.

   Let op wat de melding wel en niet draagt: hij gaat naar de PAS en niet naar
   een persoon, en er staat geen naam in -- alleen "U kunt nu in een tik boeken".
   De mail met de echte naam gaat langs de andere weg. Dat is geen detail: de
   codenaam-scheiding (CLAUDE.md) valt om zodra er een naam in een melding sluipt
   die iedereen op die pas kan lezen.

   DE MUTATIE: laat /api/notifications/read de `read`-vlag niet zetten (of alleen
   op de eerste). De laatste bewering zakt dan. */
test('11. de goedkeuring levert een melding op, en die is af te vinken', async () => {
  const lijst = await api(base, '/api/notifications', {}, lid.token);
  assert.equal(lijst.status, 200);
  const melding = (lijst.body.notifications || []).find(n => n.title === 'Identiteit geverifieerd');
  assert.ok(melding, 'de goedkeuring uit de opzet staat als melding op de pas');
  assert.equal(melding.read, false, 'en hij staat als ongelezen klaar');

  const tekst = JSON.stringify(lijst.body);
  assert.equal(tekst.includes('Jamie'), false,
    'een melding draagt geen echte naam: die reist per mail, niet langs de pas');

  const af = await api(base, '/api/notifications/read', {}, lid.token);
  assert.equal(af.status, 200);
  assert.equal(af.body.ok, true);

  const na = await api(base, '/api/notifications', {}, lid.token);
  assert.equal((na.body.notifications || []).some(n => !n.read), false,
    'na afvinken staat er niets meer ongelezen');
});

/* Als laatste: dezelfde versleutelde opslag opnieuw openen na een nette stop.
   Dit bewijst een herstart, geen stroomstoring. Verse sessies voorkomen dat
   alleen een antwoord uit de oude sessie de ingetrokken toestand bewijst. */
test('het toestemmingsoverzicht sluit alleen eigen paspoortinzage, ook bij retry en na herstart', async () => {
  const ander = await nieuwGeverifieerdLid();
  const vraag = await api(base, '/api/supplier/paspoort/vraag',
    { codenaam: lid.codename, niveau: 'idkaart' }, brand.token);
  assert.equal(vraag.status, 200);
  const id = vraag.body.verzoek.id;
  const intrek = { laag: 'paspoort-inzage', id };
  const heeft = r => r.body.toestemmingen.some(t => t.laag === 'paspoort-inzage' && t.id === id);
  const verzoek = async token => {
    const r = await api(base, '/api/paspoort/mijn', {}, token);
    assert.equal(r.status, 200);
    return r.body.verzoeken.find(v => v.id === id);
  };
  assert.equal((await api(base, '/api/paspoort/beslis', { id, akkoord: true }, lid.token)).status, 200);
  const voor = await api(base, '/api/toestemming', {}, lid.token);
  assert.equal(voor.status, 200);
  assert.deepEqual(voor.body.storingen, []);
  assert.ok(heeft(voor));
  const vreemd = await api(base, '/api/toestemming', {}, ander.token);
  assert.equal(vreemd.status, 200);
  assert.equal(heeft(vreemd), false, 'een ander ziet de toestemming niet');
  assert.equal((await api(base, '/api/toestemming/intrek', { ...intrek, codenaam: lid.codename }, ander.token)).status, 404);
  assert.equal((await api(base, '/api/supplier/paspoort/bekijk', { id }, brand.token)).status, 200,
    'andermans intrekpoging verandert de echte inzage niet');

  assert.equal((await api(base, '/api/toestemming/intrek', intrek, lid.token)).status, 200);
  const ingetrokken = await verzoek(lid.token);
  assert.equal(ingetrokken.status, 'ingetrokken');
  assert.equal(ingetrokken.vervalt, null);
  assert.equal((await api(base, '/api/toestemming/intrek', intrek, lid.token)).status, 409,
    'de bron weigert een tweede intrekking zonder de toestand terug te zetten');
  assert.deepEqual(await verzoek(lid.token), ingetrokken);
  assert.equal((await api(base, '/api/supplier/paspoort/bekijk', { id }, brand.token)).status, 403);
  assert.equal(heeft(await api(base, '/api/toestemming', {}, lid.token)), false);

  const gestopt = srv.child;
  await stopNet(gestopt);
  assert.equal(gestopt.exitCode, 0, 'de server heeft zijn opslag netjes afgesloten');
  srv = await startPaspoortServer();
  base = srv.base;
  const lidLogin = await api(base, '/api/auth/login', { email: lid.email, password: 'geheim123', pasApp: 'rtg' });
  const partnerLogin = await api(base, '/api/supplier/login', { username: 'rahul', password: 'Imran' });
  assert.equal(lidLogin.status, 200, JSON.stringify(lidLogin.body));
  assert.equal(partnerLogin.status, 200, JSON.stringify(partnerLogin.body));
  assert.ok(lidLogin.body.token);
  assert.ok(partnerLogin.body.token);
  lid.token = lidLogin.body.token;
  brand.token = partnerLogin.body.token;
  assert.deepEqual(await verzoek(lid.token), ingetrokken, 'de bron bewaart dezelfde intrekking na herstart');
  const na = await api(base, '/api/toestemming', {}, lid.token);
  assert.equal(na.status, 200);
  assert.deepEqual(na.body.storingen, []);
  assert.equal(heeft(na), false);
  assert.equal((await api(base, '/api/toestemming/intrek', intrek, lid.token)).status, 409);
  assert.equal((await api(base, '/api/supplier/paspoort/bekijk', { id }, brand.token)).status, 403,
    'een verse partnersessie krijgt ook na herstart geen ingetrokken inzage');
});
