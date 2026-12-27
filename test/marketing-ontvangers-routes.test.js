/* De zaak ziet een aantal, nooit wie haar post kreeg of las (MARKETING.md par.
   3.2 en 3.3), tegen een echte server en via ELKE postroute die een zaak heeft:
   verzonden, mappen, gesprekken, zoeken, een los bericht en de export, voor de
   manager en voor een medewerker. En onder de vijf ontvangers ook het aantal niet.
   Een scherm toont de stand van gisteren; de mail gaat naar wie nu aangemeld is. Ook de
   kliks: de laatste toets draait daarom dezelfde gegevens een dag later (RTG_KLOK).
   De regel zelf staat in test/rtmail-massa.test.js en test/marketing-kliks.test.js.
   Draai: node --test test/marketing-ontvangers-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, maakBetaaldRtgTestaccount } = require('./helper');
const { dagenLater } = require('./lib/zaakdagen');

let BASE, child, manager, kok;
const leden = [];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ontvangers-'));

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
const goed = async (pad, body, token) => { const r = await api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const inbox = async (l, soort) => (await goed('/api/member/rtmail/inbox', {}, l.token)).berichten.filter((m) => m.soort === soort);

const start = async (extra) => { ({ child, base: BASE } = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_STORE: 'json', SMTP_URL: '', ...extra } })); };
const lidIn = async (l) => { l.token = (await goed('/api/auth/login', { login: l.email, password: 'geheim12345', pasApp: 'rtg' })).token; };
const zaakIn = async (rol, pin) => { const { staff } = await goed('/api/supplier/roster', { code: 'KIKUNOI' });
  return (await goed('/api/supplier/login', { code: 'KIKUNOI', staffId: staff.find(rol).id, pin })).token; };
test.before(async () => {
  await start();
  for (let i = 0; i < 5; i++) {
    const email = 'ontvanger' + i + '@example.test';
    const r = await goed('/api/auth/register', { name: 'Ontvanger ' + i, email, phone: '061234570' + i,
      password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    maakBetaaldRtgTestaccount(TMP, email);
    leden.push({ email, token: r.token, adres: (await goed('/api/member/rtmail/adres', {}, r.token)).adres });
  }
  await meldAan(0, 3);
  await stopNet(child); // de eerste drie meldden zich gisteren aan
  dagenLater(TMP);
  await start();
  for (const l of leden) await lidIn(l);
  manager = await zaakIn((x) => x.role === 'manager', '1234');
  kok = await zaakIn((x) => x.role !== 'manager', '5678');
  await goed('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, manager);
});
test.after(async () => { if (child) await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

const meldAan = (van, tot) => Promise.all(leden.slice(van, tot).map((l) => goed('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, l.token)));
async function mailing(onderwerp, kern) {
  const s = await goed('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nurture', onderwerp, kern }, manager);
  const b = await goed('/api/supplier/marketing/balie/beslis', { id: s.voorstel.id, actie: 'goedkeuren' }, manager);
  return { start: s, voorstel: b.voorstel };
}
/* Alles wat een zaak via haar postroutes te lezen krijgt, als een tekst. */
async function allesVanDeZaak(token, woord) {
  const uit = {};
  uit.verzonden = await goed('/api/supplier/rtmail/verzonden', {}, token);
  uit.inbox = await goed('/api/supplier/rtmail/inbox', {}, token);
  uit.vak = await goed('/api/supplier/rtmail/vak', { map: 'in' }, token);
  uit.gesprekken = await goed('/api/supplier/rtmail/gesprekken', {}, token);
  uit.zoek = await goed('/api/supplier/rtmail/zoek', { vraag: woord }, token);
  return uit;
}
/* Een adres kent twee schrijfwijzen: het lid ziet zilveren-lynx-a2b1, in de
   opslag en in een export staat zilverenlynxa2b1 (kern/rtmail-adres.js). Wie op
   de eerste zoekt, vindt de tweede nooit; daarom gaan streepjes en punten er aan
   beide kanten uit. */
const plat = (x) => String(x).toLowerCase().replace(/[.-]/g, '');
const noemtEenLid = (x) => leden.filter((l) => plat(JSON.stringify(x)).includes(plat(l.adres.split('@')[0]))).map((l) => l.adres);

