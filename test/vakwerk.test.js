/* Vakwerk: het slimme dashboard voor de dienstverlenende genres (zzp, chef,
   wellness). Zelfde aanbod-/boekingsmodel als voorheen, maar met een
   vandaag-bord, de aanvragen die op bevestiging wachten, het aanbod met
   boek-cijfers, omzet-KPI's en een genre-bewuste AI-assistent.
   Draai: node --test test/vakwerk.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let srv, base, lid;
const tok = {};
const VANDAAG = new Date().toISOString().slice(0, 10);
const dagNa = n => new Date(Date.parse(VANDAAG + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vak-'));

// De HTTP-aanvraag kiest voortaan een toekomstig vrij tijdvak. De bestaande
// vandaag-projectie toetsen we apart bij de echte eigenaar, met alleen de dag
// van die ontvangen boeking verplaatst. Dit is geen HTTP-boeking in het verleden
// en verandert noch de serverklok noch de opgeslagen boeking.
function vandaagProjectie(boeking) {
  const b = structuredClone(boeking);
  b.wanneer = VANDAAG + b.wanneer.slice(10);
  const s = { code: b.supplierCode, type: 'chef', services: [{ ...b.service, price: b.price }] };
  return require('../server/kern/vakwerk').maakVakwerk({
    db: { data: {} }, findSupplier: code => code === s.code ? s : null,
    boekingenVanZaak: code => code === s.code ? [b] : [], ordersVanZaak: () => [],
    save: () => assert.fail('een bordprojectie schrijft niet')
  }).vakwerk.bord(s.code);
}

function api(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}
async function login(code, pin) {
  const roster = await api('/api/supplier/roster', { code });
  const chef = roster.body.staff.find(m => m.role === 'manager');
  const r = await api('/api/supplier/login', { code, staffId: chef.id, pin });
  return r.body.token;
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  const reg = await api('/api/auth/register', { name: 'Vak Lid', email: 'vak@x.nl', phone: '0612345677',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'lifestyle', pasApp: 'lifestyle' });
  assert.equal(reg.status, 200);
  assert.equal(reg.body.state.user.tier, 'guest', 'een gevraagde pas is geen verleend recht');
  maakBetaaldRtgTestaccount(TMP, 'vak@x.nl');
  lid = reg.body.token;
  for (const c of ['FUEGO', 'SERENA', 'AYAKA']) tok[c] = await login(c, '1234');
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. het bord staat klaar met het aanbod; alle drie de genres krijgen er een', async () => {
  const b = await api('/api/supplier/vak/bord', {}, tok.FUEGO);
  assert.equal(b.status, 200);
  assert.equal(b.body.genre, 'chef');
  assert.equal(b.body.werkMv, 'opdrachten');
  assert.ok(b.body.aanbod.length >= 3, 'de geseede diensten staan in het aanbod');
  assert.equal(b.body.kpi.openAanvragen, 0, 'nog geen open aanvragen');
  // ook wellness en zzp krijgen hun eigen bord met het juiste label
  assert.equal((await api('/api/supplier/vak/bord', {}, tok.SERENA)).body.label, 'Wellness & spa');
  assert.equal((await api('/api/supplier/vak/bord', {}, tok.AYAKA)).body.label, 'Zelfstandig professional');
});

test('2. een betaalde boeking valt binnen: op het vandaag-bord en in de te-bevestigen-lijst', async () => {
  const datum = dagNa(7);
  const zet = await api('/api/supplier/vak/uren-zet', {
    dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '18:00', capaciteit: 1
  }, tok.FUEGO);
  assert.equal(zet.status, 200);
  const vrij = await api('/api/booking/slots', { supplierCode: 'FUEGO', serviceId: 's1', date: datum }, lid);
  assert.equal(vrij.status, 200); assert.ok(vrij.body.tijden.length);
  const tijd = vrij.body.tijden[0];
  const boek = await api('/api/booking/request', { supplierCode: 'FUEGO', serviceId: 's1', date: datum, time: tijd }, lid);
  assert.equal(boek.status, 200);
  const ref = boek.body.boeking.ref;
  // deze chef rekent vooraf af; pas na betaling is het een echte aanvraag
  const betaald = await api('/api/booking/pay', { ref }, lid);
  assert.equal(betaald.status, 200);
  const b = await api('/api/supplier/vak/bord', {}, tok.FUEGO);
  assert.ok(b.body.teBevestigen.some(x => x.ref === ref), 'de aanvraag wacht op bevestiging');
  assert.ok(b.body.binnenkort.some(x => x.ref === ref && x.datum === datum && x.tijd === tijd));
  const vandaag = vandaagProjectie(betaald.body.boeking);
  assert.ok(vandaag.vandaag.some(x => x.ref === ref && x.tijd === tijd), 'de echte bordprojectie toont een afspraak van vandaag');
  assert.equal(b.body.kpi.openAanvragen, 1);
  // op codenaam, niet op echte naam
  const rij = b.body.binnenkort.find(x => x.ref === ref);
  assert.ok(rij.klant && !/Vak Lid/.test(rij.klant), 'de klant staat op codenaam');
  assert.equal(vandaag.vandaag.find(x => x.ref === ref).klant, rij.klant);
});

test('3. bevestigen telt de bezetting; de betaalde omzet en de boek-cijfers kloppen', async () => {
  const datum = dagNa(8);
  const vrij = await api('/api/booking/slots', { supplierCode: 'FUEGO', serviceId: 's3', date: datum }, lid);
  assert.equal(vrij.status, 200); assert.ok(vrij.body.tijden.length);
  const boek = await api('/api/booking/request', { supplierCode: 'FUEGO', serviceId: 's3', date: datum, time: vrij.body.tijden[0] }, lid);
  assert.equal(boek.status, 200);
  const ref = boek.body.boeking.ref;
  assert.equal((await api('/api/booking/pay', { ref }, lid)).status, 200);
  const voor = await api('/api/supplier/vak/bord', {}, tok.FUEGO);
  assert.ok(voor.body.teBevestigen.some(x => x.ref === ref), 'betaald en nog niet bevestigd: in de wachtlijst');
  // de chef bevestigt
  const bev = await api('/api/supplier/booking/status', { ref, status: 'bevestigd' }, tok.FUEGO);
  assert.equal(bev.status, 200);
  const b = await api('/api/supplier/vak/bord', {}, tok.FUEGO);
  assert.ok(b.body.binnenkort.some(x => x.ref === ref && x.status === 'bevestigd' && x.datum === datum));
  assert.equal(b.body.kpi.bezetUurVandaag, 0, 'toekomstige afspraken vullen de bezetting van vandaag niet');
  const vandaag = vandaagProjectie(bev.body.boeking);
  assert.ok(vandaag.kpi.bezetUurVandaag >= 2, 'de echte bordprojectie telt s3 van 120 min als minstens 2 uur vandaag');
  assert.ok(!b.body.teBevestigen.some(x => x.ref === ref), 'bevestigd, dus uit de wachtlijst');
  assert.ok(b.body.kpi.omzetVandaag >= 480 + 145, 'de betaalde opdrachten tellen in de dagomzet');
  const s3 = b.body.aanbod.find(x => x.id === 's3');
  assert.equal(s3.boekingen, 1, 's3 is een keer geboekt');
  assert.ok(s3.omzet >= 480, 'met de bijbehorende omzet');
});

test('4. de AI-assistent doet concrete, genre-bewuste voorstellen', async () => {
  const r = await api('/api/supplier/vak/ai', { q: 'Waar moet ik me op richten?' }, tok.FUEGO);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.voorstellen) && r.body.voorstellen.length, 'er zijn voorstellen');
  assert.ok(r.body.antwoord.length > 15, 'en een leesbaar advies');
});

test('5. beschikbaarheid: de professional zet werkdagen en tijden, het lid krijgt vrije tijdvakken', async () => {
  const datum = dagNa(14);
  // alle dagen open, 09:00-12:00: bij een dienst van 60 min horen 09:00/10:00/11:00
  const zet = await api('/api/supplier/vak/uren-zet', { dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '12:00' }, tok.SERENA);
  assert.equal(zet.status, 200);
  const slots = await api('/api/booking/slots', { supplierCode: 'SERENA', serviceId: 'w1', date: datum }, lid);
  assert.equal(slots.status, 200);
  assert.deepEqual(slots.body.tijden, ['09:00', '10:00', '11:00'], 'drie vrije uren binnen de openingstijden');
  // boek 10:00 en dat tijdvak valt weg uit de vrije tijden
  const boek = await api('/api/booking/request', { supplierCode: 'SERENA', serviceId: 'w1', date: datum, time: '10:00' }, lid);
  await api('/api/booking/pay', { ref: boek.body.boeking.ref }, lid);
  const na = await api('/api/booking/slots', { supplierCode: 'SERENA', serviceId: 'w1', date: datum }, lid);
  assert.ok(!na.body.tijden.includes('10:00'), 'het geboekte tijdvak is niet meer vrij');
  assert.ok(na.body.tijden.includes('09:00') && na.body.tijden.includes('11:00'), 'de andere tijden blijven vrij');
});

test('6. een gesloten dag levert geen tijdvakken op', async () => {
  const maandagNa = 21 + (8 - new Date(dagNa(21) + 'T12:00:00Z').getUTCDay()) % 7;
  // zet alleen de toekomstige maandag open; de dinsdag erna is dicht
  await api('/api/supplier/vak/uren-zet', { dagen: [false, true, false, false, false, false, false], van: '09:00', tot: '17:00' }, tok.SERENA);
  const slots = await api('/api/booking/slots', { supplierCode: 'SERENA', serviceId: 'w1', date: dagNa(maandagNa + 1) }, lid);
  assert.equal(slots.status, 200);
  assert.equal(slots.body.tijden.length, 0, 'op een gesloten dag zijn er geen vrije tijden');
  // en de tegenproef: op de open maandag ervoor zijn er wel tijden, anders zegt de nul hierboven niets
  const maandag = await api('/api/booking/slots', { supplierCode: 'SERENA', serviceId: 'w1', date: dagNa(maandagNa) }, lid);
  assert.ok(maandag.body.tijden.length >= 1, 'op een open dag zijn er wel vrije tijden');
});

test('7. de grens: een niet-dienstverlenend genre krijgt geen vakwerk-bord', async () => {
  const kik = await api('/api/supplier/login', { username: 'rahul', password: 'Imran' });
  const b = await api('/api/supplier/vak/bord', {}, kik.body.token);
  assert.equal(b.status, 403, 'een restaurant hoort niet bij de dienstverleners');
});

/* AG-SLOT: dezelfde bestaande aanvraagroute als het boekscherm. Deze proeven
   gebruiken volwassen leden en de bestaande optie achteraf betalen: 200 is
   dan `aangevraagd`, paid:false, en beslist nog niet `bevestigd`. Vooruitbetaling,
   holds en hun verval krijgen hier geen nieuw contract of betaaladministratie. */
