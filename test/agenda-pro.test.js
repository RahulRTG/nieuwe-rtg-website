/* De pro-laag van de agenda: herhalingen die goed uitrollen, uitnodigen op
   codenaam (nooit een echte naam in beeld), ja/nee dat bij de organisator
   terugkomt, ICS-export met RRULE, en de eerlijke sluitregels. Draai los:
   node --test test/agenda-pro.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let srv, base, lidA, lidB, codeB, codeA;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-agenda-'));

function api(pad, body, token) {
  return fetch(base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}
let seq = 0;
async function lid() {
  const u = (Date.now() + (++seq)).toString().slice(-8);
  const reg = await api('/api/auth/register', { name: 'Agendalid ' + seq, email: 'ag' + u + '@x.nl',
    phone: '06' + u, password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(reg.status, 200);
  assert.equal(reg.body.state.user.tier, 'guest', 'een registratie verleent zelf geen betaalde pas');
  maakBetaaldRtgTestaccount(TMP, 'ag' + u + '@x.nl');
  const st = await api('/api/state', {}, reg.body.token);
  assert.equal(st.status, 200);
  return { token: reg.body.token, codenaam: st.body.state.user.codename };
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  const a = await lid(); const b = await lid();
  lidA = a.token; lidB = b.token; codeA = a.codenaam; codeB = b.codenaam;
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. herhalingen rollen uit in het bereik; de 31e klemt in een korte maand', async () => {
  const w = await api('/api/agenda/bewaar', { titel: 'Weekstart', datum: '2026-08-03', tijd: '09:00',
    herhaal: 'week', herhaalTot: '2026-08-31' }, lidA);
  assert.equal(w.status, 200);
  await api('/api/agenda/bewaar', { titel: 'Maandafsluiting', datum: '2026-08-31', herhaal: 'maand' }, lidA);
  const r = await api('/api/agenda/bereik', { van: '2026-08-01', tot: '2026-10-31' }, lidA);
  assert.equal(r.status, 200);
  const weekstarts = r.body.items.filter(x => x.titel === 'Weekstart').map(x => x.datum);
  assert.deepEqual(weekstarts, ['2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31'],
    'wekelijks, en de herhaalTot-grens telt');
  const afsluit = r.body.items.filter(x => x.titel === 'Maandafsluiting').map(x => x.datum);
  assert.deepEqual(afsluit, ['2026-08-31', '2026-09-30', '2026-10-31'],
    'de 31e klemt op 30 september in plaats van stil over te slaan');
});

test('2. uitnodigen op codenaam: kopie bij de ander, antwoord komt terug, echte namen nergens', async () => {
  const m = await api('/api/agenda/bewaar', { titel: 'Proeverij', datum: '2026-09-10', tijd: '19:00', eind: '21:00',
    plek: 'De kelder' }, lidA);
  const id = m.body.id;
  const uit = await api('/api/agenda/uitnodig', { id, codenaam: codeB }, lidA);
  assert.equal(uit.status, 200);
  assert.equal(uit.body.deelnemers[0].codenaam, codeB);
  assert.equal(uit.body.deelnemers[0].status, 'uitgenodigd');

  // B ziet de uitnodiging in het eigen bereik, met de codenaam van A als afzender
  const rb = await api('/api/agenda/bereik', { van: '2026-09-01', tot: '2026-09-30' }, lidB);
  const kopie = rb.body.items.find(x => x.titel === 'Proeverij');
  assert.ok(kopie, 'de kopie staat in de agenda van B');
  assert.equal(kopie.van, codeA, 'de afzender is een codenaam');
  assert.ok(!JSON.stringify(rb.body).includes('Agendalid'), 'geen echte naam in het hele antwoord');

  // B zegt ja; A ziet de stand per deelnemer veranderen
  const ja = await api('/api/agenda/antwoord', { id: kopie.id, ja: true }, lidB);
  assert.equal(ja.body.status, 'ja');
  const ra = await api('/api/agenda/bereik', { van: '2026-09-01', tot: '2026-09-30' }, lidA);
  const bron = ra.body.items.find(x => x.titel === 'Proeverij');
  assert.equal(bron.deelnemers[0].status, 'ja');

  // de organisator wijzigt de tijd; de kopie van B schuift mee
  await api('/api/agenda/bewaar', { id, titel: 'Proeverij', datum: '2026-09-10', tijd: '20:00' }, lidA);
  const rb2 = await api('/api/agenda/bereik', { van: '2026-09-01', tot: '2026-09-30' }, lidB);
  assert.equal(rb2.body.items.find(x => x.titel === 'Proeverij').tijd, '20:00');

  // verwijderen bij de organisator neemt de kopie mee
  await api('/api/agenda/verwijder', { id }, lidA);
  const rb3 = await api('/api/agenda/bereik', { van: '2026-09-01', tot: '2026-09-30' }, lidB);
  assert.ok(!rb3.body.items.find(x => x.titel === 'Proeverij'), 'vervallen is vervallen, ook bij B');
});

test('3. een uitnodiging bewerk je niet, en een vreemde codenaam is een nette fout', async () => {
  const m = await api('/api/agenda/bewaar', { titel: 'Diner', datum: '2026-09-12' }, lidA);
  await api('/api/agenda/uitnodig', { id: m.body.id, codenaam: codeB }, lidA);
  const rb = await api('/api/agenda/bereik', { van: '2026-09-01', tot: '2026-09-30' }, lidB);
  const kopie = rb.body.items.find(x => x.titel === 'Diner');
  const w = await api('/api/agenda/bewaar', { id: kopie.id, titel: 'Ander diner', datum: '2026-09-13' }, lidB);
  assert.equal(w.status, 400, 'een genodigde zegt ja of nee, hij herschrijft de afspraak niet');
  assert.equal((await api('/api/agenda/uitnodig', { id: m.body.id, codenaam: 'bestaat-echt-niet' }, lidA)).status, 400);
});

test('4. ICS-export: RRULE voor herhalingen, VALARM voor herinneringen, geen echte namen', async () => {
  await api('/api/agenda/bewaar', { titel: 'Kwartaal; met puntkomma', datum: '2026-10-01', tijd: '10:00',
    eind: '11:00', herhaal: 'maand', herhaalTot: '2027-03-31', herinner: 30, plek: 'Boardroom' }, lidA);
  const r = await api('/api/agenda/ics', {}, lidA);
  const ics = r.body.ics;
  assert.ok(/BEGIN:VCALENDAR/.test(ics) && /END:VCALENDAR/.test(ics));
  assert.ok(/RRULE:FREQ=MONTHLY;UNTIL=20270331/.test(ics), 'de herhaling reist mee als RRULE');
  assert.ok(/TRIGGER:-PT30M/.test(ics), 'de herinnering reist mee als VALARM');
  assert.ok(ics.includes('Kwartaal\\; met puntkomma'), 'puntkomma netjes ontsnapt');
  assert.ok(!ics.includes('Agendalid'), 'geen echte naam in het bestand');
});

test('5. de ecosysteem-laag: een RTG-boeking verschijnt alleen-lezen met bronlabel', async () => {
  // Een echte toekomstige boeking op een gepubliceerd tijdvak. De vaste
  // kalenderdatums hierboven toetsen herhaling; hier bezit de zaak het uur.
  const cat = await api('/api/suppliers', {}, lidA);
  assert.equal(cat.status, 200);
  const zaak = (cat.body.suppliers || []).find(s => (s.services || []).length);
  assert.ok(zaak, 'de seed hoort een dienstenzaak te leveren; zonder boeking bewijst de proef niets');
  const roster = await api('/api/supplier/roster', { code: zaak.code });
  assert.equal(roster.status, 200);
  const manager = (roster.body.staff || []).find(x => x.role === 'manager');
  assert.ok(manager);
  const login = await api('/api/supplier/login', { code: zaak.code, staffId: manager.id, pin: '1234' });
  assert.equal(login.status, 200); assert.ok(login.body.token);
  const uren = await api('/api/supplier/vak/uren-zet', {
    dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '18:00', capaciteit: 1
  }, login.body.token);
  assert.equal(uren.status, 200);
  const datum = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const slots = await api('/api/booking/slots', { supplierCode: zaak.code, serviceId: zaak.services[0].id,
    date: datum }, lidA);
  assert.equal(slots.status, 200); assert.ok(slots.body.tijden.length);
  const tijd = slots.body.tijden[0];
  const b = await api('/api/booking/request', { supplierCode: zaak.code, serviceId: zaak.services[0].id,
    date: datum, time: tijd }, lidA);
  assert.equal(b.status, 200, 'de boeking moet werkelijk zijn aangelegd');
  const voor = await api('/api/bookings/mine', {}, lidA);
  assert.equal(voor.status, 200);
  const r = await api('/api/agenda/bereik', { van: datum, tot: datum }, lidA);
  assert.equal(r.status, 200);
  const eco = (r.body.ecosysteem || []).find(x => x.ref === b.body.boeking.ref);
  assert.ok(eco, 'de boeking staat in de agenda-laag');
  assert.equal(eco.bron, 'boeking');
  assert.equal(eco.datum, datum);
  assert.equal(eco.tijd, tijd);
  const na = await api('/api/bookings/mine', {}, lidA);
  assert.equal(na.status, 200);
  assert.deepEqual(na.body, voor.body, 'de agenda leest de boeking zonder haar te herschrijven');
});

test('9. uitnodiging, verplaatsing, antwoord en vervallen: bewaard bericht, en een nieuwe tijd vraagt opnieuw om antwoord', async () => {
  const bel = async (tok) => ((await api('/api/notifications', {}, tok)).body.notifications || []).map(n => n.title);
  const tel = async (tok, t) => (await bel(tok)).filter(x => x === t).length;
  const stand = async (tok) => (await api('/api/agenda/bereik', { van: '2027-05-01', tot: '2027-05-31' }, tok)).body.items.find(x => x.titel === 'Lunch');
  const { id } = (await api('/api/agenda/bewaar', { titel: 'Lunch', datum: '2027-05-10', tijd: '12:00' }, lidA)).body;
  await api('/api/agenda/uitnodig', { id, codenaam: codeB }, lidA);
  assert.equal(await tel(lidB, 'Uitnodiging: Lunch'), 1, 'B hoort het ook als zijn app dicht was');
  const kopie = await stand(lidB);
  const eerder = await tel(lidA, codeB + ' komt'); // toets 2 zei ook al eens ja
  await api('/api/agenda/antwoord', { id: kopie.id, ja: true }, lidB);
  await api('/api/agenda/antwoord', { id: kopie.id, ja: true, x: 1 }, lidB);
  assert.equal(await tel(lidA, codeB + ' komt') - eerder, 1, 'twee keer ja is een bericht');

  // een andere plek laat het ja staan, een andere tijd niet
  await api('/api/agenda/bewaar', { id, titel: 'Lunch', datum: '2027-05-10', tijd: '12:00', plek: 'De kade' }, lidA);
  assert.equal((await stand(lidB)).status, 'ja');
  assert.equal(await tel(lidB, 'Gewijzigd: Lunch'), 1);
  await api('/api/agenda/bewaar', { id, titel: 'Lunch', datum: '2027-05-11', tijd: '13:00', plek: 'De kade' }, lidA);
  assert.equal((await stand(lidB)).status, 'uitgenodigd');
  assert.equal((await stand(lidA)).deelnemers[0].status, 'uitgenodigd', 'ook bij de organisator is het ja weg');
  assert.equal(await tel(lidB, 'Verplaatst: Lunch'), 1);
  await api('/api/agenda/bewaar', { id, titel: 'Lunch', datum: '2027-05-11', tijd: '13:00', plek: 'De kade', x: 2 }, lidA);
  assert.equal(await tel(lidB, 'Verplaatst: Lunch') + await tel(lidB, 'Gewijzigd: Lunch'), 2, 'opslaan zonder wijziging meldt niets');
  await api('/api/agenda/verwijder', { id }, lidA);
  assert.equal(await tel(lidB, 'Vervallen: Lunch'), 1);
  assert.ok(!JSON.stringify(await bel(lidB)).includes('Agendalid'), 'geen echte naam in een bericht');
});
