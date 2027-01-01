/* RTG Bank: de eigen bank op het RTG Pay-grootboek, met de 3-standen knop van de
   boardroom (partner -> hybride -> eigen). Getest: de leden-bank die pas open gaat
   als de boardroom hem live zet + akkoord (opt-in) die de eerste rekening opent;
   een geldig IBAN; storten dat langs de knop clearet; de vier-ogen-autorisatie op
   het opschalen; de nood-fallback (noodstop en automatisch); sparen met rente; de
   wallet-brug; passen, krediet, incasso, zakelijk en de AI-bankier; en de
   sluitcontrole die na alles nog klopt.
   Draai los: node --test test/bank.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, kantoorKoppelBody, maakBetaaldRtgTestaccount } = require('./helper');
const { vasteDag } = require('./lib/vaste-dag');
/* De salarisrun hieronder rekent op de meegeleverde jaargang 2026; zonder vaste dag zakt hij
   vanaf 1 januari 2027. Zie het besluit in office-payroll-dekking.test.js. */
const VANDAAG = '2026-06-15', NU = Date.parse(VANDAAG + 'T12:00:00Z');
const { kantoorPasskey } = require('./kantoorpasskey');

let srv, base, lid, office;
/* De vier-ogen op het OPSCHALEN vraagt twee ECHTE personen. Vroeger stonden hier
   twee verzonnen namen in de body ('Aïsha' vraagt aan, 'Bram' bevestigt) op een
   en dezelfde gedeelde kantoorcode -- en dat was precies het theater dat de
   securityronde heeft opgeruimd: aanvrager en bevestiger kwamen allebei uit
   req.body.naam, dus een sessie kon beide rollen spelen. Opschalen zit nu achter
   de boardroomdeur en de identiteit komt uit de sessie. Deze twee tokens zijn
   dus geen testdecor maar de kern van wat de knop beschermt. */
let baas, tweede, opNaam, opNaam2, pk, sleutel1, sleutel2;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bank-'));