test('1. onder de vijf: nergens een getal, wel "minder dan 5"', async () => {
  const t = await goed('/api/supplier/marketing/draaiboek', { draaiboek: 'nurture' }, manager);
  assert.equal(t.aantal, null);
  assert.equal(t.aangemeld, null);
  assert.equal(t.tekst, 'Stand van gisteren: minder dan 5 aangemelde klanten in deze regel; minder dan 5 aangemeld in totaal.');
  assert.equal((await goed('/api/supplier/marketing/draaiboek', {}, manager)).aangemeld, null);
  const pr = (await goed('/api/supplier/pr/overzicht', {}, manager)).nieuwsbrief;
  assert.equal(pr.volgers, null);
  assert.equal(pr.tekst, 'minder dan 5 aangemeld (stand van gisteren)');
  assert.equal((await goed('/api/supplier/marketing/research/publiek', {}, manager)).aangemeldTekst, 'minder dan 5 aangemeld voor post (stand van gisteren)');

  const m = await mailing('Kleine kring', 'Een bericht over https://kikunoi.example/klein');
  assert.equal(m.start.aantal, null);
  assert.equal(m.voorstel.uitkomst, 'verstuurd via RTMAIL aan minder dan 5 aangemelde klanten');
  assert.equal(m.voorstel.verwijzing.bezorgd, null);
  assert.equal((await inbox(leden[0], 'zaakpost')).length, 1, 'wie aangemeld is krijgt hem gewoon');
  assert.equal((await inbox(leden[4], 'zaakpost')).length, 0);

  // de Email Analyst: kliks tellen, maar bij zo weinig ontvangers niet tonen
  const b = (await inbox(leden[1], 'zaakpost'))[0];
  assert.equal((await goed('/api/member/rtmail/klik', { bericht: b.id, url: 'https://kikunoi.example/klein' }, leden[1].token)).geteld, true);
  const k = (await goed('/api/supplier/marketing/analyse/mailkliks', {}, manager)).mails.find((x) => x.ref === m.voorstel.id);
  assert.deepEqual([k.ontvangers, k.kliks, k.perLink], [null, null, []]);
  assert.equal(k.tekst, 'kliks blijven dicht bij minder dan 5 ontvangers');
  const an = await goed('/api/supplier/marketing/analyse', {}, manager);
  assert.equal(an.resultaten.find((x) => x.id === m.voorstel.id).tekst, 'Bezorgd aan minder dan 5 aangemelde klanten.');
});

test('2. vanaf vijf een exact aantal, en via geen enkele postroute een ontvanger of leesstand', async () => {
  await meldAan(3, 5);
  const schermen = async () => [(await goed('/api/supplier/marketing/draaiboek', {}, manager)).aangemeld,
    (await goed('/api/supplier/pr/overzicht', {}, manager)).nieuwsbrief.volgers, (await goed('/api/supplier/marketing/research/publiek', {}, manager)).aangemeld];
  assert.deepEqual(await schermen(), [null, null, null], 'twee aanmeldingen van vandaag staan nergens in een scherm');
  const m = await mailing('Grote kring', 'De winterkaart staat op https://kikunoi.example/kaart');
  assert.equal(m.voorstel.uitkomst, 'verstuurd via RTMAIL aan 5 aangemelde klanten');
  const van2 = (await inbox(leden[2], 'zaakpost')).find((x) => x.onderwerp === 'Grote kring');
  // het meetlatje zelf: in een bericht dat een lid WEL noemt, vindt de zoeker hem in beide schrijfwijzen
  assert.deepEqual(noemtEenLid(van2), [leden[2].adres], 'het exemplaar van het lid noemt hem');
  assert.deepEqual(noemtEenLid({ naar: leden[2].adres.split('@')[0].replace(/-/g, '') + '@rtmail' }), [leden[2].adres]);
  await goed('/api/member/rtmail/lees', { id: van2.id }, leden[2].token);
  for (let i = 0; i < 2; i++) await goed('/api/member/rtmail/klik', { bericht: van2.id, url: 'https://kikunoi.example/kaart' }, leden[2].token);

  for (const [naam, token] of [['manager', manager], ['medewerker', kok]]) {
    const uit = await allesVanDeZaak(token, 'winterkaart');
    assert.deepEqual(noemtEenLid(uit), [], naam + ' ziet geen lid');
    const rij = uit.verzonden.berichten.filter((x) => x.onderwerp === 'Grote kring');
    assert.equal(rij.length, 1, 'een regel per mailing');
    assert.deepEqual(rij[0].massa, { aantal: 5, tekst: '5 aangemelde klanten' });
    assert.deepEqual([rij[0].naar, rij[0].gelezen], [null, null]);
    assert.equal(JSON.stringify(uit).includes(van2.id), false, naam + ' krijgt geen berichtnummer');
    // en wie het nummer toch heeft, opent er niets mee
    const d = await api('/api/supplier/rtmail/draad', { id: van2.id }, token);
    assert.notEqual(d.status, 200, JSON.stringify(d.body).slice(0, 200));
  }
  const k = (await goed('/api/supplier/marketing/analyse/mailkliks', {}, manager)).mails.find((x) => x.ref === m.voorstel.id);
  assert.deepEqual([k.ontvangers, k.kliks, k.perLink, k.tekst], [5, null, [], 'nog geen 5 kliks bij 5 ontvangers'], 'de kliks van net staan er niet');
  const e = await goed('/api/supplier/rtmail/export', { reden: 'Jaarstukken van de zaak' }, manager);
  assert.deepEqual(noemtEenLid(e), [], 'de export noemt geen ontvanger');
  const inExport = e.berichten.filter((x) => x.onderwerp === 'Grote kring');
  assert.equal(inExport.length, 1, 'maar de mailing staat er wel in, als een regel');
  assert.deepEqual([inExport[0].naar, inExport[0].massa], [null, { aantal: 5, tekst: '5 aangemelde klanten' }]);
});