let agendaTweedeLid, agendaDag = 30;
const agendaDatum = () => dagNa(++agendaDag);
async function agendaUren(extra = {}) {
  const instellingen = await api('/api/supplier/settings', { ordersOpen: true, opties: { betaalVooraf: false } }, tok.SERENA);
  assert.equal(instellingen.status, 200);
  assert.equal(instellingen.body.settings.opties.betaalVooraf, false);
  const uren = await api('/api/supplier/vak/uren-zet', {
    dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '11:00', capaciteit: 1, ...extra
  }, tok.SERENA);
  assert.equal(uren.status, 200);
  assert.equal(uren.body.uren.capaciteit, extra.capaciteit || 1);
}
async function agendaLidTwee() {
  if (!agendaTweedeLid) {
    const reg = await api('/api/auth/register', { name: 'Agenda Tweede', email: 'agenda-twee@x.nl',
      phone: '0612345688', password: 'geheim123', geboortedatum: '1990-02-01', tier: 'rtg', pasApp: 'rtg' });
    assert.equal(reg.status, 200);
    assert.equal(reg.body.state.user.tier, 'guest', 'een registratie verleent zelf geen betaalde pas');
    maakBetaaldRtgTestaccount(TMP, 'agenda-twee@x.nl');
    agendaTweedeLid = reg.body.token;
  }
  assert.ok(agendaTweedeLid && agendaTweedeLid !== lid, 'twee eigen lidaccounts en sessies');
  return agendaTweedeLid;
}
const agendaSlots = (date, token = lid) => api('/api/booking/slots', { supplierCode: 'SERENA', serviceId: 'w1', date }, token);
const agendaVraag = (date, time, token = lid, note = '') => api('/api/booking/request', {
  supplierCode: 'SERENA', serviceId: 'w1', date, time, note
}, token);
async function agendaMijn(token = lid) {
  const uit = await api('/api/bookings/mine', {}, token);
  assert.equal(uit.status, 200);
  assert.ok(Array.isArray(uit.body.boekingen));
  return uit.body;
}
async function agendaBord() {
  const uit = await api('/api/supplier/vak/bord', {}, tok.SERENA);
  assert.equal(uit.status, 200);
  return uit.body;
}

test('Agenda: twee klanten op de laatst vrije diensttijd krijgen hoogstens één actieve aanvraag', async () => {
  const tweede = await agendaLidTwee(), datum = agendaDatum();
  await agendaUren({ tot: '10:00' });
  const gelezen = await Promise.all([agendaSlots(datum, lid), agendaSlots(datum, tweede)]);
  for (const uit of gelezen) {
    assert.equal(uit.status, 200); assert.equal(uit.body.duurMin, 60);
    assert.deepEqual(uit.body.tijden, ['09:00'], 'beide klanten zagen werkelijk dezelfde laatste vrije tijd');
  }
  const antwoorden = await Promise.all([
    agendaVraag(datum, '09:00', lid, 'Agenda-prive-klant-A'),
    agendaVraag(datum, '09:00', tweede, 'Agenda-prive-klant-B')
  ]);
  const [mijnA, mijnB, bord, na, alternatief] = await Promise.all([
    agendaMijn(lid), agendaMijn(tweede), agendaBord(), agendaSlots(datum), agendaSlots(agendaDatum(), tweede)
  ]);
  for (const [i, antwoord] of antwoorden.entries()) {
    if (antwoord.status === 200) {
      assert.equal(antwoord.body.boeking.betaalMoment, 'achteraf');
      assert.equal(antwoord.body.boeking.status, 'aangevraagd', 'een geaccepteerde aanvraag is nog geen bevestiging');
      assert.equal(antwoord.body.boeking.paid, false);
    }
    assert.equal(JSON.stringify(antwoord.body).includes(i ? 'Agenda-prive-klant-A' : 'Agenda-prive-klant-B'), false);
  }
  assert.equal(JSON.stringify(mijnA).includes('Agenda-prive-klant-B'), false);
  assert.equal(JSON.stringify(mijnB).includes('Agenda-prive-klant-A'), false);
  const actief = bord.teBevestigen.filter(b => b.datum === datum && b.tijd === '09:00');
  assert.equal(actief.length, 1, 'capaciteit 1 laat maar één actieve aanvraag toe; HTTP-uitkomsten: ' +
    JSON.stringify(antwoorden.map(x => ({ status: x.status, boekstatus: x.body.boeking?.status }))));
  assert.deepEqual(antwoorden.map(x => x.status).sort(), [200, 409]);
  assert.equal([mijnA, mijnB].flatMap(x => x.boekingen).filter(b => b.wanneer === datum + ' 09:00').length, 1);
  assert.equal(na.status, 200); assert.deepEqual(na.body.tijden, []);
  assert.equal(alternatief.status, 200); assert.deepEqual(alternatief.body.tijden, ['09:00']);
});

/* Iedere grens heeft een eigen proef, zodat één rode aanvraag de overige
   grensgevallen niet verbergt. Een weigering mag ook geen ongedateerde of
   onbetaalde aanvraag in de eigen lijst of bij de professional achterlaten. */