const api = (pad, body, token) => fetch(base + '/api/' + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
// kantoor-aanroep (/api/office/...): de gewone bankschermen draaien op de
// gedeelde kantoorcode; dat mag, want kijken en beheren is kantoorwerk.
const oapi = (pad, body, nm) => api('office/' + pad, { ...(body || {}), naam: nm || 'boardroom' }, office.token);
/* Maar OPSCHALEN niet. Die vijf routes (draai, modus, operationeel en de twee
   autoriseer-knoppen) zitten achter de boardroomdeur en lezen de identiteit uit
   de sessie. Vandaar een aparte helper met een persoonstoken. */
const bapi = (pad, body, token) => api('office/' + pad, body || {}, token);
/* En er is sinds september 2026 een DERDE deur, tussen die twee in: de zes
   knoppen die geld verplaatsen of een recht verlenen (rekening openen, rood,
   bevriezen, kredietbesluit, salarisrun, incasso) staan achter kluisAuth. Die
   vraagt geen extra recht maar een NAAM -- de gedeelde code komt er niet door.
   Vandaar deze helper met een gewone kantoormedewerker op eigen account. Welke
   route achter welke deur staat is niet hier maar in test/bankdeuren.test.js
   vastgelegd; hier draaien we het werk, daar staat het register. */
const kapi = (pad, body, nm) => api('office/' + pad, { ...(body || {}), naam: nm || 'boardroom' }, opNaam);
/* De twee knoppen die een TWEEDE mens vragen (rood staan, de incassoronde)
   leveren een aanvraag op; een collega tekent hem af. Deze helper loopt die
   ceremonie af, zodat een toets die de BANK meet niet halverwege over de
   ceremonie struikelt -- die heeft zijn eigen toets in
   test/tweedehandtekening.test.js. */
async function metTweedeHand(pad, body) {
  /* Een GELDhandeling vraagt bij beide handtekeningen een passkeyceremonie
     (besluit 25 september 2026, routes/kantoren/bank-passkey.js); rood staan niet. */
  const geld = pad === 'bank/incasso' || pad === 'bank/krediet/besluit';
  const c1 = pad === 'bank/incasso' ? await pk.ceremonie(sleutel1, '/api/office/bank/incasso/opties', body, opNaam) : {};
  const aanvraag = await kapi(pad, { ...body, ...c1 });
  if (!aanvraag.body || !aanvraag.body.needsAuth) return aanvraag;
  const id = aanvraag.body.aanvraag.id;
  const c2 = geld ? await pk.ceremonie(sleutel2, '/api/office/bank/handtekening/opties', { id }, opNaam2) : {};
  return api('office/bank/handtekening/bevestig', { id, ...c2 }, opNaam2);
}

function ibanGeldig(iban) {
  const her = iban.slice(4) + iban.slice(0, 4);
  const num = her.replace(/[A-Z]/g, ch => ch.charCodeAt(0) - 55);
  let rest = 0; for (const dgt of num) rest = (rest * 10 + Number(dgt)) % 97;
  return rest === 1;
}

test.before(async () => {
  srv = await startServer({ env: { ...vasteDag(VANDAAG), SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-BANK-1' } });
  base = srv.base;
  const l = await (await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'rtg' }) })).json();
  const ov = await api('bank/overzicht', {}, l.token);
  lid = { token: l.token };
  assert.equal(ov.status, 200, 'het lid ziet zijn bankoverzicht (ook als de bank nog dicht is)');
  const o = await (await fetch(base + '/api/office/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'KANTOOR-BANK-1' }) })).json();
  office = { token: o.token };
  assert.ok(office.token, 'het kantoor logt in');

  /* En nu twee personen voor de vier-ogen. De eerste is de eigenaar: hij logt in
     op zijn EIGEN account en stapt daarmee de backoffice in, dus zijn sessie
     draagt een identiteit (user-N) in plaats van een gedeelde code. */
  const eig = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' }) })).json();
  assert.ok(eig.token, 'de eigenaar logt in op zijn eigen account');
  baas = (await api('account/start', { rol: 'kantoor' }, eig.token)).body.token;
  assert.ok(baas, 'en staat met dat account in de backoffice');

  /* De tweede is een ander mens: een gewoon lid dat van de eigenaar
     boardroom-toegang krijgt. Dat is de enige manier om aan een tweede
     identiteit te komen -- en dat is precies de bedoeling van de deur. */
  const u = Date.now().toString().slice(-8);
  const reg = await (await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Tweede Paar Ogen', email: 'ogen' + u + '@x.nl', phone: '06' + u,
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' }) })).json();
  assert.ok(reg.token, 'het tweede lid is geregistreerd');
  const cn = (await api('state', {}, reg.token)).body.state.user.codename;
  const geef = await bapi('boardroom/toegang/geef', { codenaam: cn }, baas);
  assert.equal(geef.status, 200, 'de eigenaar geeft boardroom-toegang: ' + JSON.stringify(geef.body).slice(0, 140));
  const kop = await api('account/koppel', await kantoorKoppelBody(base, reg.token), reg.token);
  assert.equal(kop.status, 200, 'het tweede lid koppelt de kantoorrol: ' + JSON.stringify(kop.body).slice(0, 140));
  tweede = (await api('account/start', { rol: 'kantoor' }, reg.token)).body.token;
  assert.ok(tweede, 'en staat als tweede persoon in de backoffice');

  /* EN EEN GEWONE KANTOORMEDEWERKER OP NAAM, voor de zes knoppen achter de
     kluisdeur. Met opzet zonder boardroom-toegang: die zes vragen een NAAM en
     geen extra recht, dus als deze medewerker er niet door komt is de deur te
     streng afgesteld -- en dat is even fout als te ruim. */
  const w = (Date.now() + 7919).toString().slice(-8);
  const med = await (await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bankmedewerker', email: 'med' + w + '@x.nl', phone: '06' + w,
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' }) })).json();
  assert.ok(med.token, 'de kantoormedewerker heeft een eigen account');
  const kop2 = await api('account/koppel', await kantoorKoppelBody(base, med.token), med.token);
  assert.equal(kop2.status, 200, 'de medewerker koppelt de kantoorrol: ' + JSON.stringify(kop2.body).slice(0, 140));
  opNaam = (await api('account/start', { rol: 'kantoor' }, med.token)).body.token;
  assert.ok(opNaam, 'en staat op naam in de backoffice');

  /* EN EEN TWEEDE, want twee van de bankknoppen vragen sinds 9 september een
     tweede mens (kern/kantoor/tweedehandtekening.js). Een toets die er maar een
     heeft, kan de ceremonie niet aflopen -- en zou hem dus moeten omzeilen. */
  const w2 = (Date.now() + 15838).toString().slice(-8);
  const med2 = await (await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bankmedewerker twee', email: 'med2' + w2 + '@x.nl', phone: '06' + w2,
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' }) })).json();
  assert.ok(med2.token, 'de tweede kantoormedewerker heeft een eigen account');
  const kop3 = await api('account/koppel', await kantoorKoppelBody(base, med2.token), med2.token);
  assert.equal(kop3.status, 200, 'de tweede medewerker koppelt de kantoorrol: ' + JSON.stringify(kop3.body).slice(0, 140));
  opNaam2 = (await api('account/start', { rol: 'kantoor' }, med2.token)).body.token;
  assert.ok(opNaam2, 'en staat ook op naam in de backoffice');
  pk = kantoorPasskey(base);
  sleutel1 = await pk.zet(med.token, 'geheim123');
  sleutel2 = await pk.zet(med2.token, 'geheim123');

  /* DE VERGUNNING VASTLEGGEN, en dat is sinds de bevoegdheidslaag geen decor.
     Wat RTG zelf mag hangt niet aan de drie-standen-knop maar aan wat er is
     vastgelegd (kern/bevoegdheid.js): zonder vergunning clearen de eigen rails
     niet en is krediet uit eigen boek dicht. Deze opstelling doet alsof RTG de
     vergunning heeft, zodat de rest van dit bestand de BANK toetst en niet de
     grendel. De grendel zelf heeft zijn eigen toets verderop, die hem weghaalt
     en terugzet. */
  const verg = await bapi('bank/vergunning', { soort: 'bank', nummer: 'NL-TOETS-1',
    entiteit: 'RTG Bank N.V.', landen: ['NL'] }, baas);
  assert.equal(verg.status, 200, 'de vergunning is vastgelegd: ' + JSON.stringify(verg.body).slice(0, 140));
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

// zet de bank in de eigen-stand via de vier-ogen-flow (aanvraag + bevestiging)
async function naarEigen() {
  let r = await bapi('bank/draai', {}, baas);              // partner -> (auth) hybride
  if (r.body.needsAuth) await bapi('bank/autoriseer/bevestig', { id: r.body.autorisatie.id }, tweede);
  r = await bapi('bank/draai', {}, baas);                  // hybride -> (auth) eigen
  if (r.body.needsAuth) await bapi('bank/autoriseer/bevestig', { id: r.body.autorisatie.id }, tweede);
}
async function naarPartner() { await bapi('bank/modus', { modus: 'partner' }, baas); } // afschalen mag direct

test('leden-bank: dicht tot de boardroom hem live zet; akkoord (opt-in) opent de eerste rekening', async () => {
  const dicht = await api('bank/overzicht', {}, lid.token);
  assert.equal(dicht.body.online, false, 'zolang de bank dicht is: online=false');
  assert.equal((await api('bank/rekening/open', { soort: 'betaal' }, lid.token)).status, 403, 'acties zijn geweigerd zolang de bank dicht is');
  assert.equal((await oapi('bank/leden', { aan: true }, 'RTG')).body.ledenAan, true, 'de boardroom zet de leden-bank live');
  const akk = await api('bank/akkoord', {}, lid.token);
  assert.equal(akk.status, 200);
  assert.ok(/^NL\d{2}RTGB\d{10}$/.test(akk.body.rekening.iban), 'akkoord opent meteen een betaalrekening');
  const ov = await api('bank/overzicht', {}, lid.token);
  assert.equal(ov.body.online, true); assert.equal(ov.body.akkoord, true);
  assert.ok(ov.body.rekeningen.length >= 1, 'de rekening staat in het overzicht');
});

test('een rekening openen levert een geldig IBAN; storten clearet in partner-stand via de kaart', async () => {
  const open = await api('bank/rekening/open', { soort: 'betaal', naam: 'Dagelijks' }, lid.token);
  assert.equal(open.status, 200);
  const iban = open.body.rekening.iban;
  assert.ok(/^NL\d{2}RTGB\d{10}$/.test(iban) && ibanGeldig(iban), 'geldig IBAN (mod-97, RTG-bankcode)');
  const stort = await api('bank/storten', { iban, centen: 5000, idem: 's1' }, lid.token);
  assert.equal(stort.body.via, 'kaart', 'in partner-stand loopt storten via de kaart-naad');
  assert.equal(stort.body.saldoCenten, 5000);
  assert.equal((await api('bank/storten', { iban, centen: 5000, idem: 's1' }, lid.token)).body.herhaald, true, 'dubbeltik boekt niet dubbel');
  lid.iban = iban;
});

test('de knop schakelt via VIER OGEN op het opschalen; afschalen mag direct', async () => {
  /* De gedeelde kantoorcode komt er niet eens in: die is geen persoon, en met
     een aanvrager zonder identiteit is vier ogen een woord en geen regel. */
  assert.equal((await oapi('bank/draai', {}, 'Aïsha')).status, 403, 'de gedeelde code schaalt niets op');

  const aanvraag = await bapi('bank/draai', {}, baas);
  assert.equal(aanvraag.body.needsAuth, true, 'opschalen wacht op een tweede persoon');
  const id = aanvraag.body.autorisatie.id;
  assert.equal((await bapi('bank/autoriseer/bevestig', { id }, baas)).status, 403, 'dezelfde persoon mag niet bevestigen');
  const bevest = await bapi('bank/autoriseer/bevestig', { id }, tweede);
  assert.equal(bevest.body.operationeel, true);
  assert.equal(bevest.body.modus, 'hybride', 'na bevestiging staat de knop een slag verder');
  await naarEigen(); // door naar eigen
  const stort = await api('bank/storten', { iban: lid.iban, centen: 10000, idem: 's2' }, lid.token);
  assert.equal(stort.body.via, 'eigen', 'in de eigen-stand emitteert de bank zelf');
  assert.equal((await bapi('bank/modus', { modus: 'partner' }, baas)).body.modus, 'partner', 'terug naar partner mag direct (afschalen)');
});

test('nood-fallback: noodstop laat alles weer via de kaart clearen; drie mislukkingen tript automatisch', async () => {
  await naarEigen();
  assert.equal((await oapi('bank/nood', { reden: 'test' }, 'RTG')).body.nood.actief, true, 'noodstop gezet');
  const iban = (await api('bank/rekening/open', { soort: 'betaal' }, lid.token)).body.rekening.iban;
  const stort = await api('bank/storten', { iban, centen: 4000, idem: 'n1' }, lid.token);
  assert.equal(stort.body.via, 'kaart', 'in nood clearet zelfs de eigen-stand via de kaart-rails');
  assert.equal((await oapi('bank/herstel', {}, 'RTG')).body.nood.actief, false, 'herstel wist de nood');
  // automatisch: drie mislukte clearings melden -> nood
  await oapi('bank/mislukking', {}, 'monitor'); await oapi('bank/mislukking', {}, 'monitor');
  const derde = await oapi('bank/mislukking', {}, 'monitor');
  assert.equal(derde.body.nood, true, 'na drie mislukkingen staat de bank automatisch in nood');
  await oapi('bank/herstel', {}, 'RTG');
  await naarPartner();
});

/* Een vers lid met een eigen rekening en saldo. De toetsen bovenaan werken op
   een gedeeld `lid` en lopen daar tegen het maximumaantal rekeningen aan; wie
   een schone stand nodig heeft, hoort er zelf een te maken in plaats van op de
   opruimstand van een andere toets te leunen. */
let versTeller = 0;
async function versLid(centen) {
  /* Een ECHTE registratie en niet /api/login: die demo-inlog geeft steeds
     dezelfde codenaam terug, dus het "verse" lid zou hetzelfde lid zijn -- met
     dezelfde volle rekeninglijst. Dat kostte een ronde om te zien. */
  const u = Date.now().toString().slice(-8) + (++versTeller);
  const reg = await (await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Dubbeltik ' + versTeller, email: 'dt' + u + '@x.nl', phone: '06' + u,
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' }) })).json();
  assert.ok(reg.token, 'het verse lid is geregistreerd');
  maakBetaaldRtgTestaccount(TMP, 'dt' + u + '@x.nl');
  const akk = await api('bank/akkoord', {}, reg.token);
  assert.equal(akk.status, 200, 'akkoord opent de eerste rekening');
  assert.ok(akk.body.rekening, 'en die rekening is er ook echt: ' + JSON.stringify(akk.body).slice(0, 140));
  const iban = akk.body.rekening.iban;
  if (centen) assert.equal((await api('bank/storten', { iban, centen, idem: 'vers' + iban }, reg.token)).status, 200);
  return { token: reg.token, iban };
}

async function nieuweRekening(soort, centen) {
  const iban = (await api('bank/rekening/open', { soort }, lid.token)).body.rekening.iban;
  if (centen) await api('bank/storten', { iban, centen, idem: 'f' + iban }, lid.token);
  return iban;
}

test('sparen met rente: 1,5% per jaar wordt als echte boeking bijgeschreven', async () => {
  const spaar = await nieuweRekening('spaar', 100000);
  const ronde = await oapi('bank/rente', { dagen: 365 }, 'RTG');
  assert.equal(ronde.body.bijgeschrevenCenten, 1500, '1,5% van 1000 euro = 15 euro');
  assert.equal((await api('bank/rekening', { iban: spaar }, lid.token)).body.rekening.saldoCenten, 101500);
});

/* DE BRUG IS EENRICHTINGSVERKEER SINDS 20 AUGUSTUS 2026, en deze toets is
   omgedraaid. Hij deed hiervoor precies het omgekeerde: wallet -> bank met een
   verwachte 200. Dat was toen waar, en het is nu een besluit dat het niet meer
   mag: kern/bevoegdheid/lijst.js staat walletsaldo toe op grond van een BESLUIT
   waarvan de tweede voorwaarde is dat het saldo niet wordt uitbetaald aan het
   lid. Zolang de leden-bank uitstond was dat een belofte; met de bank live
   liep de keten wallet -> bank -> SEPA gewoon naar buiten.

   MUTATIE GEZIEN ZAKKEN: de weigering in kern/bank/walletbrug.js vervangen door
   de oude implementatie; deze toets zakte op "van de wallet naar de bank kan
   niet meer". Teruggedraaid, daarna groen. */
test('de brug met RTG Pay is eenrichtingsverkeer: bank -> wallet mag, andersom niet', async () => {
  await api('pay/oplaad', { centen: 3000, idem: 'w1' }, lid.token);
  const dicht = await api('bank/van-wallet', { idem: 'proef-' + Math.random(), iban: lid.iban, centen: 2000 }, lid.token);
  assert.equal(dicht.status, 409, 'van de wallet naar de bank kan niet meer');
  assert.match(dicht.body.error, /binnen RTG/i, 'en het lid leest waarom: ' + JSON.stringify(dicht.body).slice(0, 160));

  /* De andere kant hoort juist WEL te werken -- anders bewijst de toets alleen
     dat de brug stuk is (LAT.md regel 9). */
  const open = await api('bank/naar-wallet', { idem: 'proef-' + Math.random(), iban: lid.iban, centen: 2000 }, lid.token);
  assert.equal(open.status, 200, 'van de bank naar de wallet mag gewoon: ' + JSON.stringify(open.body).slice(0, 160));
  assert.equal((await oapi('bank/gezond', {}, 'RTG')).body.sluit.klopt, true, 'de som van alle bank-saldi is nul');
});

test('interne overboeking + het kantoor ziet de bank met de nieuwe regie-velden', async () => {
  const naar = await nieuweRekening('zakelijk', 0);
  assert.equal((await api('bank/overboek', { idem: 'proef-' + Math.random(), vanIban: lid.iban, naarIban: naar, centen: 3000 }, lid.token)).status, 200);
  const o = await oapi('bank', {}, 'RTG');
  assert.equal(o.body.regie.modi.length, 3);
  assert.equal(o.body.regie.ledenAan, true, 'de leden-bank staat live in het bord');
  assert.equal(o.body.gezondheid.sluit.klopt, true);
  assert.equal((await fetch(base + '/api/office/bank', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401, 'zonder inlog dicht');
});

test('passen: uitgeven, betalen binnen de daglimiet, en bevriezen blokkeert', async () => {
  const iban = await nieuweRekening('betaal', 50000);
  const pas = (await api('bank/pas/uitgeven', { iban, soort: 'debit' }, lid.token)).body.pas;
  assert.ok(/•••• •••• •••• \d{4}/.test(pas.nummer), 'de pas toont alleen gemaskeerd');
  assert.equal((await api('bank/pas/betaal', { idem: 'proef-' + Math.random(), id: pas.id, centen: 3000 }, lid.token)).body.saldoCenten, 47000);
  await api('bank/pas/limiet', { id: pas.id, euro: 10 }, lid.token);
  assert.equal((await api('bank/pas/betaal', { idem: 'proef-' + Math.random(), id: pas.id, centen: 2000 }, lid.token)).status, 429, 'boven de daglimiet weigert de pas');
  await api('bank/pas/bevries', { id: pas.id, aan: true }, lid.token);
  assert.equal((await api('bank/pas/betaal', { idem: 'proef-' + Math.random(), id: pas.id, centen: 100 }, lid.token)).status, 423, 'een bevroren pas betaalt niet');
});

test('krediet: het lid vraagt aan, het kantoor keurt goed en stort, het lid lost af', async () => {
  const iban = await nieuweRekening('betaal', 0);
  const id = (await api('bank/krediet/aanvraag', { iban, euro: 5000, looptijdMnd: 24 }, lid.token)).body.krediet.id;
  assert.ok((await oapi('bank/krediet', {}, 'RTG')).body.aanvragen.some(k => k.id === id), 'de aanvraag staat op het kantoorbord');
  const eerste = await kapi('bank/krediet/besluit', { id, akkoord: true });
  assert.equal(eerste.body.needsAuth, true, 'een medewerker alleen keurt niets goed');
  assert.equal((await kapi('bank/krediet/besluit', { id, akkoord: true })).status, 409, 'er staat er al een te wachten');
  const hid = eerste.body.aanvraag.id;
  const teken = async (sleutel, token) => api('office/bank/handtekening/bevestig',
    { id: hid, ...(await pk.ceremonie(sleutel, '/api/office/bank/handtekening/opties', { id: hid }, token)) }, token);
  assert.equal((await teken(sleutel1, opNaam)).status, 403, 'de aanvrager is niet zijn eigen tweede mens');
  assert.equal((await api('office/bank/handtekening/bevestig', { id: hid }, opNaam2)).status, 401, 'zonder passkey beweegt er geen geld');
  assert.equal((await api('bank/rekening', { iban }, lid.token)).body.rekening.saldoCenten, 0, 'er is nog niets gestort');
  assert.equal((await teken(sleutel2, opNaam2)).body.krediet.status, 'goedgekeurd');
  // afwijzen beweegt geen geld en mag een medewerker alleen
  const nee = (await api('bank/krediet/aanvraag', { iban, euro: 200, looptijdMnd: 3 }, lid.token)).body.krediet.id;
  assert.equal((await kapi('bank/krediet/besluit', { id: nee, akkoord: false })).body.krediet.status, 'afgewezen');
  assert.equal((await kapi('bank/krediet/besluit', { id: nee, akkoord: true })).status, 409, 'een nee wordt geen ja');
  assert.equal((await api('bank/rekening', { iban }, lid.token)).body.rekening.saldoCenten, 500000, 'de hoofdsom staat op de rekening');
  assert.equal((await api('bank/krediet/aflossing', { id, centen: 100000, idem: 'af-100000' }, lid.token)).body.krediet.restCenten, 400000);
  // niet te storten is niet aan te vragen, en hoofdsom en rente gaan samen of niet
  assert.equal((await api('bank/krediet/aanvraag', { iban, euro: 1000001, looptijdMnd: 24 }, lid.token)).status, 400);
  const rek = async () => (await api('bank/rekening', { iban }, lid.token)).body.rekening;
  const begin = await rek();
  assert.equal((await api('bank/overboek', { idem: 'proef-' + Math.random(), vanIban: iban, naarIban: lid.iban, centen: begin.saldoCenten + begin.roodLimiet - 80000 }, lid.token)).status, 200);
  const voor = (await rek()).saldoCenten;
  assert.equal((await api('bank/krediet/aflossing', { id, centen: 90000, idem: 'af-90000' }, lid.token)).status, 402);
  assert.equal((await rek()).saldoCenten, voor, 'er is niets half geboekt');
  const af = await api('bank/krediet/aflossing', { id, centen: 60000, idem: 'af-60000' }, lid.token);
  const nogEens = await api('bank/krediet/aflossing', { id, centen: 60000, idem: 'af-60000' }, lid.token);
  assert.equal(nogEens.body.herhaald, true, 'een herhaling na een haperende lijn lost niet twee keer af');
  assert.equal((await api('bank/krediet/aflossing', { id, centen: 60000 }, lid.token)).status, 400, 'zonder sleutel geen geld');
  assert.equal(af.body.rentebetaaldCenten, 0, 'op de dag van storten is er nog geen rente (zie bank-kredietrente.test.js)');
  assert.equal((await rek()).saldoCenten, voor - 60000);
});

test('terugkerende betaling + incassoronde, en een zakelijke bulkbetaling', async () => {
  const van = await nieuweRekening('betaal', 60000);
  const naar = await nieuweRekening('spaar', 0);
  await api('bank/terugkerend/zet', { idem: 'proef-' + Math.random(), vanIban: van, naarIban: naar, centen: 10000, interval: 'maand', oms: 'Sparen' }, lid.token);
  const inc = await metTweedeHand('bank/incasso', { tot: NU + 35 * 86400000 });
  assert.ok(inc.body.uitgevoerd >= 1, 'de incassoronde voert de vaste betaling uit: ' + JSON.stringify(inc.body).slice(0, 160));
  const a = await nieuweRekening('betaal', 0), b = await nieuweRekening('betaal', 0);
  const bulk = await api('bank/bulk', { idem: 'proef-' + Math.random(), vanIban: van, posten: [{ naarIban: a, centen: 5000 }, { naarIban: b, centen: 8000 }] }, lid.token);
  assert.equal(bulk.body.geboekt, 2, 'beide posten in één opdracht geboekt');
});

test('de AI-bankier geeft advies over de eigen rekeningen (adviseert, beslist niet)', async () => {
  const adv = await api('bank/advies', { vraag: 'Hoe kan ik beter sparen?' }, lid.token);
  assert.equal(adv.status, 200);
  assert.ok(Array.isArray(adv.body.tips) && adv.body.tips.length >= 1 && adv.body.antwoord.length > 0);
});

test('Pay draait op de eigen bank: een saldotekort in de wallet komt van de betaalrekening', async () => {
  await nieuweRekening('betaal', 20000); // ruim dekking op de bank
  const voor = (await api('bank/overzicht', {}, lid.token)).body.totaalCenten;
  const wallet = (await api('pay/overzicht', {}, lid.token)).body.saldo || 0;
  // een uitgave groter dan het walletsaldo dwingt autolaad af; het tekort (3000)
  // hoort exact van de eigen bank te komen, niet afgerond via de kaart-naad
  const bedrag = wallet + 3000;
  const l2 = await (await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'lifestyle' }) })).json();
  const ontvanger = (await api('pay/overzicht', {}, l2.token)).body.codenaam;
  const r = await api('pay/stuur', { aan: ontvanger, centen: bedrag, idem: 'bankdek1' }, lid.token);
  assert.equal(r.status, 200, 'de betaling slaagt met autolaad');
  assert.equal(r.body.bijgeladen, 3000, 'exact het tekort bijgeladen (de kaart-naad rondt af, de bank niet)');
  const na = (await api('bank/overzicht', {}, lid.token)).body.totaalCenten;
  assert.equal(voor - na, 3000, 'het tekort kwam van de eigen bankrekeningen (eigen rails)');
});

test('Rahul-drempel: bankpaden die geld bewegen komen eerst terug als voorstel (428)', async () => {
  const doe = await api('member/doe', { pad: '/api/bank/overboek', body: { vanIban: lid.iban, naarIban: lid.iban, centen: 100 } }, lid.token);
  assert.equal(doe.status, 428, 'een bank-geldpad komt eerst terug als voorstel');
  assert.equal(doe.body.bevestigNodig, true, 'geen directe uitvoering: eerst bevestigen');
});

test('RTFoundation: in de eigen-stand gaat de 30%-afdracht door het eigen grootboek', async () => {
  await naarPartner();
  await naarEigen();
  // een business-lid betaalt zijn open maandbijdrage
  const l = await (await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'business' }) })).json();
  const st = (await api('state', {}, l.token)).body.state;
  const abo = (st.invoices || []).find(i => /maandbijdrage|lidmaatschap|jaarbijdrage/i.test(i.desc || '') && i.status === 'open');
  assert.ok(abo, 'er staat een open abonnementsfactuur klaar');
  const voor = (await oapi('bank/gezond', {}, 'RTG')).body.foundationCenten || 0;
  const betaald = await api('pay', { invoiceId: abo.id }, l.token);
  assert.equal(betaald.status, 200);
  // de afdracht staat nu als echte boeking op de foundation-tegenrekening
  const g = (await oapi('bank/gezond', {}, 'RTG')).body;
  assert.equal(g.foundationCenten - voor, Math.round(betaald.body.foundation * 100), 'exact het teruggemelde foundation-deel, via het eigen grootboek');
  assert.equal(g.sluit.klopt, true, 'de sluitcontrole blijft kloppen');
  await naarPartner();
});

let noraIban = null; // ook gebruikt door de CSV-test (eigendomscontrole)
test('salarisrun uit de klokuren: het voorstel matcht op de lid-koppeling en de run betaalt uit', async () => {
  // Nora Prins (personeel bij Sal de Mar, gekoppeld aan een RTG-account) geeft
  // akkoord en krijgt haar eigen betaalrekening
  const nl = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'nora@rtg.example', password: 'werk' }) })).json();
  assert.ok(nl.token, 'Nora logt in met haar RTG-account');
  await api('bank/akkoord', {}, nl.token);
  const nOv = await api('bank/overzicht', {}, nl.token);
  noraIban = (nOv.body.rekeningen.find(r => r.soort === 'betaal') || {}).iban;
  assert.ok(noraIban, 'Nora heeft een betaalrekening');

  // de manager boekt klokcorrecties: Nora en Mateo werkten allebei 2 uur deze
  // maand (vergeten te klokken); bij een maandgrens klemt de test naar de
  // lopende UTC-periode. API-datums zijn ISO/UTC; een lokale maandstart kon in
  // de eerste Amsterdamse uren nog september zijn terwijl de loonrun oktober
  // opende, waardoor een correcte salarisrun alleen onder belasting rood werd.
  const roster = await api('supplier/roster', { code: 'KIKUNOI' });
  const mateo = roster.body.staff.find(x => x.role === 'manager');
  const nora = roster.body.staff.find(x => x.name === 'Nora Prins');
  const mgr = (await api('supplier/login', { code: 'KIKUNOI', staffId: mateo.id, pin: '1234' })).body.token;
  const nu = new Date(NU);
  let inAt = new Date(nu.getTime() - 3 * 3600000);
  const maandStart = new Date(Date.UTC(nu.getUTCFullYear(), nu.getUTCMonth(), 1, 0, 1));
  if (inAt < maandStart) inAt = maandStart;
  const uitAt = new Date(inAt.getTime() + 2 * 3600000);
  const c1 = await api('staff/klok/correctie', { staffId: nora.id, in: inAt.toISOString(), uit: uitAt.toISOString() }, mgr);
  assert.equal(c1.status, 200, 'de manager boekt een klokcorrectie');
  await api('staff/klok/correctie', { staffId: mateo.id, in: inAt.toISOString(), uit: uitAt.toISOString() }, mgr);
  // een gewone medewerker mag dat niet
  const staf = (await api('supplier/login', { code: 'KIKUNOI', staffId: nora.id, pin: '5678' })).body.token;
  assert.ok((await api('staff/klok/correctie', { staffId: nora.id, in: inAt.toISOString(), uit: uitAt.toISOString() }, staf)).status >= 400, 'de klokcorrectie is manager-only');

  /* HET VOORSTEL IS EEN RAMING EN GEEN BETAALOPDRACHT. Dat onderscheid is de
     kern van deze toets. De bedragen hier zijn BRUTO (uren x uurloon): geen
     loonheffing ingehouden, geen loonstrook, geen vier ogen, geen aangifte.
     Precies die posten werden uitbetaald, terwijl kern/payroll ondertussen een
     netto betaalbestand maakte dat niemand uitbetaalde. */
  const v = await oapi('bank/salaris/voorstel', { zaak: 'KIKUNOI' }, 'RTG');
  assert.equal(v.status, 200);
  const rNora = v.body.regels.find(r => r.naam === 'Nora Prins');
  assert.ok(rNora, 'Nora staat in de raming');
  assert.equal(rNora.iban, noraIban, 'gematcht op haar eigen betaalrekening (lid-koppeling)');
  assert.ok(rNora.uren >= 2, 'de gecorrigeerde uren tellen mee');
  assert.equal(rNora.brutoCenten, Math.round(rNora.uren * v.body.uurloon * 100), 'bruto = uren x het uurloon van de zaak');
  assert.ok(v.body.zonderRekening.some(z => z.naam === mateo.name), 'wie geen lid-koppeling heeft staat eerlijk in het niet-uitbetaalbare lijstje');
  assert.equal(v.body.uitbetaalbaar, false, 'en de raming zegt zelf dat hij niet uit te betalen is');
  assert.equal(v.body.posten, undefined, 'er staat geen kant-en-klare postenlijst meer in: die was de verleiding');

  // de rekening waarvandaan betaald wordt (een vers lid; de rtg-persona zit
  // hierboven al aan zijn rekeningen-plafond)
  const l2 = await (await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'lifestyle' }) })).json();
  const cn = (await api('pay/overzicht', {}, l2.token)).body.codenaam;
  const zak = await kapi('bank/rekening/open', { codenaam: cn, soort: 'zakelijk', idem: 'salaris-bronrekening' }, 'RTG');
  const zakIban = zak.body.rekening.iban;
  await api('bank/storten', { iban: zakIban, centen: 100000, idem: 'sal-dek' }, l2.token);

  // ZONDER LOONRUN GEBEURT ER NIETS. Dit was de knop die bruto uitbetaalde.
  const zonder = await kapi('bank/salaris/run', { zaak: 'KIKUNOI', vanIban: zakIban }, 'RTG');
  assert.equal(zonder.status, 400, 'uitbetalen zonder loonrun wordt geweigerd');
  assert.match(zonder.body.error, /loonrun/i);
  assert.match(zonder.body.error, /bruto/i, 'en de weigering zegt waarom dat gevaarlijk was');

  /* DE ECHTE WEG: uren -> loonrun -> twee handtekeningen -> definitief ->
     bankbatch. De regels moeten aangemerkt zijn (iemand zegt "deze tarieven
     kloppen"), anders mag er geen definitieve run op. */
  const pak = await oapi('payroll/regels', { land: 'NL' }, 'RTG');
  // het pakket van de vaste dag: de loonrun hieronder draait over die maand
  const versie = ((pak.body.pakketten || []).find(p => p.geldigVan <= VANDAAG && p.geldigTot >= VANDAAG) || {}).versie;
  assert.ok(versie, 'er is een meegeleverde jaargang: ' + JSON.stringify(pak.body).slice(0, 160));
  /* AANMERKEN IS EEN UITSPRAAK EN GEEN VINKJE. De meegeleverde jaargang meldt
     zelf dat de cijfers niet tegen het Handboek zijn gelegd; hem zomaar
     aanmerken kan daarom niet meer. Deze toets doet het uitdrukkelijk, en dat
     is precies wat een echte installatie ook moet doen -- of, beter, een
     gecontroleerde jaargang laden. */
  const zomaar = await bapi('payroll/regels/keur', { land: 'NL', versie }, baas);
  assert.equal(zomaar.status, 409, 'een pakket dat zichzelf ongecontroleerd noemt gaat niet zomaar aan');
  assert.match(zomaar.body.waarschuwing, /Handboek Loonheffingen/, 'en de reden komt uit het pakket zelf');
  assert.equal((await bapi('payroll/regels/keur', { land: 'NL', versie, ondanks: true }, baas)).status, 400,
    'ook uitdrukkelijk niet zonder reden');
  const keur = await bapi('payroll/regels/keur', { land: 'NL', versie, ondanks: true,
    reden: 'Toetsopstelling: demo-tabellen, geen echte loonstroken' }, baas);
  assert.equal(keur.status, 200, 'met reden mag het: ' + JSON.stringify(keur.body).slice(0, 140));
  assert.equal(keur.body.opDemoTabellen, true, 'en het pakket draagt dat het demo-tabellen zijn');

  /* HET LAND VAN DE ZAAK BEPAALT DE LOONREGELS, en Sal de Mar staat in Ibiza:
     supplierdefaults zet die op ES. Er is alleen een Nederlandse jaargang
     meegeleverd, dus zonder deze regel kan deze zaak geen definitieve loonrun
     draaien -- en dat is geen toetsprobleem maar het gedrag zelf: wie de regels
     van een land niet heeft geladen, hoort daar geen loon te draaien. Zie
     TAKEN.md 4.25. */
  assert.equal((await api('supplier/settings', { land: 'NL' }, mgr)).status, 200, 'de zaak staat op NL');

  /* EEN LOONRUN BEGINT BIJ HET CONTRACT EN NIET BIJ DE KLOK. Zonder contract
     staat er wel een naam in de run maar geen loon, en dan is netto nul --
     precies wat kern/payroll/controles.js als "loon zonder contract" meet. Het
     bruto-voorstel van de bank had dat niet nodig, en dat is ook meteen het
     verschil: dat rekende met een uurloon van de ZAAK in plaats van met het
     contract van de PERSOON. */
  const contract = await oapi('payroll/contract', { code: 'KIKUNOI', staffId: nora.id,
    vanaf: '2026-01-01', soort: 'oproep', betaling: 'maand', uurloonCenten: 1800, urenPerWeek: 12, functie: 'Bediening' }, 'RTG');
  assert.equal(contract.status, 200, 'Nora heeft een contract: ' + JSON.stringify(contract.body).slice(0, 160));

  const periode = VANDAAG.slice(0, 7);
  const open = await oapi('payroll/run/open', { code: 'KIKUNOI', periode }, 'RTG');
  assert.equal(open.status, 200, 'de loonrun opent op dezelfde geklokte uren: ' + JSON.stringify(open.body).slice(0, 200));
  const runId = open.body.run.id;

  // vier ogen: de manager tekent aan de zaakkant, de administrateur bij het kantoor
  const mKeur = await api('supplier/payroll/keur', { runId }, mgr);
  assert.equal(mKeur.status, 200, 'de manager tekent: ' + JSON.stringify(mKeur.body).slice(0, 140));
  const aKeur = await bapi('payroll/run/keur', { runId }, baas);
  assert.equal(aKeur.status, 200, 'de administrateur tekent: ' + JSON.stringify(aKeur.body).slice(0, 140));
  const def = await bapi('payroll/run/definitief', { runId }, tweede);
  assert.equal(def.status, 200, 'de run is definitief: ' + JSON.stringify(def.body).slice(0, 200));

  const run = (await oapi('payroll/run/een', { runId }, 'RTG')).body.run;
  assert.equal(run.opDemoTabellen, true, 'de run draagt waarop hij berust, tot na definitief');
  const netto = run.stroken.reduce((s, x) => s + Math.max(0, x.strook.nettoCenten), 0);
  const brutoRun = run.stroken.reduce((s, x) => s + (x.strook.brutoCenten || 0), 0);
  assert.ok(netto > 0 && netto < brutoRun, 'netto is minder dan bruto -- er wordt echt ingehouden: ' + netto + ' van ' + brutoRun);

  const run2 = await kapi('bank/salaris/run', { runId, vanIban: zakIban }, 'RTG');
  assert.equal(run2.status, 200, 'de bankbatch draait op de loonrun: ' + JSON.stringify(run2.body).slice(0, 200));
  assert.equal(run2.body.runId, runId, 'en het antwoord wijst naar de run waaruit hij komt');

  /* HET BEDRAG IS HET NETTO VAN DE RUN, en dat is het hele punt: er gaat niet
     meer het brutoloon de deur uit. Alleen wie een gekoppelde betaalrekening
     heeft wordt betaald, dus tellen we die kant precies na. */
  const betaald = run.stroken
    .filter(x => x.strook.nettoCenten > 0 && x.staffId === nora.id)
    .reduce((s, x) => s + x.strook.nettoCenten, 0);
  assert.equal(run2.body.totaalCenten, betaald, 'uitbetaald = het netto van wie een rekening heeft');
  assert.ok(run2.body.totaalCenten < v.body.brutoCenten, 'en dus minder dan de bruto raming van het voorstel');

  const af = await api('bank/afschrift', { iban: noraIban }, nl.token);
  assert.ok(af.body.regels.some(r => r.soort === 'salaris' && !r.af), 'het salaris staat als bijschrijving op Nora’s afschrift');
});