test('3. het lid houdt zijn post, en wie terugschrijft wordt een gewoon gesprek', async () => {
  const b = (await inbox(leden[2], 'zaakpost')).find((x) => x.onderwerp === 'Grote kring');
  assert.match(b.tekst, /Afmelden kan altijd in Mijn Mall/);
  await goed('/api/member/rtmail/antwoord', { id: b.id, tekst: 'Graag een tafel voor twee.' }, leden[2].token);
  const uit = await allesVanDeZaak(manager, 'tafel');
  assert.deepEqual(noemtEenLid(uit), [leden[2].adres], 'alleen wie zelf schreef');
  const re = uit.inbox.berichten.find((x) => /tafel voor twee/.test(x.tekst));
  const d = await goed('/api/supplier/rtmail/draad', { id: re.id }, manager);
  assert.deepEqual(d.berichten.map((x) => x.onderwerp.replace(/^Re: /, '')), ['Grote kring', 'Grote kring']);
  assert.equal(d.buitenBeeld, 0);
});

const logboek = async () => (await goed('/api/supplier/activity', { aantal: 80 }, manager)).activity.filter((x) => /nieuwsbrief/.test(JSON.stringify(x)));

test('4. de PR Plus-nieuwsbrief volgt dezelfde regel, ook in het activiteitenlog', async () => {
  const r = await goed('/api/supplier/pr/nieuwsbrief', { onderwerp: 'Nieuws uit de keuken', tekst: 'De lentekaart komt eraan.' }, manager);
  assert.deepEqual([r.verstuurd, r.tekst], [5, '5 aangemelde leden']);
  assert.equal((await inbox(leden[4], 'nieuwsbrief')).length, 1);
  const uit = await allesVanDeZaak(manager, 'lentekaart');
  assert.deepEqual(noemtEenLid(uit), [leden[2].adres], 'nog steeds alleen wie zelf schreef');
  assert.deepEqual(uit.verzonden.berichten.find((x) => x.onderwerp === 'Nieuws uit de keuken').massa, { aantal: 5, tekst: '5 aangemelde klanten' });
  const o = (await goed('/api/supplier/pr/overzicht', {}, manager)).nieuwsbrief;
  assert.equal(o.laatste.tekst, '5 keer bezorgd');
  const k = (await goed('/api/supplier/marketing/analyse/mailkliks', {}, manager)).mails.find((x) => x.ref.startsWith('nieuwsbrief:'));
  assert.equal(k.tekst, 'nog geen 5 kliks bij 5 ontvangers');
  const log = await logboek();
  assert.equal(log.length, 1, 'een regel, niet een per ontvanger');
  assert.match(JSON.stringify(log[0]), /verstuurde een nieuwsbrief aan 5 aangemelde leden/);
  assert.deepEqual(noemtEenLid(log), []);
});