const agendaGrensgevallen = [
  { naam: 'een gesloten werkdag', uren: { dagen: [false, false, false, false, false, false, false] }, leeg: true, status: 409 },
  { naam: 'een expliciet geblokkeerde datum', blokkeer: true, leeg: true, status: 409 },
  { naam: 'een verstreken datum', verleden: true, leeg: true, status: 409 },
  { naam: 'een start vóór opening', tijd: '08:30', status: 409 },
  { naam: 'een dienst die na sluiting zou eindigen', tijd: '10:30', status: 409 },
  { naam: 'een start tussen de aangeboden tijdvakken', tijd: '09:30', status: 409 },
  { naam: 'een ongeldige kloktijd', tijd: '25:00', status: 400, ongeldig: true },
  { naam: 'extra tekst na een geldige kloktijd', tijd: '09:00junk', status: 400, ongeldig: true },
  { naam: 'extra tekst na een geldige datum', datum: dagNa(70) + 'junk', status: 400, ongeldig: true },
  { naam: 'een tijd zonder datum', datum: '', status: 400, ongeldig: true },
  { naam: 'een ongeldige datum zonder uur', datum: 'geen-datum', tijd: '', status: 400, ongeldig: true },
  { naam: 'een kloktijd als lijst', tijd: ['09:00'], status: 400, ongeldig: true },
  { naam: 'een verkeerd gevormde datum', datum: 'geen-datum', status: 400, ongeldig: true },
  { naam: 'een onmogelijke kalenderdatum', datum: (new Date().getUTCFullYear() + 1) + '-02-30', status: 400, ongeldig: true }
];
for (const geval of agendaGrensgevallen) test('Agenda: aanvraag weigert ' + geval.naam + ' zonder boekingsspoor', async () => {
  const datum = geval.verleden
    ? new Date(Date.parse(VANDAAG + 'T12:00:00Z') - 7 * 86400000).toISOString().slice(0, 10)
    : geval.datum ?? agendaDatum();
  const tijd = geval.tijd ?? '09:00';
  await agendaUren({ ...(geval.uren || {}), ...(geval.blokkeer ? { blokkeer: datum } : {}) });
  if (!geval.ongeldig) {
    const vrij = await agendaSlots(datum);
    assert.equal(vrij.status, 200);
    if (geval.leeg) assert.deepEqual(vrij.body.tijden, []);
    else {
      assert.deepEqual(vrij.body.tijden, ['09:00', '10:00']);
      assert.equal(vrij.body.tijden.includes(tijd), false, 'de gevraagde start is werkelijk niet aangeboden');
    }
  }
  const [voor, bordVoor] = await Promise.all([agendaMijn(), agendaBord()]);
  const aanvraag = await agendaVraag(datum, tijd);
  const [na, bordNa] = await Promise.all([agendaMijn(), agendaBord()]);
  assert.equal(aanvraag.status, geval.status,
    geval.naam + ': geen aanvraag accepteren; ontvangen boekstatus ' + (aanvraag.body.boeking?.status || 'geen'));
  assert.ok(aanvraag.body.error);
  assert.equal(aanvraag.body.boeking, undefined);
  assert.deepEqual(na, voor, 'de geweigerde aanvraag staat niet in de eigen boekingslijst');
  assert.deepEqual(bordNa.teBevestigen, bordVoor.teBevestigen, 'geen extra aanvraag op het zaakbord');
  assert.deepEqual(bordNa.zonderDatum, bordVoor.zonderDatum, 'een ongeldige datum wordt geen ongedateerde aanvraag');
});

test('Agenda: een datum zonder uur en een ongedateerde klus blijven aanvragen zonder uurcapaciteit', async () => {
  const datum = agendaDatum();
  await agendaUren({ tot: '10:00' });
  assert.deepEqual((await agendaSlots(datum)).body.tijden, ['09:00']);
  const dag = await agendaVraag(datum, undefined);
  const vrij = await agendaVraag(undefined, undefined);
  for (const uit of [dag, vrij]) {
    assert.equal(uit.status, 200);
    assert.equal(uit.body.boeking.status, 'aangevraagd');
    assert.equal(uit.body.boeking.betaalMoment, 'achteraf');
    assert.equal(uit.body.boeking.paid, false);
  }
  assert.equal(dag.body.boeking.wanneer, datum);
  assert.equal(vrij.body.boeking.wanneer, null);
  assert.deepEqual((await agendaSlots(datum)).body.tijden, ['09:00'], 'geen van beide aanvragen claimt een uur');
  const bord = await agendaBord();
  assert.ok(bord.teBevestigen.some(b => b.ref === dag.body.boeking.ref && b.datum === datum && b.tijd === null));
  assert.ok(bord.zonderDatum.some(b => b.ref === vrij.body.boeking.ref));
  assert.equal((await agendaVraag(datum, '09:00')).status, 200, 'het aangeboden uur blijft te vragen');
});

test('Agenda: ingestelde teamcapaciteit twee laat twee actieve aanvragen toe en weigert de derde', async () => {
  const datum = agendaDatum(), tweede = await agendaLidTwee();
  await agendaUren({ tot: '10:00', capaciteit: 2 });
  assert.equal((await agendaVraag(datum, '09:00')).status, 200);
  assert.deepEqual((await agendaSlots(datum)).body.tijden, ['09:00'], 'één van twee plaatsen blijft vrij');
  assert.equal((await agendaVraag(datum, '09:00', tweede)).status, 200);
  assert.deepEqual((await agendaSlots(datum)).body.tijden, []);
  const voor = await agendaMijn();
  const derde = await agendaVraag(datum, '09:00');
  assert.equal(derde.status, 409); assert.equal(derde.body.boeking, undefined);
  assert.deepEqual(await agendaMijn(), voor);
  assert.equal((await agendaBord()).teBevestigen.filter(b => b.datum === datum && b.tijd === '09:00').length, 2);
});

test('Agenda: een geweigerde aanvraag geeft het tijdvak aan een volgende klant terug', async () => {
  const datum = agendaDatum(), tweede = await agendaLidTwee();
  await agendaUren({ tot: '10:00' });
  const eerste = await agendaVraag(datum, '09:00');
  assert.equal(eerste.status, 200);
  assert.deepEqual((await agendaSlots(datum)).body.tijden, []);
  const geweigerd = await api('/api/supplier/booking/status', {
    ref: eerste.body.boeking.ref, status: 'geweigerd'
  }, tok.SERENA);
  assert.equal(geweigerd.status, 200);
  assert.deepEqual((await agendaSlots(datum)).body.tijden, ['09:00']);
  const volgende = await agendaVraag(datum, '09:00', tweede);
  assert.equal(volgende.status, 200); assert.equal(volgende.body.boeking.status, 'aangevraagd');
  assert.notEqual(volgende.body.boeking.ref, eerste.body.boeking.ref);
});

test('Agenda: vrije tijden weigeren een onmogelijke kalenderdatum en een verdwenen dienst', async () => {
  await agendaUren();
  const onmogelijk = await agendaSlots((new Date().getUTCFullYear() + 1) + '-02-30');
  assert.equal(onmogelijk.status, 400); assert.equal(onmogelijk.body.tijden, undefined);
  const verdwenen = await api('/api/booking/slots', {
    supplierCode: 'SERENA', serviceId: 'bestaat-niet', date: agendaDatum()
  }, lid);
  assert.equal(verdwenen.status, 404); assert.equal(verdwenen.body.tijden, undefined);
});

test('Agenda: een dienst buiten vakwerk behoudt de bestaande aanvraagroute', async () => {
  const datum = agendaDatum();
  const vrij = await api('/api/booking/slots', { supplierCode: 'VAKISLA', serviceId: 'v1', date: datum }, lid);
  assert.equal(vrij.status, 403, 'een losse vakwerkzaak heeft deze agenda niet');
  const vraag = await api('/api/booking/request', {
    supplierCode: 'VAKISLA', serviceId: 'v1', date: datum, time: '09:15'
  }, lid);
  assert.equal(vraag.status, 200);
  assert.equal(vraag.body.boeking.supplierCode, 'VAKISLA');
  assert.equal(vraag.body.boeking.wanneer, datum + ' 09:15');
  assert.equal(vraag.body.boeking.status, 'wacht-op-betaling');
  assert.equal(vraag.body.boeking.paid, false);
});