test('afschrift-export: het lid downloadt zijn eigen rekening als CSV; andermans rekening blijft dicht', async () => {
  // POST met het token in de Authorization-header: nooit een token in een URL
  const csv = (iban, token) => fetch(base + '/api/bank/afschrift.csv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ iban })
  });
  const r = await csv(lid.iban, lid.token);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type') || '', /text\/csv/);
  const regels = (await r.text()).trim().split('\n');
  assert.ok(regels[0].includes('datum;af/bij;bedrag'), 'nette NL-kopregel');
  assert.ok(regels.length >= 2, 'de boekingen staan erin');
  // zonder token dicht, en andermans rekening dicht (eigendomscontrole)
  assert.equal((await csv(lid.iban, null)).status, 401);
  const vreemd = await csv(noraIban, lid.token);
  assert.ok(vreemd.status === 403 || vreemd.status === 404, 'andermans afschrift is niet te downloaden');
});

/* DE NAAD TUSSEN BOEKING EN RAIL. Hier stond niets, en dat was precies het
   probleem: sepaUit belde de payout in een try met een lege catch eronder, dus
   een mislukte rail gaf een geslaagd antwoord terug, het geld stond van de
   rekening af op extern:sepa, en het grootboek sloot netjes. De sluitcontrole
   kan dat per definitie niet vinden -- de tegenboeking klopt immers.

   Deze toets bewijst de BEDRADING (dat sepaUit echt een betaalopdracht maakt en
   indient, en dat de reconciliatie hem ziet); het gedrag bij een mislukkende
   rail staat in test/betaalopdracht.test.js, want een rail die weigert is in een
   draaiende server niet eerlijk uit te lokken. */