/* Een brief per week per zaak, dus de kleine groep heeft een eigen zaak nodig. */
test('5. een nieuwsbrief aan minder dan vijf: nergens een getal, ook niet in het logboek', async () => {
  const hoshi = await goed('/api/supplier/roster', { code: 'HOSHI' });
  const t = (await goed('/api/supplier/login', { code: 'HOSHI', staffId: hoshi.staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
  for (const l of leden.slice(0, 2)) await goed('/api/member/zaakpost/zet', { zaak: 'HOSHI', aan: true }, l.token);
  const r = await goed('/api/supplier/pr/nieuwsbrief', { onderwerp: 'Nieuws van twee', tekst: 'De tuin is open.' }, t);
  assert.deepEqual([r.verstuurd, r.volgers, r.tekst], [null, null, 'minder dan 5 aangemelde leden']);
  assert.equal((await inbox(leden[1], 'nieuwsbrief')).filter((x) => x.onderwerp === 'Nieuws van twee').length, 1, 'hij komt gewoon aan');
  const o = (await goed('/api/supplier/pr/overzicht', {}, t)).nieuwsbrief;
  assert.deepEqual([o.laatste.verstuurd, o.laatste.tekst, o.volgers], [null, 'minder dan 5 keer bezorgd', 0], 'zij meldde zich vandaag aan');
  const log = (await goed('/api/supplier/activity', { aantal: 80 }, t)).activity.filter((x) => /nieuwsbrief/.test(JSON.stringify(x)));
  assert.equal(log.length, 1);
  assert.match(JSON.stringify(log[0]), /verstuurde een nieuwsbrief aan minder dan 5 aangemelde leden/);
  assert.deepEqual(noemtEenLid([r, o, log]), []);
});

/* Een lid klikt op de campagnelink in de mail en reserveert meteen. De zaak ziet die
   reservering met codenaam binnenkomen. Sprong er op dat moment een klik bij, dan wist zij
   dat dit lid haar mail kreeg en zich dus aanmeldde. */
test('6. een klik op de campagnelink vlak voor een reservering verspringt nergens; een dag later staat er wat er gisteravond stond', async () => {
  const M = '/api/supplier/marketing/analyse/', KAART = 'https://kikunoi.example/kaart', lid = leden[2];
  const { campagne } = await goed(M + 'campagnes/maak', { naam: 'Kerst' }, manager);
  const m = await mailing('Kerstdiner', 'Reserveer op ' + campagne.link + ' of lees eerst ' + KAART);
  const klik = async (l, url) => { const b = (await inbox(l, 'zaakpost')).find((x) => x.onderwerp === 'Kerstdiner');
    assert.equal((await goed('/api/member/rtmail/klik', { bericht: b.id, url }, l.token)).geteld, true); };
  const lees = async () => [await goed(M + 'mailkliks', {}, manager), await goed(M + 'campagnes', {}, manager)];
  const kliks = ([k]) => { const x = k.mails.find((y) => y.ref === m.voorstel.id); return [x.kliks, x.tekst, x.perLink]; };

  const voor = await lees();
  assert.deepEqual(kliks(voor), [null, 'nog geen 5 kliks bij 5 ontvangers', []]);
  await klik(lid, campagne.link);
  const d = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
  await goed('/api/reserveer', { supplierCode: 'KIKUNOI', datum: d, tijd: '19:00', personen: 2, campagne: campagne.code }, lid.token);
  const codenaam = (await goed('/api/state', {}, lid.token)).state.user.codename;
  assert.ok(JSON.stringify(await goed('/api/supplier/state', {}, manager)).includes(codenaam), 'de reservering ziet de zaak meteen, met codenaam');
  assert.deepEqual(await lees(), voor, 'en daarnaast verspringt er niets');
  for (const l of leden) await klik(l, KAART);
  assert.deepEqual(await lees(), voor, 'ook niet als de vijf vandaag wordt gehaald');

  await stopNet(child);
  await start({ RTG_KLOK: '+1d' });
  manager = await zaakIn((x) => x.role === 'manager', '1234');
  const morgen = await lees();
  assert.deepEqual(kliks(morgen), [6, '6 kliks bij 5 ontvangers', [{ url: KAART }]], 'de campagnelink haalde de vijf niet');
  await lidIn(leden[3]);
  await klik(leden[3], campagne.link);
  assert.deepEqual(await lees(), morgen);
});