test('Agenda: een geweigerd tijdvak stopt vóór zorgdeling, opslaan en meldingen', async () => {
  // Gerichte routefixture naast de HTTP-proeven: de echte vakwerkeigenaar
  // beoordeelt het tijdvak; spies maken ook niet-publieke neveneffecten zichtbaar.
  const effecten = [], routes = new Map();
  const zaak = { code: 'SERENA', type: 'wellness', name: 'Agenda-proef',
    services: [{ id: 'w1', name: 'Dienst', duurMin: 60, price: 85 }],
    vakUren: { dagen: [false, false, false, false, false, false, false], van: '09:00', tot: '10:00' } };
  const db = { data: {}, capsVan: () => ['services'] }, findSupplier = code => code === zaak.code ? zaak : null;
  const save = () => effecten.push('save');
  const vakwerk = require('../server/kern/vakwerk').maakVakwerk({
    db, save, findSupplier, boekingenVanZaak: () => [], ordersVanZaak: () => []
  }).vakwerk;
  require('../server/routes/member/boeken')({
    app: { post: (pad, ...handlers) => routes.set(pad, handlers.at(-1)) }, auth: () => {}, db, save,
    findSupplier, vakwerk, gegevensStop: () => false, ervaringLid: {},
    transactiesLid: { boekingenVoegToe: () => effecten.push('boeking') },
    zorgMee: () => effecten.push('zorg'), notifySupplier: () => effecten.push('melding'),
    sseToSupplier: () => effecten.push('zaak-sync'), sseToOffice: () => effecten.push('office-sync')
  });
  let status = 200, antwoord;
  const res = { status(n) { status = n; return this; }, json(b) { antwoord = b; return this; } };
  await routes.get('/api/booking/request')({ session: { tier: 'rtg' }, body: {
    supplierCode: 'SERENA', serviceId: 'w1', date: dagNa(90), time: '09:00'
  } }, res);
  assert.equal(status, 409); assert.equal(antwoord.code, 'tijdvak-niet-vrij');
  assert.deepEqual(effecten, [], 'geen zorginzage/deling, boeking, save of melding bij de weigering');
});

/* Voorafbetaling: beide onbetaalde aanvragen mogen bestaan zonder hold. De
   betaalhandeling mag maar één ervan activeren. Deze HTTP-proeven beoordelen
   aangevraagd/paid en capaciteit, geen providerafschrijving of finaliteit. */
async function agendaVoorafTwee() {
  const tweede = await agendaLidTwee(), datum = agendaDatum();
  await agendaUren({ tot: '10:00' });
  const instellingen = await api('/api/supplier/settings', {
    ordersOpen: true, opties: { betaalVooraf: true }
  }, tok.SERENA);
  assert.equal(instellingen.status, 200);
  assert.equal(instellingen.body.settings.opties.betaalVooraf, true);
  const tokens = [lid, tweede], notities = ['A', 'B'].map(x => 'Agenda-vooraf-' + datum + '-' + x);
  for (const token of tokens) {
    const vrij = await agendaSlots(datum, token);
    assert.equal(vrij.status, 200); assert.equal(vrij.body.duurMin, 60);
    assert.deepEqual(vrij.body.tijden, ['09:00'], 'beide klanten lezen dezelfde laatste vrije tijd');
  }
  const boekingen = [];
  for (const [i, token] of tokens.entries()) {
    const vraag = await agendaVraag(datum, '09:00', token, notities[i]);
    assert.equal(vraag.status, 200);
    const b = vraag.body.boeking;
    assert.ok(b.ref);
    assert.equal(b.betaalMoment, 'vooraf');
    assert.equal(b.status, 'wacht-op-betaling'); assert.equal(b.paid, false);
    assert.equal(b.wanneer, datum + ' 09:00'); assert.equal(b.note, notities[i]);
    assert.equal(JSON.stringify(vraag.body).includes(notities[1 - i]), false);
    boekingen.push(b);
  }
  assert.notEqual(boekingen[0].ref, boekingen[1].ref);
  assert.deepEqual((await agendaSlots(datum)).body.tijden, ['09:00'], 'wachtende aanvragen houden nog geen uur bezet');
  const bord = await agendaBord();
  assert.equal(bord.teBevestigen.filter(b => b.datum === datum && b.tijd === '09:00').length, 0);
  return { datum, tokens, notities, boekingen };
}

async function agendaVoorafUitkomst(proef, antwoorden) {
  const [mijnA, mijnB, bord, na] = await Promise.all([
    agendaMijn(proef.tokens[0]), agendaMijn(proef.tokens[1]), agendaBord(), agendaSlots(proef.datum)
  ]);
  const eigen = [mijnA, mijnB].map((mijn, i) => {
    assert.equal(JSON.stringify(mijn).includes(proef.notities[1 - i]), false);
    assert.equal(mijn.boekingen.some(b => b.ref === proef.boekingen[1 - i].ref), false);
    const gevonden = mijn.boekingen.filter(b => b.ref === proef.boekingen[i].ref);
    assert.equal(gevonden.length, 1, 'iedere aanvraag blijft uitsluitend in de eigen boekingslijst');
    assert.equal(gevonden[0].note, proef.notities[i]);
    assert.equal(gevonden[0].wanneer, proef.datum + ' 09:00');
    assert.equal(JSON.stringify(antwoorden[i].body).includes(proef.notities[1 - i]), false);
    if (antwoorden[i].body.boeking) assert.equal(antwoorden[i].body.boeking.ref, proef.boekingen[i].ref);
    return gevonden[0];
  });
  const actief = bord.binnenkort.filter(b => b.datum === proef.datum && b.tijd === '09:00' &&
    ['aangevraagd', 'bevestigd'].includes(b.status));
  assert.equal(actief.length, 1, 'capaciteit 1 na voorafbetaling; HTTP-uitkomsten: ' +
    JSON.stringify(antwoorden.map(x => ({ status: x.status, boekstatus: x.body.boeking?.status, paid: x.body.boeking?.paid }))));
  assert.deepEqual(antwoorden.map(x => x.status).sort(), [200, 409]);
  const winnaar = antwoorden.findIndex(x => x.status === 200), verliezer = 1 - winnaar;
  assert.equal(antwoorden[winnaar].body.boeking.status, 'aangevraagd', 'betaling is nog geen bevestiging');
  assert.equal(antwoorden[winnaar].body.boeking.paid, true);
  assert.ok(antwoorden[verliezer].body.error);
  assert.equal(antwoorden[verliezer].body.boeking, undefined);
  assert.equal(eigen[winnaar].status, 'aangevraagd'); assert.equal(eigen[winnaar].paid, true);
  assert.equal(eigen[verliezer].status, 'wacht-op-betaling'); assert.equal(eigen[verliezer].paid, false);
  assert.equal(actief[0].ref, proef.boekingen[winnaar].ref);
  assert.deepEqual(bord.teBevestigen.filter(b => b.datum === proef.datum && b.tijd === '09:00').map(b => b.ref),
    [proef.boekingen[winnaar].ref]);
  assert.equal(na.status, 200); assert.deepEqual(na.body.tijden, []);
}

test('Agenda: voorafbetaling weigert de tweede klant nadat de eerste hetzelfde laatste tijdvak activeert', async () => {
  const proef = await agendaVoorafTwee();
  assert.deepEqual((await agendaSlots(proef.datum, proef.tokens[1])).body.tijden, ['09:00'], 'voor de betaling is het uur nog vrij');
  const eerste = await api('/api/booking/pay', { ref: proef.boekingen[0].ref }, proef.tokens[0]);
  assert.equal(eerste.status, 200);
  assert.equal(eerste.body.boeking.ref, proef.boekingen[0].ref);
  assert.equal(eerste.body.boeking.status, 'aangevraagd'); assert.equal(eerste.body.boeking.paid, true);
  const naEerste = await agendaSlots(proef.datum, proef.tokens[1]);
  assert.equal(naEerste.status, 200); assert.deepEqual(naEerste.body.tijden, [], 'na A is het uur aantoonbaar bezet');
  const tweede = await api('/api/booking/pay', { ref: proef.boekingen[1].ref }, proef.tokens[1]);
  await agendaVoorafUitkomst(proef, [eerste, tweede]);
});

test('Agenda: gelijktijdige voorafbetalingen activeren hoogstens één klant op hetzelfde laatste tijdvak', async () => {
  const proef = await agendaVoorafTwee();
  const antwoorden = await Promise.all(proef.tokens.map((token, i) =>
    api('/api/booking/pay', { ref: proef.boekingen[i].ref }, token)));
  await agendaVoorafUitkomst(proef, antwoorden);
});