test('een uitgaande SEPA levert een betaalopdracht op die het kantoor kan volgen', async () => {
  await api('bank/storten', { iban: lid.iban, centen: 50000, idem: 'sepa-dek' }, lid.token);
  const voor = (await oapi('bank/gezond', {}, 'RTG')).body;

  const uit = await api('bank/sepa', { iban: lid.iban, centen: 12500, naarIban: 'NL91ABNA0417164300',
    begunstigde: 'Ontvanger', oms: 'Huur', idem: 'sepa-1' }, lid.token);
  assert.equal(uit.status, 200);
  assert.equal(uit.body.overgemaakt, 12500);
  assert.ok(uit.body.opdrachtId, 'het antwoord draagt de opdracht die eraan hangt');
  assert.equal(uit.body.opdrachtStatus, 'INGEDIEND',
    'aangenomen door de rail, maar NIET afgewikkeld -- dat weet alleen de webhook');

  // het kantoor ziet de opdracht, met de boeking eraan gekoppeld
  const lijst = await oapi('bank/opdrachten', { limit: 10 }, 'RTG');
  assert.equal(lijst.status, 200);
  const mijne = lijst.body.opdrachten.find(o => o.id === uit.body.opdrachtId);
  assert.ok(mijne, 'de opdracht staat op het kantoorbord');
  assert.equal(mijne.soort, 'sepa-uit');
  assert.equal(mijne.centen, 12500);
  assert.equal(mijne.bestemming, 'NL91ABNA0417164300');
  assert.ok(mijne.ledgerRef, 'met de boeking waar hij bij hoort');
  assert.ok(mijne.settlementRef, 'en de referentie die de rail teruggaf');

  /* De reconciliatie: geboekt maar buiten RTG nog niet rond. Dit getal staat
     NAAST de sluitcontrole en meet iets anders -- beide moeten kloppen. */
  const na = (await oapi('bank/gezond', {}, 'RTG')).body;
  assert.equal(na.sluit.klopt, true, 'het grootboek sluit nog steeds');
  assert.equal(na.railOpen, (voor.railOpen || 0) + 1, 'er staat een opdracht meer open');
  assert.equal(na.railOpenCenten, (voor.railOpenCenten || 0) + 12500, 'voor precies dit bedrag');
  assert.equal(na.railMislukt, 0, 'en niets is mislukt');
  assert.equal(na.railOnbekend, 0, 'en van niets is de uitkomst onbekend (MONEY-012; het veld hoort er te staan)');
  assert.ok(na.railOudsteAt > 0, 'met een leeftijd, zodat een blijvende storing opvalt');

  // dubbeltik: dezelfde idem-sleutel maakt geen tweede opdracht
  const weer = await api('bank/sepa', { iban: lid.iban, centen: 12500, naarIban: 'NL91ABNA0417164300',
    begunstigde: 'Ontvanger', oms: 'Huur', idem: 'sepa-1' }, lid.token);
  assert.equal(weer.body.herhaald, true);
  const na2 = (await oapi('bank/gezond', {}, 'RTG')).body;
  assert.equal(na2.railOpen, na.railOpen, 'geen tweede opdracht voor dezelfde tik');
});

