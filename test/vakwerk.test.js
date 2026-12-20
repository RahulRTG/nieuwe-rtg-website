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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vak-'));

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
  const boek = await api('/api/booking/request', { supplierCode: 'FUEGO', serviceId: 's1', date: VANDAAG, time: '19:00' }, lid);
  assert.equal(boek.status, 200);
  const ref = boek.body.boeking.ref;
  // deze chef rekent vooraf af; pas na betaling is het een echte aanvraag
  await api('/api/booking/pay', { ref }, lid);
  const b = await api('/api/supplier/vak/bord', {}, tok.FUEGO);
  assert.ok(b.body.teBevestigen.some(x => x.ref === ref), 'de aanvraag wacht op bevestiging');
  assert.ok(b.body.vandaag.some(x => x.ref === ref && x.tijd === '19:00'), 'en staat op het vandaag-bord');
  assert.equal(b.body.kpi.openAanvragen, 1);
  // op codenaam, niet op echte naam
  const rij = b.body.vandaag.find(x => x.ref === ref);
  assert.ok(rij.klant && !/Vak Lid/.test(rij.klant), 'de klant staat op codenaam');
});

test('3. bevestigen telt de bezetting; de betaalde omzet en de boek-cijfers kloppen', async () => {
  const boek = await api('/api/booking/request', { supplierCode: 'FUEGO', serviceId: 's3', date: VANDAAG, time: '11:00' }, lid);
  const ref = boek.body.boeking.ref;
  await api('/api/booking/pay', { ref }, lid);
  const voor = await api('/api/supplier/vak/bord', {}, tok.FUEGO);
  assert.ok(voor.body.teBevestigen.some(x => x.ref === ref), 'betaald en nog niet bevestigd: in de wachtlijst');
  // de chef bevestigt
  const bev = await api('/api/supplier/booking/status', { ref, status: 'bevestigd' }, tok.FUEGO);
  assert.equal(bev.status, 200);
  const b = await api('/api/supplier/vak/bord', {}, tok.FUEGO);
  assert.ok(b.body.kpi.bezetUurVandaag >= 2, 's3 duurt 120 min, dus minstens 2 uur bezetting vandaag');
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
  // een vaste dag ver in de toekomst die op een dinsdag valt: 2027-01-05
  const datum = '2027-01-05';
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
  // zet alleen maandag open; 2027-01-05 is een dinsdag -> dicht
  await api('/api/supplier/vak/uren-zet', { dagen: [false, true, false, false, false, false, false], van: '09:00', tot: '17:00' }, tok.SERENA);
  const slots = await api('/api/booking/slots', { supplierCode: 'SERENA', serviceId: 'w1', date: '2027-01-05' }, lid);
  assert.equal(slots.status, 200);
  assert.equal(slots.body.tijden.length, 0, 'op een gesloten dag zijn er geen vrije tijden');
  // en de tegenproef: op de open maandag ervoor zijn er wel tijden, anders zegt de nul hierboven niets
  const maandag = await api('/api/booking/slots', { supplierCode: 'SERENA', serviceId: 'w1', date: '2027-01-04' }, lid);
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
const agendaDatum = () => new Date(Date.parse(VANDAAG + 'T12:00:00Z') + (++agendaDag) * 86400000)
  .toISOString().slice(0, 10);
async function agendaUren(extra = {}) {
  const instellingen = await api('/api/supplier/settings', { ordersOpen: true, opties: { betaalVooraf: false } }, tok.SERENA);
  assert.equal(instellingen.status, 200);
  assert.equal(instellingen.body.settings.opties.betaalVooraf, false);
  const uren = await api('/api/supplier/vak/uren-zet', {
    dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '11:00', capaciteit: 1, ...extra
  }, tok.SERENA);
  assert.equal(uren.status, 200);
  assert.equal(uren.body.uren.capaciteit, 1);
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
  { naam: 'een verkeerd gevormde datum', datum: 'geen-datum', status: 400, ongeldig: true },
  { naam: 'een onmogelijke kalenderdatum', datum: (new Date().getUTCFullYear() + 1) + '-02-30', status: 400, ongeldig: true }
];
for (const geval of agendaGrensgevallen) test('Agenda: aanvraag weigert ' + geval.naam + ' zonder boekingsspoor', async () => {
  const datum = geval.verleden
    ? new Date(Date.parse(VANDAAG + 'T12:00:00Z') - 7 * 86400000).toISOString().slice(0, 10)
    : geval.datum || agendaDatum();
  const tijd = geval.tijd || '09:00';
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