test('Agenda: achterafbetaling telt de eigen actieve aanvraag niet opnieuw als capaciteitsclaim', async () => {
  const datum = agendaDatum();
  await agendaUren({ tot: '10:00' });
  assert.deepEqual((await agendaSlots(datum)).body.tijden, ['09:00'], 'voor de aanvraag is het uur vrij');
  const vraag = await agendaVraag(datum, '09:00');
  assert.equal(vraag.status, 200);
  const ref = vraag.body.boeking.ref;
  assert.equal(vraag.body.boeking.betaalMoment, 'achteraf');
  assert.equal(vraag.body.boeking.status, 'aangevraagd'); assert.equal(vraag.body.boeking.paid, false);
  assert.deepEqual((await agendaSlots(datum)).body.tijden, []);
  const betaald = await api('/api/booking/pay', { ref }, lid);
  assert.equal(betaald.status, 200); assert.equal(betaald.body.boeking.ref, ref);
  assert.equal(betaald.body.boeking.status, 'aangevraagd'); assert.equal(betaald.body.boeking.paid, true);
  assert.deepEqual((await agendaBord()).teBevestigen.filter(b => b.datum === datum).map(b => b.ref), [ref]);
  assert.deepEqual((await agendaSlots(datum)).body.tijden, []);
});

for (const grens of ['gesloten zaak', 'geblokkeerde dag']) {
  test('Agenda: voorafbetaling weigert een inmiddels ' + grens + ' via HTTP zonder boekingswijziging', async () => {
    const proef = await agendaVoorafTwee();
    const wijzig = grens === 'gesloten zaak'
      ? await api('/api/supplier/settings', { ordersOpen: false }, tok.SERENA)
      : await api('/api/supplier/vak/uren-zet', { blokkeer: proef.datum }, tok.SERENA);
    assert.equal(wijzig.status, 200);
    const [voor, bordVoor] = await Promise.all([agendaMijn(), agendaBord()]);
    const nee = await api('/api/booking/pay', { ref: proef.boekingen[0].ref }, lid);
    assert.equal(nee.status, 409); assert.ok(nee.body.error); assert.equal(nee.body.boeking, undefined);
    assert.deepEqual(await agendaMijn(), voor);
    assert.deepEqual(await agendaBord(), bordVoor);
  });
}

test('Agenda: voorafbetaling van een klus zonder uur claimt geen gesloten dagcapaciteit', async () => {
  const datum = agendaDatum();
  await agendaUren({ tot: '10:00' });
  assert.deepEqual((await agendaSlots(datum)).body.tijden, ['09:00'], 'open heeft deze dag wel een uur');
  await agendaUren({ dagen: [false, false, false, false, false, false, false] });
  const zet = await api('/api/supplier/settings', { opties: { betaalVooraf: true } }, tok.SERENA);
  assert.equal(zet.status, 200);
  for (const dag of [undefined, datum]) {
    const vraag = await agendaVraag(dag, undefined);
    assert.equal(vraag.status, 200); assert.equal(vraag.body.boeking.status, 'wacht-op-betaling');
    const betaald = await api('/api/booking/pay', { ref: vraag.body.boeking.ref }, lid);
    assert.equal(betaald.status, 200);
    assert.equal(betaald.body.boeking.wanneer, dag || null);
    assert.equal(betaald.body.boeking.status, 'aangevraagd'); assert.equal(betaald.body.boeking.paid, true);
  }
  assert.deepEqual((await agendaSlots(datum)).body.tijden, []);
});

test('Agenda: betalen van een dienst buiten vakwerk behoudt het eigen boekingsgedrag', async () => {
  const vraag = await api('/api/booking/request', {
    supplierCode: 'VAKISLA', serviceId: 'v1', date: agendaDatum(), time: '09:15'
  }, lid);
  assert.equal(vraag.status, 200); assert.equal(vraag.body.boeking.status, 'wacht-op-betaling');
  const betaald = await api('/api/booking/pay', { ref: vraag.body.boeking.ref }, lid);
  assert.equal(betaald.status, 200); assert.equal(betaald.body.boeking.ref, vraag.body.boeking.ref);
  assert.equal(betaald.body.boeking.status, 'aangevraagd'); assert.equal(betaald.body.boeking.paid, true);
});

function agendaBetaalFixture() {
  // Echte lidacties/agenda/facturatie/afhandelplan/punten. RAM-poort en Pay zijn
  // expliciete doubles; geen opslag-, provider- of multiworkerbewijs.
  const effecten = [], datum = dagNa(100);
  const zaak = { code: 'SERENA', name: 'Agenda-proef', type: 'wellness', settings: { ordersOpen: true },
    services: [{ id: 'w1', name: 'Behandeling', duurMin: 60, price: 85 }],
    vakUren: { dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '10:00', capaciteit: 1 } };
  const boeking = { ref: 'AGENDA-EIGEN', supplierCode: zaak.code, supplierName: zaak.name,
    customerKey: 'lid:eigen', customerTier: 'rtg', customerCodename: 'EIGEN', service: { ...zaak.services[0] }, price: 85,
    wanneer: datum + ' 09:00', betaalMoment: 'vooraf', status: 'wacht-op-betaling', paid: false,
    at: new Date().toISOString() };
  const db = { data: { boekingen: [boeking], suppliers: [zaak], punten: {}, payIdem: {}, payIdemAfdruk: {},
    facturen: [], factuurTeller: 0 } };
  const bewerkCollectie = (typen, werk, opties) => {
    assert.equal(opties.duurzaam, true);
    const w = Object.fromEntries(Object.keys(typen).map(k => [k, structuredClone(db.data[k])]));
    const meta = { bestaat: Object.fromEntries(Object.keys(typen).map(k => [k, Object.hasOwn(db.data, k)])) };
    const r = werk(w, meta);
    assert.equal(typeof r?.then, 'undefined', 'geen async collectiecallback');
    if (!r.error) {
      const nieuw = w.facturen && w.facturen.length > db.data.facturen.length;
      Object.assign(db.data, w);
      if (nieuw) effecten.push('factuur');
    }
    return r;
  };
  const findSupplier = code => db.data.suppliers.find(s => s.code === code);
  const tel = naam => () => { effecten.push(naam); return 0; };
  const save = tel('save'), crypto = require('node:crypto');
  const vakwerk = require('../server/kern/vakwerk').maakVakwerk({ db, save, findSupplier, crypto, bewerkCollectie,
    boekingenVanZaak: code => db.data.boekingen.filter(b => b.supplierCode === code), ordersVanZaak: () => [] }).vakwerk;
  const pay = require('../server/kern/pay/zaakbetaling')({ schoon: x => x, d: () => db.data });
  pay.betaalZaak = async (a, o) => {
    effecten.push('pay');
    const r = { ok: true, betaaldCenten: a.centen, bijgelegdCenten: a.bijlageCenten, afhandeling: o.afhandeling, zaakRef: a.ref };
    const key = 'zaakbetaling:' + a.codenaam + ':' + a.idem;
    db.data.payIdem[key] = r;
    db.data.payIdemAfdruk[key] = ['zaakbetaling', a.codenaam, a.supplierCode, a.centen, a.bijlageCenten].join('|');
    return r;
  };
  const facturatie = require('../server/kern/facturatie').maakFacturatie({ db, save, crypto, findSupplier, bewerkCollectie });
  const bestand = path.resolve(__dirname, '../server/kern/lidacties.js');
  const echtRequire = require('node:module').createRequire(bestand), module = { exports: {} };
  require('node:vm').runInNewContext(fs.readFileSync(bestand, 'utf8'), { module, Date, require(id) {
    if (id === '../db') return { bewerkCollectie, boekingMetRef: ref => db.data.boekingen.find(b => b.ref === ref) };
    if (['./lidacties/bestellen', './lidacties/rekening', './lidacties/ritten'].includes(id)) return () => ({});
    return echtRequire(id);
  } }, { filename: bestand });
  const acties = module.exports({ db, save, crypto, findSupplier, vakwerk, pay, liveCodename: () => 'EIGEN',
    pasTegoedToe: tel('tegoed'), herstelTegoed: tel('herstel'), ledenvoordeelVoor: tel('voordeel'),
    zorgContact: tel('contact'), facturatie,
    notifySupplier: tel('melding'), sseToSupplier: tel('zaak-sync'), sseToOffice: tel('office-sync') });
  const session = { key: boeking.customerKey, tier: 'rtg' };
  return { get boeking() { return db.data.boekingen[0]; }, get zaak() { return db.data.suppliers[0]; },
    db, vakwerk, datum, effecten, session,
    betaal: () => acties.betaalBoekingVoor(session, { ref: boeking.ref }, { actueel: () => true }) };
}