test('het kantoor legt een bankafschrift naast de opdrachten; zonder kantoorsessie niet, en zonder bestand een weigering', async () => {
  const pad = 'office/bank/opdrachten/afschrift', maand = new Date().toISOString().slice(0, 7);
  assert.equal((await api(pad, { maand }, lid.token)).status, 401);
  const csv = 'ref;bedrag;valuta;datum\nHUUR;-12,50;EUR;' + maand + '-01';
  const ja = await api(pad, { maand, bestand: { naam: 'a.csv', data: Buffer.from(csv).toString('base64') } }, office.token);
  assert.equal(ja.status, 200, JSON.stringify(ja.body));
  assert.deepEqual(ja.body.onbekend.map(x => [x.ref, x.centen]), [['HUUR', -1250]]);
  assert.equal((await api(pad, { maand }, office.token)).status, 400);
});

/* DE PAYOUT-WEBHOOK. Tot deze ronde kende /api/betaal/webhook alleen INKOMEND
   geld: een uitgaande SEPA bleef daardoor voor altijd op INGEDIEND staan. Het
   scherpste geval is niet de geslaagde payout maar de MISLUKTE -- dan staat het
   geld van de klant af en komt het nergens aan, en "MISLUKT" opschrijven zonder
   terug te boeken is hetzelfde gat als voorheen, alleen een dag later. */
test('een mislukte payout komt via de webhook binnen en brengt het geld terug', async () => {
  const voorSaldo = (await api('bank/rekening', { iban: lid.iban }, lid.token)).body.rekening.saldoCenten;
  const voorGezond = (await oapi('bank/gezond', {}, 'RTG')).body;

  const uit = await api('bank/sepa', { iban: lid.iban, centen: 3000, naarIban: 'NL91ABNA0417164300',
    begunstigde: 'Ontvanger', oms: 'Mislukkende overboeking', idem: 'sepa-faal' }, lid.token);
  assert.equal(uit.status, 200);
  const opdracht = (await oapi('bank/opdrachten', { limit: 20 }, 'RTG')).body
    .opdrachten.find(o => o.id === uit.body.opdrachtId);
  assert.equal(opdracht.status, 'INGEDIEND');
  assert.ok(opdracht.settlementRef, 'de rail gaf een referentie terug');
  const tarief = opdracht.tariefCenten;
  const naSepa = (await api('bank/rekening', { iban: lid.iban }, lid.token)).body.rekening.saldoCenten;
  assert.equal(naSepa, voorSaldo - 3000 - tarief, 'het geld is van de rekening af');

  // de provider meldt dat de payout is mislukt (dezelfde route, ruwe body)
  const evt = { id: 'evt_payout_1', type: 'payout.failed',
    data: { object: { id: opdracht.settlementRef, failure_message: 'account_closed' } } };
  const hook = await fetch(base + '/api/betaal/webhook', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(evt) });
  assert.equal(hook.status, 200, 'de provider krijgt 200, anders blijft hij herhalen');

  /* De webhook antwoordt meteen en werkt daarna af (hij mag de provider niet
     laten wachten), dus wachten op de uitkomst en niet op een vaste tijd. */
  let eind = null;
  for (let i = 0; i < 40 && !eind; i++) {
    const l = await oapi('bank/opdrachten', { limit: 20 }, 'RTG');
    const o = l.body.opdrachten.find(x => x.id === uit.body.opdrachtId);
    if (o && o.status !== 'INGEDIEND') eind = o;
    else await new Promise(r => setTimeout(r, 25));
  }
  assert.ok(eind, 'de webhook heeft de opdracht afgehandeld');
  assert.equal(eind.status, 'TERUGGEBOEKT', 'niet alleen MISLUKT: het geld is teruggeboekt');

  const naHook = (await api('bank/rekening', { iban: lid.iban }, lid.token)).body.rekening.saldoCenten;
  assert.equal(naHook, voorSaldo, 'het volledige bedrag staat terug, tarief incluis');
  const naGezond = (await oapi('bank/gezond', {}, 'RTG')).body;
  assert.equal(naGezond.sluit.klopt, true, 'en het grootboek sluit nog steeds');
  assert.equal(naGezond.railOpen, voorGezond.railOpen, 'de reconciliatie is terug op zijn oude stand');
  assert.equal(naGezond.railZonderTerugboeking, 0, 'er staat geen geld af zonder bestemming');

  // het lid ziet de teruggang op zijn afschrift; een stille correctie bestaat niet
  const af = await api('bank/afschrift', { iban: lid.iban }, lid.token);
  assert.ok(af.body.regels.some(r => r.soort === 'sepa-terug' && !r.af),
    'de teruggeboeking staat als bijschrijving op het afschrift');
});

/* DE AFSTEMMINGSROUTE (MONEY-012). Een ONBEKENDE uitbetaling valt in een
   draaiende server niet uit te lokken (docs/money-012.md); de drie uitkomsten
   staan in test/money012.test.js. Hier staat wat de ROUTE zelf belooft: alleen
   op naam, alleen een ONBEKENDE opdracht, en een weigering maakt geen aanvraag
   die een collega daarna kan aftekenen. */
test('de afstemmingsroute weigert wat niet ONBEKEND is en maakt dan geen aanvraag', async () => {
  const uit = await api('bank/sepa', { iban: lid.iban, centen: 1500, naarIban: 'NL91ABNA0417164300',
    begunstigde: 'Ontvanger', oms: 'Afstemproef', idem: 'sepa-afstem' }, lid.token);
  assert.equal(uit.status, 200);
  const lijf = { id: uit.body.opdrachtId, uitspraak: 'niet-uitgevoerd', bron: 'afschrift proef' };
  const ids = (r) => r.body.aanvragen.map(a => a.id).sort();
  const voor = await api('office/bank/handtekening/open', {}, opNaam);
  assert.equal(voor.status, 200);

  const gedeeld = await api('office/bank/opdrachten/afstemming', lijf, office.token);
  assert.ok(gedeeld.status === 401 || gedeeld.status === 403, 'de gedeelde kantoorcode komt er niet door: ' + gedeeld.status);

  const onbekendId = await api('office/bank/opdrachten/afstemming', { ...lijf, id: 'BO-BESTAATNIET' }, opNaam);
  assert.equal(onbekendId.status, 404);

  const ingediend = await api('office/bank/opdrachten/afstemming', lijf, opNaam);
  assert.equal(ingediend.status, 409, 'een aangenomen opdracht sluit via de rail, niet via een afschriftregel');
  assert.match(ingediend.body.error, /INGEDIEND/, 'de weigering noemt de stand waar hij op staat');

  const zonderBron = await api('office/bank/opdrachten/afstemming', { ...lijf, bron: '' }, opNaam);
  assert.ok(zonderBron.status === 400 || zonderBron.status === 409);

  /* Vergelijken met de lijst van VOOR de weigeringen, en niet "er zit geen
     afstemming tussen": dat tweede slaagt ook op een lege lijst, en dan meet het
     niets (scripts/tandeloos.js). */
  const na = await api('office/bank/handtekening/open', {}, opNaam);
  assert.equal(na.status, 200);
  assert.deepEqual(ids(na), ids(voor), 'geen van die weigeringen liet een aanvraag achter om af te tekenen');
});

test('een payout-webhook die wij niet kennen verandert niets en valt niet om', async () => {
  const voor = (await oapi('bank/gezond', {}, 'RTG')).body;
  const evt = { id: 'evt_payout_2', type: 'payout.paid', data: { object: { id: 'po_vanIemandAnders' } } };
  const r = await fetch(base + '/api/betaal/webhook', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(evt) });
  assert.equal(r.status, 200);
  const na = (await oapi('bank/gezond', {}, 'RTG')).body;
  assert.equal(na.railOpen, voor.railOpen);
  assert.equal(na.sluit.klopt, true);
});

/* DE BEVOEGDHEIDSLAAG. Dit huis had vijf assen waarop een functie dicht kan, en
   die gaan allemaal over WIE de gebruiker is of wat de beheerder uitzette. Deze
   zesde gaat over iets anders: of RTG de handeling zelf mag verrichten. Het
   verschil is niet academisch -- zonder deze laag kon je met twee klikken en een
   tweede paar ogen in een stand komen waarin het huis zich als betaaldienst
   gedraagt, en stond "we hebben het gebouwd" gelijk aan "we mogen het".

   Deze toets haalt de vergunning weg die test.before heeft vastgelegd, kijkt wat
   er dan dichtgaat, en zet hem terug. */
test('zonder vastgelegde vergunning gaat dicht wat RTG niet zelf mag -- met de reden, niet met een lege lijst', async () => {
  assert.equal((await bapi('bank/vergunning', { soort: '' }, baas)).status, 200, 'de vergunning is ingetrokken');

  // 1. wat software is, blijft gewoon open: dat is rekenen op eigen gegevens
  assert.equal((await api('bank/overzicht', {}, lid.token)).status, 200, 'de bank-app blijft zichtbaar');
  assert.equal((await api('bank/inzichten', {}, lid.token)).status, 200, 'uitgaven-inzichten blijven open');
  assert.equal((await api('bank/vastelasten', {}, lid.token)).status, 200, 'de vaste-lasten-radar blijft open');

  // 2. wat een partner voor ons doet blijft open zolang die rail draait
  const sepa = await api('bank/sepa', { iban: lid.iban, centen: 200, naarIban: 'NL91ABNA0417164300', idem: 'verg-1' }, lid.token);
  assert.equal(sepa.status, 200, 'SEPA loopt via de partnerrail en blijft dus open');

  // 3. maar krediet uit eigen boek niet: dat doet geen partner voor ons
  const kr = await api('bank/krediet', {}, lid.token);
  assert.equal(kr.status, 503, 'krediet uit eigen boek is dicht');
  assert.equal(kr.body.reden, 'bevoegdheid', 'en niet als "de beheerder zette het uit"');
  assert.equal(kr.body.vermogen, 'KREDIET_EIGEN_BOEK');
  assert.equal(kr.body.nodig, 'bank', 'het antwoord zegt WAT ervoor nodig is');
  assert.match(kr.body.error, /vergunning/i, 'in een zin die een mens begrijpt');

  // 4. en de eigen rails gaan niet draaien: de knop weigert het opschalen
  const op = await bapi('bank/operationeel', { aan: true }, baas);
  if (op.body.needsAuth) await bapi('bank/autoriseer/bevestig', { id: op.body.autorisatie.id }, tweede);
  const draai = await bapi('bank/draai', {}, baas);
  const bevestig = draai.body.needsAuth
    ? await bapi('bank/autoriseer/bevestig', { id: draai.body.autorisatie.id }, tweede)
    : draai;
  assert.equal(bevestig.status, 409, 'opschalen naar de eigen rails wordt geweigerd: ' + JSON.stringify(bevestig.body).slice(0, 120));
  assert.match(bevestig.body.error, /vergunning/i);
  assert.equal((await oapi('bank', {}, 'RTG')).body.regie.modus, 'partner', 'en de stand is niet verschoven');

  // 5. de matrix vertelt het kantoor precies waar de grens loopt
  const m = await oapi('bank/bevoegdheid', {}, 'RTG');
  assert.equal(m.status, 200);
  assert.equal(m.body.vergunning, null, 'er ligt niets');
  const op_ = id => m.body.regels.find(r => r.id === id);
  assert.equal(op_('INZICHTEN').mag, true);
  assert.equal(op_('SEPA_UIT').mag, true);
  assert.equal(op_('SEPA_UIT').via, 'partner', 'open, maar via de partner en niet op eigen kracht');
  assert.equal(op_('KREDIET_EIGEN_BOEK').mag, false);
  assert.equal(op_('KREDIET_EIGEN_BOEK').nodig, 'bank');

  // 6. een te LAGE vergunning is geen vergunning
  await bapi('bank/vergunning', { soort: 'betaalinstelling', nummer: 'PI-1', landen: ['NL'] }, baas);
  const kr2 = await api('bank/krediet', {}, lid.token);
  assert.equal(kr2.status, 503, 'een betaalinstelling mag nog geen krediet uit eigen boek verstrekken');
  assert.equal(kr2.body.bevoegdheidReden, 'rang', 'en de reden is de rang, niet "hij ontbreekt"');

  // 7. een VERLOPEN vergunning telt niet, ook al staat hij er
  await bapi('bank/vergunning', { soort: 'bank', nummer: 'NL-OUD', landen: ['NL'], tot: '2020-01-01' }, baas);
  const kr3 = await api('bank/krediet', {}, lid.token);
  assert.equal(kr3.status, 503, 'een verlopen vergunning is geen vergunning');
  assert.equal(kr3.body.bevoegdheidReden, 'verlopen');

  // terugzetten zoals test.before hem had, zodat de rest van dit bestand klopt
  assert.equal((await bapi('bank/vergunning', { soort: 'bank', nummer: 'NL-TOETS-1',
    entiteit: 'RTG Bank N.V.', landen: ['NL'] }, baas)).status, 200);
  assert.equal((await api('bank/krediet', {}, lid.token)).status, 200, 'en dan mag krediet weer');
});

/* HYBRIDE MAG GEEN SLUIPROUTE ZIJN. In de hybride stand clearen de eigen rails
   EN de kaart-rails naast elkaar. Kijkt de bevoegdheidslaag dan naar de kaart
   ("er is toch een partner"), dan is hybride precies de stand waarin je alles
   mag wat je op eigen kracht niet mag -- en hybride is de stand waar de knop je
   als eerste brengt. Daarom telt in hybride de EIGEN kant: de strengste wint. */