const agendaBetaalWeigeringen = [
  { naam: 'een bezet uur', status: 409, code: 'tijdvak-niet-vrij', wijzig(p) {
    p.db.data.boekingen.push({ ...p.boeking, ref: 'AGENDA-ANDER', customerKey: 'lid:ander', status: 'aangevraagd', paid: true });
  } },
  { naam: 'een gesloten zaak', status: 409, code: 'zaak-gesloten', wijzig(p) { p.zaak.settings.ordersOpen = false; } },
  { naam: 'een verdwenen zaak', status: 404, code: 'zaak-ontbreekt', wijzig(p) { p.zaak.code = 'VERDWENEN'; } },
  { naam: 'een verdwenen dienst', status: 404, code: 'dienst-ontbreekt', wijzig(p) { p.zaak.services = []; } },
  { naam: 'gewijzigde openingstijden', status: 409, code: 'tijdvak-niet-vrij', wijzig(p) {
    p.zaak.vakUren.van = '10:00'; p.zaak.vakUren.tot = '11:00';
  } },
  { naam: 'een inmiddels korter aangeboden dienst', status: 409, code: 'dienstduur-gewijzigd', wijzig(p) {
    p.boeking.service.duurMin = 120; p.zaak.services[0].duurMin = 120; p.zaak.vakUren.tot = '11:00';
    assert.deepEqual(p.vakwerk.slots(p.zaak.code, 'w1', p.datum).tijden, ['09:00'], 'de oorspronkelijke lange aanvraag paste');
    p.zaak.services[0].duurMin = 60; p.zaak.vakUren.tot = '10:00';
    assert.deepEqual(p.vakwerk.slots(p.zaak.code, 'w1', p.datum).tijden, ['09:00'], 'alleen het kortere aanbod past nu nog');
  } },
  { naam: 'een aanvraag ouder dan dertig minuten', status: 410, wijzig(p) {
    p.boeking.at = new Date(Date.now() - 31 * 60000).toISOString();
  } },
  { naam: 'een vreemde eigenaar', status: 404, wijzig(p) { p.session.key = 'lid:ander'; } },
  { naam: 'een geannuleerde aanvraag', status: 409, wijzig(p) { p.boeking.status = 'geannuleerd'; } }
];
for (const grens of agendaBetaalWeigeringen) test('Agenda: betaalactivatie stopt vóór alle effecten bij ' + grens.naam, async () => {
  const p = agendaBetaalFixture();
  grens.wijzig(p);
  const voor = structuredClone(p.db.data), zaakVoor = structuredClone(p.zaak);
  const uit = await p.betaal();
  assert.equal(uit.status, grens.status); assert.ok(uit.error);
  if (grens.code) assert.equal(uit.code, grens.code);
  assert.deepEqual(p.db.data, voor); assert.deepEqual(p.zaak, zaakVoor);
  assert.deepEqual(p.effecten, [], 'geen tegoed, voordeel, punten, contact, save, factuur of melding');
});

test('Agenda: vrije betaalactivatie voert dezelfde effectentellers uit en herhaling verandert niets', async () => {
  const p = agendaBetaalFixture();
  p.boeking.at = new Date(Date.now() - 29 * 60000).toISOString();
  assert.equal((await p.betaal()).ok, true); assert.equal(p.boeking.status, 'aangevraagd'); assert.equal(p.boeking.paid, true);
  assert.deepEqual(p.effecten, ['tegoed', 'voordeel', 'pay', 'factuur', 'contact', 'melding', 'zaak-sync', 'office-sync']);
  const voor = structuredClone(p.db.data), aantal = p.effecten.length;
  const herhaald = await p.betaal();
  assert.equal(herhaald.ok, true); assert.equal(herhaald.herhaald, true);
  assert.deepEqual(herhaald.factuur, voor.payIdem['zaakbetaling:EIGEN:boeking:AGENDA-EIGEN'].factuur);
  assert.deepEqual(p.db.data, voor); assert.equal(p.effecten.length, aantal);
});

test('Agenda: betalen van historische achterafdiensten en offertes heractiveert hun status niet', async () => {
  for (const status of ['aangevraagd', 'bevestigd', 'afgerond']) {
    const p = agendaBetaalFixture();
    Object.assign(p.boeking, { status, betaalMoment: 'achteraf', wanneer: dagNa(-7) + ' 09:00' });
    p.boeking.service.id = 'offerte-bestaand'; p.zaak.services = []; p.zaak.settings.ordersOpen = false;
    const wanneer = p.boeking.wanneer;
    assert.equal((await p.betaal()).ok, true); assert.equal(p.boeking.paid, true);
    assert.equal(p.boeking.status, status); assert.equal(p.boeking.wanneer, wanneer);
    assert.equal(p.db.data.boekingen.length, 1);
    assert.equal(p.effecten.filter(e => e === 'factuur').length, 1);
  }
});

test('Agenda: ticket huur en charter behouden hun eigen betaalactivatie bij een zaak met vakwerk', async () => {
  for (const kind of ['ticket', 'huur', 'charter']) {
    const p = agendaBetaalFixture();
    p.boeking.kind = kind; p.boeking.service.soort = kind;
    p.boeking.service.id = kind + '-eigen'; p.zaak.services = []; p.zaak.settings.ordersOpen = false;
    assert.equal((await p.betaal()).ok, true);
    assert.equal(p.boeking.status, 'aangevraagd'); assert.equal(p.boeking.paid, true);
  }
});

/* Betaalrail-tegenproeven: echte HTTP-routes, lokale testwallet en zaakgrootboek.
   De bestaande accountfixture verleent alleen de testpas; keuring en opladen
   lopen door hun bestaande routes. Dit bewijst geen externe providerbetaling,
   crashherstel of capaciteit tussen verschillende serverprocessen. */