test('in de hybride stand telt de eigen rail, niet de partner die er ook nog is', async () => {
  // een betaalinstelling: genoeg om de knop te mogen draaien, te weinig om
  // klantgeld aan te houden (dat vraagt een bankvergunning)
  assert.equal((await bapi('bank/vergunning', { soort: 'betaalinstelling', nummer: 'PI-2', landen: ['NL'] }, baas)).status, 200);
  await naarPartner();

  const op = await bapi('bank/operationeel', { aan: true }, baas);
  if (op.body.needsAuth) await bapi('bank/autoriseer/bevestig', { id: op.body.autorisatie.id }, tweede);
  const draai = await bapi('bank/draai', {}, baas);
  if (draai.body.needsAuth) await bapi('bank/autoriseer/bevestig', { id: draai.body.autorisatie.id }, tweede);
  assert.equal((await oapi('bank', {}, 'RTG')).body.regie.modus, 'hybride', 'de knop staat op hybride');

  const m = await oapi('bank/bevoegdheid', {}, 'RTG');
  assert.equal(m.body.rail, 'eigen', 'in hybride kijken we naar de eigen rail, ook al draait de kaart mee');
  const regel = id => m.body.regels.find(r => r.id === id);
  assert.equal(regel('SEPA_UIT').mag, true, 'SEPA mag: een betaalinstelling is daarvoor toereikend');
  assert.equal(regel('SEPA_UIT').via, 'eigen', 'en dan op eigen kracht, niet via de partner');
  assert.equal(regel('KLANTGELD').mag, false, 'klantgeld aanhouden niet: dat vraagt een bankvergunning');
  assert.equal(regel('KLANTGELD').reden, 'rang');

  // en dat is geen papieren uitslag: de route gaat ook echt dicht
  const stort = await api('bank/storten', { iban: lid.iban, centen: 1000, idem: 'hyb-1' }, lid.token);
  assert.equal(stort.status, 503, 'storten is dicht want dat is klantgeld aanhouden');
  assert.equal(stort.body.bevoegdheidReden, 'rang');

  // terug naar de stand waarin de rest van dit bestand draait
  await naarPartner();
  assert.equal((await bapi('bank/vergunning', { soort: 'bank', nummer: 'NL-TOETS-1',
    entiteit: 'RTG Bank N.V.', landen: ['NL'] }, baas)).status, 200);
  assert.equal((await api('bank/storten', { iban: lid.iban, centen: 1000, idem: 'hyb-2' }, lid.token)).status, 200,
    'met de bankvergunning terug mag storten weer');
});

/* EEN RAIL DIE HALF UIT STAAT IS GEEN RAIL DIE UIT STAAT. De boardroom kan de
   sepa-partnerrail uitzetten -- de bank stopt dan met overboeken. De
   partneruitbetaling liep gewoon door, want die kende de rail niet: hetzelfde
   geld, dezelfde partner, dezelfde naad, en toch maar een van de twee dicht.
   Dat is het soort halve maatregel waar een noodstop op stukloopt.

   HIER STOND EEN TWEEDE BEWERING, EN DIE IS OP 24 AUGUSTUS 2026 VERVALLEN. Het
   walletsaldo was een BESLUIT: niet open omdat er een vergunning lag of een
   partner het deed, maar omdat RTG had vastgesteld dat een gesloten circuit met
   plafonds buiten de vergunningplicht viel. Deze toets bewaakte dat die grond
   opgeschreven stond waar iemand hem kon tegenspreken.

   Sinds leden hun saldo kunnen terugstorten, is het circuit niet gesloten meer
   en is de grond vervallen -- saldo dat inwisselbaar is tegen de nominale
   waarde is elektronisch geld. Het besluit droeg zijn eigen vervalclausule en
   die is ingegaan: WALLET_SALDO is van soort gewisseld naar een rail.

   Een toets die een vervallen regel blijft bewaken is erger dan geen toets: hij
   blokkeert de verandering die wél is besloten en zegt de reden er niet bij.
   Wat ervoor in de plaats komt bewaakt hetzelfde principe op de nieuwe stand --
   dezelfde rail sluit ALLE deuren die eraan hangen, en dat zijn er nu drie:
   de bank-SEPA, de partneruitbetaling en de terugstorting aan het lid. */
test('de partnerrail geldt voor iedereen die eraan hangt, inclusief de terugstorting', async () => {
  /* De manager van een zaak, want uitbetalen is managerwerk (test/pay.test.js
     legt die deur vast). Zonder managerrol krijgen we een 403 en toetsen we de
     verkeerde grendel. */
  const zaakToken = (await (await fetch(base + '/api/supplier/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'rahul', password: 'Imran' }) })).json()).token;
  assert.ok(zaakToken, 'de zaakmanager is ingelogd');

  // met de rail aan komt de uitbetaling gewoon door de deur (en struikelt pas
  // op een leeg saldo -- dat is een andere vraag dan of hij mag)
  const aan = await api('supplier/pay/uitbetaal', {}, zaakToken);
  assert.notEqual(aan.status, 503, 'met de rail aan is dit geen bevoegdheidsvraag: ' + JSON.stringify(aan.body).slice(0, 120));

  // de boardroom zet de sepa-rail uit: de bank EN de partner gaan allebei dicht
  assert.equal((await oapi('bank/partnerrail', { rail: 'sepa', aan: false }, 'RTG')).status, 200);
  const uit = await api('supplier/pay/uitbetaal', {}, zaakToken);
  assert.equal(uit.status, 503, 'de partneruitbetaling hangt aan dezelfde rail');
  assert.equal(uit.body.reden, 'bevoegdheid');
  assert.equal(uit.body.vermogen, 'PARTNER_UITBETALING');
  const bankUit = await api('bank/sepa', { iban: lid.iban, centen: 200, naarIban: 'NL91ABNA0417164300', idem: 'rail-uit' }, lid.token);
  assert.equal(bankUit.status, 503, 'en de bank-SEPA ook, want het is dezelfde rail');

  /* DE DERDE DEUR AAN DEZELFDE RAIL: de terugstorting aan het lid. Dit is de
     reden dat deze toets is herschreven in plaats van geschrapt -- er is een
     uitweg bijgekomen en die hoort net zo hard dicht te gaan. */
  const terug = await api('pay/terug', { centen: 500, idem: 'rail-terug' }, lid.token);
  assert.equal(terug.status, 503, 'de terugstorting hangt aan dezelfde rail');

  /* De matrix laat zien dat WALLET_SALDO geen besluit meer is maar een rail met
     een vergunning erachter. Het aanhouden van saldo hangt aan de
     REKENINGEN-rail en niet aan sepa: bij een storing op de uitbetaalrail hoort
     de wallet niet mee te vallen, en dat verschil is hier na te rekenen. */
  const m = await oapi('bank/bevoegdheid', {}, 'RTG');
  const wallet = m.body.regels.find(r => r.id === 'WALLET_SALDO');
  assert.equal(wallet.soort, 'rail', 'geen besluit meer: klantgeld aanhouden dat inwisselbaar is, is elektronisch geld');
  assert.equal(wallet.mag, true, 'en hij staat open, want de rekeningen-rail draait gewoon');
  const uitbetaling = m.body.regels.find(r => r.id === 'LID_UITBETALING');
  assert.ok(uitbetaling, 'de terugstorting staat als eigen vermogen in de lijst');
  assert.equal(uitbetaling.mag, false, 'en die is dicht, want sepa staat uit');

  // het walletsaldo zelf blijft gewoon werken: een dichte uitbetaalrail is geen dichte wallet
  assert.equal((await api('pay/overzicht', {}, lid.token)).status, 200);

  assert.equal((await oapi('bank/partnerrail', { rail: 'sepa', aan: true }, 'RTG')).status, 200, 'rail weer aan');
  assert.equal((await api('bank/sepa', { iban: lid.iban, centen: 200, naarIban: 'NL91ABNA0417164300', idem: 'rail-aan' }, lid.token)).status, 200);
});

/* ---------------------------------------------------------------------------
   DE DUBBELTIK OP DE BANK (TAKEN.md 4.57)

   Acht bankroutes deden bij een herhaalde oproep het werk gewoon nog een keer:
   een tweede overboeking, een tweede bulkrun, een tweede salarisrun, een tweede
   pasbetaling, een tweede pas, een tweede vaste betaling en twee keer de
   walletbrug over. De kop van kern/bank/overboeken.js beloofde idempotentie op
   de CLEARENDE paden -- storten en sepa -- en die belofte klopte; alles daarbuiten
   viel er alleen buiten, en niemand had dat opgeschreven.

   Waarom dit lang onzichtbaar bleef, en dat is de les: de idempotentieproef kwam
   er niet eens aan toe. Zonder bestaande rekening, pas of tegenrekening gaven
   deze routes 404, en een route die geen werk doet, kun je niet betrappen op een
   tweede keer doen. Pas toen de proef de wereld klaarzette (4.30), deden ze werk
   -- en meteen bleek dat de herhaling meeliep.

   Deze toets meet daarom niet het ANTWOORD maar wat er van het geld overblijft.
   Een route die netjes `herhaald: true` meldt en ondertussen doorboekt, komt
   daar niet mee weg. */
test('een dubbeltik op de bank boekt niet twee keer -- gemeten aan het saldo', async () => {
  /* Een VERS lid, want de toetsen hierboven hebben op `lid` het maximum aantal
     rekeningen bereikt -- en een toets die op de opruimstand van een andere
     toets leunt, zakt op een dag om de verkeerde reden. */
  const k = await versLid(5000000);
  const naar = (await api('bank/rekening/open', { soort: 'zakelijk' }, k.token)).body.rekening.iban;
  const saldo = async () => (await api('bank/rekening', { iban: k.iban }, k.token)).body.rekening.saldoCenten;
  const van = k.iban;

  /* Per route: dezelfde sleutel twee keer (mag niets extra's doen) en dan een
     VERSE sleutel (moet wel werken). Die derde is de ijking -- zonder hem zou
     een route die helemaal niets doet ook groen staan. */
  const pas = (await api('bank/pas/uitgeven', { iban: van, soort: 'debit', idem: 'dt-pas' }, k.token)).body.pas.id;
  /* Alle vijf routes die binnen de toegestane bankrichting het saldo raken.
     Van wallet terug naar bank is bewust gesloten en wordt hierboven als
     eenrichtingsregel apart getoetst. */
  const gevallen = [
    ['bank/overboek', { vanIban: van, naarIban: naar, centen: 1000 }, 1000],
    ['bank/naar-wallet', { iban: van, centen: 1000 }, 1000],
    ['bank/bulk', { vanIban: van, posten: [{ naarIban: naar, centen: 700 }] }, 700],
    ['bank/salaris', { vanIban: van, posten: [{ naarIban: naar, centen: 900 }] }, 900],
    ['bank/pas/betaal', { id: pas, centen: 1100 }, 1100]
  ];
  for (const [pad, lijf, kost] of gevallen) {
    const voor = await saldo();
    const a = await api(pad, { ...lijf, idem: 'dt-' + pad }, k.token);
    assert.equal(a.status, 200, pad + ' doet de eerste keer echt werk');
    const na1 = await saldo();
    assert.equal(voor - na1, kost, pad + ': de eerste oproep kost precies een keer');

    const b = await api(pad, { ...lijf, idem: 'dt-' + pad }, k.token);
    assert.equal(b.status, 200, pad + ': de herhaling geeft hetzelfde antwoord terug');
    assert.equal(b.body.herhaald, true, pad + ': en zegt er zelf bij dat het een herhaling was');
    assert.equal(await saldo(), na1, pad + ': DE HERHALING KOST NIETS -- dit is de hele toets');

    const c = await api(pad, { ...lijf, idem: 'vers-' + pad }, k.token);
    assert.equal(c.status, 200);
    assert.equal(na1 - (await saldo()), kost, pad + ': een VERSE sleutel doet het werk wel -- anders bewijst het bovenstaande niets');
  }

  /* Dezelfde sleutel met een ANDER bedrag is geen herhaling maar een ander
     verzoek, en hoort een 409 te geven in plaats van stil het bewaarde antwoord.
     Zonder die binding krijgt de client "gelukt" voor iets wat nooit is geboekt
     (zie de kop van server/lib/idem.js). */
  assert.equal((await api('bank/overboek', { vanIban: van, naarIban: naar, centen: 9999, idem: 'dt-bank/overboek' }, k.token)).status, 409,
    'zelfde sleutel, ander bedrag: dat is een conflict en geen herhaling');
  assert.equal((await api('bank/bulk', { idem: 'proef-' + Math.random(), vanIban: van, posten: [{ naarIban: naar, centen: 12345 }], idem: 'dt-bank/bulk' }, k.token)).status, 409,
    'ook als het bedrag in de posten zit');

  /* En een andere OMSCHRIJVING is juist GEEN ander verzoek: vrije tekst hoort
     niet in de afdruk, anders geeft een tikfout-correctie een 409. */
  const stand = await saldo();
  const zelfde = await api('bank/overboek', { vanIban: van, naarIban: naar, centen: 1000, oms: 'andere tekst', idem: 'dt-bank/overboek' }, k.token);
  assert.equal(zelfde.status, 200, 'een andere omschrijving is geen ander verzoek');
  assert.equal(await saldo(), stand, 'en boekt dus ook niets');
});

test('een dubbeltik maakt geen tweede pas, vaste betaling of klompje', async () => {
  /* Dezelfde regel, maar hier telt niet het saldo maar het AANTAL. Een vergeten
     tweede pas is een open deur naar het saldo (zelfde vorm als de dubbele
     kassacode uit 4.56), en een dubbele vaste betaling betaalt niet een keer te
     veel maar ELKE MAAND -- de duurste van de negen. */
  const k = await versLid(100000);
  const iban = k.iban;
  const naar = (await api('bank/rekening/open', { soort: 'spaar' }, k.token)).body.rekening.iban;
  const tel = {
    pas: async () => ((await api('bank/passen', {}, k.token)).body.passen || []).filter(p => p.iban === iban).length,
    tk: async () => ((await api('bank/terugkerend', {}, k.token)).body.terugkerend || []).filter(t => t.vanIban === iban).length
  };
  const gevallen = [
    ['bank/pas/uitgeven', { iban, soort: 'debit' }, tel.pas],
    ['bank/terugkerend/zet', { vanIban: iban, naarIban: naar, centen: 300, interval: 'maand' }, tel.tk]
  ];
  for (const [pad, lijf, meet] of gevallen) {
    const voor = await meet();
    assert.equal((await api(pad, { ...lijf, idem: 'tel-' + pad }, k.token)).status, 200);
    const na1 = await meet();
    assert.equal(na1, voor + 1, pad + ': de eerste oproep maakt er een');
    assert.equal((await api(pad, { ...lijf, idem: 'tel-' + pad }, k.token)).body.herhaald, true);
    assert.equal(await meet(), na1, pad + ': DE HERHALING MAAKT ER GEEN TWEEDE');
    assert.equal((await api(pad, { ...lijf, idem: 'tel-vers-' + pad }, k.token)).status, 200);
    assert.equal(await meet(), na1 + 1, pad + ': wie er bewust twee wil, krijgt er twee -- met een verse sleutel');
  }

  /* Het klompje aan de PAY-kant. Twee verzoeken van hetzelfde bedrag kunnen
     ALLEBEI door de vriend worden betaald; dat is precies wat in 4.55 voor
     supplier/betaalverzoek is gerepareerd, en dit is de ledenkant ervan. */
  const vriend = await (await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'lifestyle' }) })).json();
  const cn = (await api('pay/overzicht', {}, vriend.token)).body.codenaam;
  const mijne = async () => ((await api('pay/overzicht', {}, k.token)).body.vanMij || []).length;
  const voor = await mijne();
  assert.equal((await api('pay/verzoek', { aan: [cn], totaalCenten: 2500, idem: 'kl-1' }, k.token)).status, 200);
  assert.equal(await mijne(), voor + 1);
  assert.equal((await api('pay/verzoek', { aan: [cn], totaalCenten: 2500, idem: 'kl-1' }, k.token)).body.herhaald, true);
  assert.equal(await mijne(), voor + 1, 'de herhaling zet geen tweede klompje uit');
  assert.equal((await api('pay/verzoek', { aan: [cn], totaalCenten: 3500, idem: 'kl-1' }, k.token)).status, 409,
    'zelfde sleutel, ander bedrag: een conflict');
  assert.equal((await api('pay/verzoek', { aan: [cn], totaalCenten: 2500, idem: 'kl-2' }, k.token)).status, 200);
  assert.equal(await mijne(), voor + 2, 'en met een verse sleutel mag het wel');
});

test('periodieke bankrondes stapelen niet tijdens vertraging en herstellen na een fout', async () => {
  const timers = [], fouten = [], gewist = [], volgorde = [];
  let los, eerste = true, opdrachtAantal = 0;
  const wacht = new Promise(resolve => { los = resolve; });
  const klaar = require('../server/kern/bank/rondes')({
    rente: async () => { volgorde.push('rente'); if (eerste) { eerste = false; await wacht; throw new Error('proef'); } },
    incasso: async () => { volgorde.push('incasso'); },
    opdrachten: async () => { opdrachtAantal++; },
    omgeving: { BANK_RONDE_MS: '1234', BANK_OPDRACHT_RONDE_MS: '5678' },
    zet: (fn, ms) => { const t = { fn, ms, vrij: false, unref() { this.vrij = true; } }; timers.push(t); return t; },
    wis: t => gewist.push(t), meld: t => fouten.push(t)
  });
  assert.deepEqual(timers.map(t => t.ms), [1234, 5678]);
  assert.ok(timers.every(t => t.vrij));
  const lopend = timers[0].fn();
  const dubbel = timers[0].fn();
  assert.deepEqual(volgorde, ['rente'], 'een trage ronde mag niet stapelen');
  await dubbel;
  await timers[1].fn();
  assert.equal(opdrachtAantal, 1, 'opdrachten hoeven niet op de renteronde te wachten');
  los(); await lopend;
  assert.deepEqual(fouten, ['[bank] ronde mislukt: proef']);
  await timers[0].fn();
  assert.deepEqual(volgorde, ['rente', 'rente', 'incasso']);
  klaar();
  await timers[0].fn(); await timers[1].fn();
  assert.equal(volgorde.length, 3);
  assert.equal(opdrachtAantal, 1);
  assert.deepEqual(gewist, timers);
});

test('de eigen geldgrens van het lid geldt ook op de RTG Rekening, en Pay telt haar uitgaven mee', async () => {
  const eigen = (await api('bank/overzicht', {}, lid.token)).body.rekeningen.filter(r => !r.bevroren);
  const [van, naar] = [eigen.find(r => r.soort === 'betaal'), eigen.find(r => r.soort !== 'betaal')].map(r => r && r.iban);
  assert.ok(van && naar, JSON.stringify(eigen));
  await api('bank/storten', { iban: van, centen: 50000, idem: 'grens-stort' }, lid.token);
  const over = (naarIban, centen) => api('bank/overboek', { idem: 'grens-' + centen + naarIban, vanIban: van, naarIban, centen }, lid.token);
  const anders = async centen => api('bank/sepa', { idem: 'grens-sepa-' + centen, iban: van, naarIban: 'DE89370400440532013000', centen, begunstigde: 'Proef' }, lid.token);
  const zet = await api('geld/grens/zet', { periode: 'dag', centen: 100 }, lid.token);
  assert.equal(zet.status, 200, JSON.stringify(zet.body));
  const nee = await anders(2500);
  assert.equal(nee.status, 403, JSON.stringify(nee.body));
  assert.match(nee.body.error, /grens die u zelf/);
  assert.equal((await over(naar, 2500)).status, 200, 'tussen eigen rekeningen schuiven mag gewoon');
  assert.equal((await api('geld/grens/weg', { id: zet.body.grens.id }, lid.token)).status, 200);
  assert.notEqual((await anders(2500)).status, 403, 'zonder grens staat hij er niet meer voor');
});