let boekRailLidNummer = 0;
async function boekRailLid(opladen = true) {
  const naam = 'boekrail-' + (++boekRailLidNummer), email = naam + '@toets.example';
  const reg = await api('/api/auth/register', { name: naam, email, phone: '0612345699',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(reg.status, 200, JSON.stringify(reg.body));
  assert.equal(reg.body.state.user.tier, 'guest');
  maakBetaaldRtgTestaccount(TMP, email);
  const token = reg.body.token;
  await require('./helper').keurLidGoed(base, token, reg.body.state.user.codename, '1990-01-01');
  const voor = await api('/api/pay/overzicht', {}, token);
  assert.equal(voor.status, 200); assert.equal(voor.body.saldo, 0, 'een eigen verse wallet');
  if (!opladen) return token;
  const op = await api('/api/pay/oplaad', { centen: 20000, idem: naam + '-oplaad' }, token);
  assert.equal(op.status, 200, JSON.stringify(op.body));
  const na = await api('/api/pay/overzicht', {}, token);
  assert.equal(na.status, 200); assert.equal(na.body.saldo, 20000, 'vulling staat werkelijk in het lokale grootboek');
  return token;
}
async function boekRailVraag(token, serviceId = 'w1') {
  const datum = agendaDatum();
  await agendaUren({ tot: '10:00' });
  const zet = await api('/api/supplier/settings', { ordersOpen: true, opties: { betaalVooraf: true } }, tok.SERENA);
  assert.equal(zet.status, 200); assert.equal(zet.body.settings.opties.betaalVooraf, true);
  const dienst = (await agendaBord()).aanbod.find(x => x.id === serviceId);
  assert.ok(dienst && dienst.price > 0, 'de gekozen dienst staat in het echte aanbod van de zaak');
  const slots = await api('/api/booking/slots', { supplierCode: 'SERENA', serviceId, date: datum }, token);
  assert.equal(slots.status, 200); assert.deepEqual(slots.body.tijden, ['09:00']);
  const r = await api('/api/booking/request', { supplierCode: 'SERENA', serviceId, date: datum,
    time: '09:00', note: 'Eigen betaalrailaanvraag ' + datum }, token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.boeking.price, dienst.price);
  assert.equal(r.body.boeking.status, 'wacht-op-betaling'); assert.equal(r.body.boeking.paid, false);
  return r.body.boeking;
}
async function boekRailStand(token, b) {
  const [lidPay, zaakPay, punten, facturen, meldingen, mijn] = await Promise.all([
    api('/api/pay/overzicht', {}, token), api('/api/supplier/pay/overzicht', {}, tok.SERENA),
    api('/api/punten', {}, token), api('/api/supplier/facturen/mijn', {}, tok.SERENA),
    api('/api/supplier/notifications', {}, tok.SERENA), api('/api/bookings/mine', {}, token)
  ]);
  for (const r of [lidPay, zaakPay, punten, facturen, meldingen, mijn])
    assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(Number.isSafeInteger(lidPay.body.saldo) && Number.isSafeInteger(zaakPay.body.saldo));
  assert.ok(Array.isArray(facturen.body.verkocht) && Array.isArray(meldingen.body.notifications));
  return {
    lidCenten: lidPay.body.saldo, zaakCenten: zaakPay.body.saldo,
    lidGeld: lidPay.body.geschiedenis, zaakGeld: zaakPay.body.boekingen, punten: punten.body,
    facturen: facturen.body.verkocht.filter(x => x.ref === b.ref),
    meldingen: meldingen.body.notifications.filter(x => String(x.body || '').includes(b.wanneer)),
    boeking: mijn.body.boekingen.find(x => x.ref === b.ref) || null
  };
}
async function boekRailFactuur(token, b) {
  const eind = Date.now() + 15000;
  for (;;) {
    const stand = await boekRailStand(token, b);
    if (stand.facturen.length) return stand;
    assert.ok(Date.now() < eind, 'de betaalde boeking krijgt een factuur op haar eigen referentie');
    await new Promise(resolve => setTimeout(resolve, 25));
  }
}
function boekRailEenBetaling(voor, na, b) {
  const centen = Math.round(b.price * 100);
  assert.ok(centen > 0);
  assert.equal(b.puntenKorting || 0, 0, 'de verse fixture heeft geen verzilverd tegoed');
  assert.equal(b.regieKorting || 0, 0, 'deze zaak heeft in deze fixture geen ingestelde ledenkorting');
  assert.equal(na.lidCenten, voor.lidCenten - centen, 'de wallet daalt exact met de gekozen dienstprijs');
  assert.equal(na.zaakCenten, voor.zaakCenten + centen, 'de zaak ontvangt exact dezelfde dienstprijs');
  const regels = na.zaakGeld.filter(x => x.ref === b.ref && x.naar === 'partner:SERENA');
  assert.equal(regels.length, 1, 'precies één echte ontvangst op deze boekingsreferentie');
  assert.equal(regels[0].centen, centen);
}

test('Agenda: betaalrail verplaatst de dienstprijs van de eigen wallet naar de zaak', async () => {
  const token = await boekRailLid(), b = await boekRailVraag(token), voor = await boekRailStand(token, b);
  assert.deepEqual(voor.facturen, []); assert.equal(voor.punten.saldo, 0);
  const r = await api('/api/booking/pay', { ref: b.ref }, token);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.boeking.paid, true);
  assert.equal(r.body.boeking.status, 'aangevraagd', 'betaald is nog geen bevestiging door de professional');
  const na = await boekRailStand(token, b);
  boekRailEenBetaling(voor, na, r.body.boeking);
  assert.equal(na.boeking.ref, b.ref); assert.equal(na.boeking.paid, true);
  assert.equal(na.punten.saldo, Math.floor(b.price / 10));
  assert.equal((await boekRailFactuur(token, b)).facturen.length, 1);
});

test('Agenda: betaalrail herhaling en een vreemde eigenaar voegen geen afschrijving of afhandeling toe', async () => {
  const token = await boekRailLid(), ander = await boekRailLid(), b = await boekRailVraag(token);
  const voor = await boekRailStand(token, b), vreemdVoor = await boekRailStand(ander, b);
  assert.equal(vreemdVoor.boeking, null);
  const fout = await api('/api/booking/pay', { ref: b.ref }, ander);
  assert.equal(fout.status, 404); assert.equal(JSON.stringify(fout.body).includes(b.ref), false);
  assert.deepEqual(await boekRailStand(token, b), voor, 'de vreemde sessie verandert ook een onbetaalde aanvraag niet');
  assert.deepEqual(await boekRailStand(ander, b), vreemdVoor);
  const betaald = await api('/api/booking/pay', { ref: b.ref }, token);
  assert.equal(betaald.status, 200, JSON.stringify(betaald.body)); assert.equal(betaald.body.boeking.paid, true);
  const eenmaal = await boekRailFactuur(token, b), vreemdEenmaal = await boekRailStand(ander, b);
  assert.equal(eenmaal.facturen.length, 1);
  const antwoorden = await Promise.all([
    api('/api/booking/pay', { ref: b.ref }, token), api('/api/booking/pay', { ref: b.ref }, token),
    api('/api/booking/pay', { ref: b.ref }, ander)
  ]);
  for (const r of antwoorden.slice(0, 2)) {
    assert.ok(r.status === 200 || r.status === 409, 'eigen herhaling geeft de ontvangst of de bestaande al-betaaldweigering');
    if (r.status === 200) { assert.equal(r.body.boeking.ref, b.ref); assert.equal(r.body.boeking.paid, true); }
  }
  assert.equal(antwoorden[2].status, 404);
  assert.equal(JSON.stringify(antwoorden[2].body).includes(b.ref), false);
  const na = await boekRailStand(token, b), vreemdNa = await boekRailStand(ander, b);
  assert.deepEqual(na, eenmaal, 'geld, punten, eigen boeking, factuur en melding blijven exact gelijk');
  assert.deepEqual(vreemdNa, vreemdEenmaal, 'de vreemde eigenaar krijgt geen boeking of mutatie');
  boekRailEenBetaling(voor, na, betaald.body.boeking);
});

test('Agenda: betaalrail weigert geldig aanbod boven het Pay-plafond zonder betaalgevolgen', async () => {
  const token = await boekRailLid(), naam = 'Betaalrail plafondproef';
  // Pay/stand begrenst per betaling op 500000 cent; zelfs 50% ledenvoordeel
  // zou deze prijs nog boven dat plafond laten. Het aanbod zelf staat dit toe.
  const voeg = await api('/api/supplier/service', { action: 'add', name: naam, price: 10001,
    duurMin: 60, soort: 'dienst' }, tok.SERENA);
  assert.equal(voeg.status, 200, JSON.stringify(voeg.body));
  const dienst = voeg.body.services.find(x => x.name === naam);
  assert.ok(dienst); assert.equal(dienst.price, 10001);
  try {
    const b = await boekRailVraag(token, dienst.id), voor = await boekRailStand(token, b);
    assert.equal(b.price, 10001); assert.deepEqual(voor.facturen, []);
    const r = await api('/api/booking/pay', { ref: b.ref }, token);
    assert.equal(r.status, 400, 'de echte Pay-bedraggrens weigert: ' + JSON.stringify(r.body));
    assert.match(r.body.error, /te groot voor RTG Pay/i, 'geen middleware-betaalstop of ontbrekend slot als vervanger');
    const na = await boekRailStand(token, b);
    assert.deepEqual(na, voor, 'geen debit, zaakcredit, punten, factuur, betaalmelding of statuswijziging');
    assert.equal(na.boeking.paid, false); assert.equal(na.boeking.status, 'wacht-op-betaling');
    const vrij = await api('/api/booking/slots', { supplierCode: 'SERENA', serviceId: dienst.id,
      date: b.wanneer.slice(0, 10) }, token);
    assert.equal(vrij.status, 200); assert.deepEqual(vrij.body.tijden, ['09:00']);
  } finally {
    const weg = await api('/api/supplier/service', { action: 'remove', id: dienst.id }, tok.SERENA);
    assert.equal(weg.status, 200);
  }
});

/* Geïsoleerde bronfixtures bij de echte vakwerk/agenda-eigenaar. De expliciete
   actieve boekingen hieronder zijn de bron, geen HTTP-aanvragen of bewijs van
   een opgeslagen capaciteitsclaim. De echte tijdhelpers en slotcontrole blijven
   aangesloten; deze proeven simuleren geen geldrail, PG of meerdere workers. */
function agendaOverlapFixture(regels, uren = {}) {
  const datum = dagNa(100);
  const zaak = { code: 'OVERLAP-ZAAK', type: 'wellness', name: 'Overlap-proef',
    settings: { ordersOpen: true },
    services: [{ id: 'uur', name: 'Een uur', duurMin: 60, price: 85 },
      { id: 'twee-uur', name: 'Twee uur', duurMin: 120, price: 170 }],
    vakUren: { dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '11:00',
      capaciteit: 2, geblokkeerd: [], ...uren } };
  const boekingen = regels.map((r, i) => ({
    ref: 'OVERLAP-BRON-' + (i + 1), supplierCode: zaak.code, customerKey: 'overlap-lid-' + i,
    customerCodename: 'Overlapklant ' + i, wanneer: datum + ' ' + r.tijd,
    service: { ...zaak.services.find(s => s.duurMin === r.duur) },
    status: r.status, betaalMoment: 'achteraf', paid: false
  }));
  const bron = { zaak, boekingen }, voor = structuredClone(bron);
  const { vakwerk } = require('../server/kern/vakwerk').maakVakwerk({
    db: { data: {} }, findSupplier: code => code === zaak.code ? zaak : null,
    boekingenVanZaak: code => { assert.equal(code, zaak.code); return boekingen; },
    ordersVanZaak: () => [], save: () => assert.fail('beschikbaarheid beoordelen schrijft geen bron')
  });
  return { lees(tijd) {
    const slots = vakwerk.slots(zaak.code, 'twee-uur', datum);
    const aanvraag = vakwerk.controleerAanvraag(zaak.code, 'twee-uur', datum, tijd);
    assert.deepEqual(bron, voor, 'beoordelen verandert de bronboekingen en openingstijden niet');
    assert.equal(slots.ok, true); assert.equal(slots.duurMin, 120); assert.equal(slots.datum, datum);
    return { slots, aanvraag };
  } };
}

test('Agenda: overlap telt twee aansluitende uren bij capaciteit twee als één gelijktijdige bezetting', () => {
  const p = agendaOverlapFixture([
    { tijd: '09:00', duur: 60, status: 'aangevraagd' },
    { tijd: '10:00', duur: 60, status: 'bevestigd' }
  ]);
  const r = p.lees('09:00');
  assert.deepEqual(r.slots.tijden, ['09:00'], '09-10 en 10-11 laten een tweede vakpersoon vrij voor 09-11');
  assert.deepEqual(r.aanvraag, { ok: true }, 'de tweeuursafspraak mag de werkelijk vrije capaciteit gebruiken');
});

test('Agenda: overlap weigert een tweeuursafspraak bij twee werkelijk gelijktijdige boekingen', () => {
  const p = agendaOverlapFixture([
    { tijd: '09:00', duur: 60, status: 'aangevraagd' },
    { tijd: '09:00', duur: 60, status: 'bevestigd' }
  ]);
  const r = p.lees('09:00');
  assert.deepEqual(r.slots.tijden, [], 'tussen 09 en 10 zijn beide vakpersonen bezet');
  assert.equal(r.aanvraag.status, 409); assert.equal(r.aanvraag.code, 'tijdvak-niet-vrij');
});

test('Agenda: overlap telt een exact aansluitende eindtijd en starttijd niet dubbel', () => {
  const p = agendaOverlapFixture([
    { tijd: '08:00', duur: 120, status: 'bevestigd' },
    { tijd: '12:00', duur: 120, status: 'aangevraagd' }
  ], { van: '08:00', tot: '14:00', capaciteit: 1 });
  const r = p.lees('10:00');
  assert.deepEqual(r.slots.tijden, ['10:00'], '08-10 eindigt bij de start; 12-14 begint bij het einde van 10-12');
  assert.deepEqual(r.aanvraag, { ok: true });
});


test('Agenda: kosteloze dienst werkt via HTTP zonder walletgeld, factuur of dubbele afhandeling', async () => {
  const token = await boekRailLid(false), zaakToken = await login('ORODOR', '1234');
  const zet = await api('/api/supplier/settings', { opties: { betaalVooraf: true } }, zaakToken);
  assert.equal(zet.status, 200);
  // De juwelier heeft een agenda: neem het eerste tijdvak dat hij zelf aanbiedt.
  let datum, tijden = [];
  for (let i = 0; i < 7 && !tijden.length; i++) {
    datum = agendaDatum();
    const vrij = await api('/api/booking/slots', { supplierCode: 'ORODOR', serviceId: 'j1', date: datum }, token);
    assert.equal(vrij.status, 200); tijden = vrij.body.tijden;
  }
  assert.ok(tijden.length, 'binnen een week heeft de juwelier een vrij tijdvak');
  const vraag = await api('/api/booking/request', { supplierCode: 'ORODOR', serviceId: 'j1',
    date: datum, time: tijden[0] }, token);
  assert.equal(vraag.status, 200); assert.equal(vraag.body.boeking.price, 0);
  const ref = vraag.body.boeking.ref;
  async function stand() {
    const [lidPay, zaakPay, facturen, mijn] = await Promise.all([
      api('/api/pay/overzicht', {}, token), api('/api/supplier/pay/overzicht', {}, zaakToken),
      api('/api/supplier/facturen/mijn', {}, zaakToken), api('/api/bookings/mine', {}, token)
    ]);
    for (const r of [lidPay, zaakPay, facturen, mijn]) assert.equal(r.status, 200);
    return { saldo: lidPay.body.saldo, geld: lidPay.body.geschiedenis,
      zaakSaldo: zaakPay.body.saldo, zaakGeld: zaakPay.body.boekingen,
      facturen: facturen.body.verkocht, boeking: mijn.body.boekingen.find(x => x.ref === ref) };
  }
  const voor = await stand(); assert.equal(voor.saldo, 0); assert.equal(voor.boeking.paid, false);
  const uit = await api('/api/booking/pay', { ref }, token);
  assert.equal(uit.status, 200, JSON.stringify(uit.body)); assert.equal(uit.body.boeking.paid, true);
  assert.equal(uit.body.boeking.status, 'aangevraagd'); assert.equal(uit.body.factuurVereist, false);
  assert.equal(uit.body.factuurOpen, false); assert.equal(uit.body.factuur, null);
  const na = await stand();
  for (const k of ['saldo', 'geld', 'zaakSaldo', 'zaakGeld', 'facturen']) assert.deepEqual(na[k], voor[k], k);
  const nog = await api('/api/booking/pay', { ref }, token);
  assert.equal(nog.status, 200); assert.equal(nog.body.herhaald, true); assert.equal(nog.body.factuurVereist, false);
  assert.deepEqual(await stand(), na, 'dezelfde boeking, geen extra uitvoering');
});

for (const prijs of [undefined, null, '0', false, -1, NaN, Infinity, 0.001])
  test('Agenda: ongeldige of afgerond lege prijs is geen kosteloze boeking: ' + String(prijs), async () => {
    const p = agendaBetaalFixture(); p.boeking.price = prijs;
    const r = await p.betaal();
    assert.equal(r.status, 400); assert.ok(r.error); assert.equal(r.factuurVereist, undefined);
    assert.equal(p.boeking.paid, false); assert.equal(p.boeking.betaalClaim.fase, 'betaling');
    assert.deepEqual(p.effecten, [], 'geen Pay, voordeel, factuur of kennisgeving');
    assert.deepEqual(p.db.data.payIdem, {}); assert.deepEqual(p.db.data.facturen, []); assert.equal(p.db.data.factuurTeller, 0);
    const voor = structuredClone(p.db.data);
    assert.equal((await p.betaal()).status, 503, 'een oude pending claim wordt niet stil vrijgegeven');
    assert.deepEqual(p.db.data, voor); assert.deepEqual(p.effecten, []);
  });
