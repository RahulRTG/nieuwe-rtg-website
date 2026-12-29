/* De draaiboeken en de aanmelding tegen een echte server (MARKETING.md par. 3.2
   en par. 4 stap 5). Twee leden, een zaak:
     - een lid meldt zich zelf aan en af, alleen voor een bestaande zaak;
     - de zaak ziet alleen een aantal, de codenamen nooit;
     - starten verstuurt niets; goedkeuren bezorgt de mail via RTMAIL alleen aan
       wie aangemeld is, met de afmeldregel eronder;
     - na afmelden valt niemand meer in de regel en wordt er niets verstuurd;
     - een medewerker zonder managerrecht krijgt 403;
     - de PR Plus-nieuwsbrief gaat alleen naar aangemelden, niet naar volgers;
     - een nieuwsbrief per zeven dagen, uit de PR-kamer en van de balie samen;
     - een klik in de RTMAIL-lezer telt per mail, nooit wie (Email Analyst).
   Draai: node --test test/marketing-draaiboeken-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');

let BASE, child, manager, kok, lidA, lidB, brief;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-draaiboeken-'));

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
async function lid(naam, email, tel) {
  const r = await api('/api/auth/register', { name: naam, email, phone: tel, password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.ok(r.body.token, JSON.stringify(r.body));
  maakBetaaldRtgTestaccount(TMP, email);
  return r.body.token;
}
const NIEMAND = 'Er was gisteren nog niemand aangemeld voor post van uw zaak.';
const zaakpost = async (token) => (await api('/api/member/rtmail/inbox', {}, token)).body.berichten.filter((m) => m.soort === 'zaakpost');

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const man = roster.staff.find((x) => x.role === 'manager');
  const mw = roster.staff.find((x) => x.role !== 'manager');
  manager = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
  kok = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: mw.id, pin: '5678' })).body.token;
  lidA = await lid('Draaiboek Een', 'draaiboek-een@example.test', '0612345601');
  lidB = await lid('Draaiboek Twee', 'draaiboek-twee@example.test', '0612345602');
  const d = await api('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, manager);
  assert.equal(d.status, 200, JSON.stringify(d.body));
});
test.after(async () => { if (child) await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('1. een lid meldt zich zelf aan en af; een onbekende zaak of een vage keuze weigert', async () => {
  assert.equal((await api('/api/member/zaakpost/zet', { zaak: 'BESTAATNIET', aan: true }, lidA)).status, 404);
  assert.equal((await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: 'ja' }, lidA)).status, 400);
  const r = await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lidA);
  assert.equal(r.status, 200);
  assert.equal(r.body.aan, true);
  const mijn = (await api('/api/member/zaakpost', {}, lidA)).body.zaken;
  assert.deepEqual(mijn.map((z) => z.zaak), ['KIKUNOI']);
  assert.ok(mijn[0].naam);
  assert.deepEqual((await api('/api/member/zaakpost', {}, lidB)).body.zaken, []);
});

test('2. de zaak ziet een aantal, nooit namen; een medewerker komt er niet in', async () => {
  assert.equal((await api('/api/supplier/marketing/draaiboek', {}, kok)).status, 403);
  assert.equal((await api('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nurture', onderwerp: 'x', kern: 'y' }, kok)).status, 403);
  const lijst = (await api('/api/supplier/marketing/draaiboek', {}, manager)).body;
  assert.equal(lijst.aangemeld, 0, 'de stand van gisteren; het getal zelf staat in test/marketing-ontvangers-routes.test.js');
  assert.deepEqual(lijst.draaiboeken.map((d) => d.id), ['winback', 'nurture', 'nieuwsbrief']);
  const t = await api('/api/supplier/marketing/draaiboek', { draaiboek: 'nurture' }, manager);
  assert.equal(t.body.tekst, NIEMAND, 'wie zich vandaag aanmeldde, staat morgen in het aantal');
  const codenaamA = (await api('/api/member/rtmail/inbox', {}, lidA)).body.adres;
  assert.equal(JSON.stringify(t.body).includes(String(codenaamA).split('@')[0]), false);
});

test('3. starten verstuurt niets; goedkeuren bezorgt alleen bij wie aangemeld is, met afmeldregel', async () => {
  const s = await api('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nurture', onderwerp: 'Welkom aan tafel', kern: 'Onze winterkaart staat klaar.' }, manager);
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.tekst, NIEMAND);
  assert.equal((await zaakpost(lidA)).length, 0, 'starten verstuurt niets');
  const b = await api('/api/supplier/marketing/balie/beslis', { id: s.body.voorstel.id, actie: 'goedkeuren' }, manager);
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(b.body.voorstel.uitgevoerd, true);
  assert.match(b.body.voorstel.uitkomst, /aan minder dan 5 aangemelde klanten/);
  const post = await zaakpost(lidA);
  assert.equal(post.length, 1);
  assert.equal(post[0].onderwerp, 'Welkom aan tafel');
  assert.match(post[0].tekst, /Afmelden kan altijd in Mijn Mall/);
  assert.equal((await zaakpost(lidB)).length, 0, 'wie zich niet aanmeldde krijgt niets');
});

test('4. na afmelden valt niemand in de regel en gaat er niets de deur uit', async () => {
  await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false }, lidA);
  const s = await api('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nurture', onderwerp: 'Nog eens', kern: 'Tweede ronde.' }, manager);
  assert.equal(s.body.aantal, 0);
  const b = await api('/api/supplier/marketing/balie/beslis', { id: s.body.voorstel.id, actie: 'goedkeuren' }, manager);
  assert.equal(b.body.voorstel.uitgevoerd, false);
  assert.match(b.body.voorstel.uitgangReden, /niemand om deze mail aan te sturen; er is niets verstuurd/);
  assert.equal((await zaakpost(lidA)).length, 1, 'geen tweede bericht');
});

/* PR Plus-nieuwsbrief volgt dezelfde regel (MARKETING.md par. 6.6a): volgen op
   De Salon is geen toestemming. Lid B volgt de zaak maar meldde zich niet aan;
   lid A meldt zich (opnieuw) aan. Alleen A krijgt de brief, met de afmeldregel. */
test('5. de PR Plus-nieuwsbrief gaat alleen naar aangemelde leden, niet naar volgers', async () => {
  const brieven = async (token) => (await api('/api/member/rtmail/inbox', {}, token)).body.berichten.filter((m) => m.soort === 'nieuwsbrief');
  assert.equal((await api('/api/salon/volg', { code: 'KIKUNOI' }, lidB)).status, 200);
  assert.equal((await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lidA)).status, 200);
  const o = await api('/api/supplier/pr/overzicht', {}, manager);
  assert.equal(o.body.nieuwsbrief.tekst, '0 aangemeld (stand van gisteren)', 'het overzicht telt aangemelden, geen volgers');
  // er ligt al een nieuwsbrief klaar op de balie; zie 5b
  brief = (await api('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nieuwsbrief', onderwerp: 'Nieuws van de balie', kern: 'De winterkaart staat klaar.' }, manager)).body.voorstel;
  const r = await api('/api/supplier/pr/nieuwsbrief', { onderwerp: 'Nieuws uit de keuken', tekst: 'De winterkaart staat klaar.' }, manager);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.tekst, 'minder dan 5 aangemelde leden');
  const a = await brieven(lidA);
  assert.equal(a.length, 1);
  assert.match(a[0].tekst, /Afmelden kan altijd in Mijn Mall/);
  assert.equal((await brieven(lidB)).length, 0, 'een volger die zich niet aanmeldde krijgt niets');
});

/* EEN REM VOOR TWEE WEGEN (server/kern/marketing/nieuwsbrief.js). Het zijn dezelfde lezers. */
test('5b. een nieuwsbrief per zeven dagen, uit de PR-kamer en van de balie samen', async () => {
  const M = '/api/supplier/marketing/', REM = /Hoogstens 1 nieuwsbrief per 7 dagen: zo blijft de brief welkom\. De volgende kan over 7 dagen\./;
  const los = { draaiboek: 'nieuwsbrief', onderwerp: 'Nog een', kern: 'De lentekaart staat klaar.' };
  // de PR-kamer verstuurde er net een: klaarzetten op de balie kan niet, en wat er al klaarlag gaat niet weg
  let r = await api(M + 'draaiboek/start', los, manager);
  assert.equal(r.status, 429, JSON.stringify(r.body)); assert.match(r.body.error, REM);
  r = await api(M + 'balie/beslis', { id: brief.id, actie: 'goedkeuren' }, manager);
  assert.deepEqual([r.status, r.body.voorstel.status, r.body.voorstel.uitgevoerd], [200, 'wacht', false], JSON.stringify(r.body));
  assert.match(r.body.voorstel.uitgangReden, REM);
  assert.equal((await zaakpost(lidA)).filter((m) => m.onderwerp === 'Nieuws van de balie').length, 0);

  // en andersom, bij een andere zaak: een brief van de balie telt voor de PR-kamer
  const man = (await api('/api/supplier/roster', { code: 'HOSHI' })).body.staff.find((x) => x.role === 'manager');
  const hoshi = (await api('/api/supplier/login', { code: 'HOSHI', staffId: man.id, pin: '1234' })).body.token;
  assert.equal((await api(M + 'dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, hoshi)).status, 200);
  assert.equal((await api('/api/member/zaakpost/zet', { zaak: 'HOSHI', aan: true }, lidA)).status, 200);
  const v = (await api(M + 'draaiboek/start', los, hoshi)).body.voorstel;
  assert.equal((await api(M + 'balie/beslis', { id: v.id, actie: 'goedkeuren' }, hoshi)).body.voorstel.uitgevoerd, true);
  r = await api('/api/supplier/pr/nieuwsbrief', { onderwerp: 'Uit de PR-kamer', tekst: 'Nog een keer.' }, hoshi);
  assert.equal(r.status, 429, JSON.stringify(r.body)); assert.match(r.body.error, REM);
  const o = (await api('/api/supplier/pr/overzicht', {}, hoshi)).body.nieuwsbrief;
  assert.deepEqual([o.magWeer, o.laatste.onderwerp, o.laatste.verstuurd, o.laatste.tekst], [false, 'Nog een', null, 'minder dan 5 keer bezorgd']);
  assert.deepEqual((await zaakpost(lidA)).filter((m) => m.onderwerp === 'Nog een').length, 1);
});

/* De Email Analyst (MARKETING.md par. 6.6a): een klik in de RTMAIL-lezer telt
   per mail en per link, nooit wie. Een link die niet in het bericht staat, of een
   bericht uit andermans postvak, telt niet. Opens worden niet gemeten. */
test('6. kliks per mail: tellen zonder klikker, alleen echte links in het eigen bericht', async () => {
  const brieven = async (token) => (await api('/api/member/rtmail/inbox', {}, token)).body.berichten.filter((m) => m.soort === 'nieuwsbrief');
  const ref = (await api('/api/member/rtmail/inbox', {}, lidA)).body.berichten.find((m) => m.soort === 'zaakpost');
  const nu = (await brieven(lidA))[0];
  assert.ok(nu && ref);
  // de nieuwsbrief zelf had geen link; de klikroute telt dan niets
  assert.equal((await api('/api/member/rtmail/klik', { bericht: nu.id, url: 'https://kikunoi.example/menu' }, lidA)).body.geteld, false);
  // een zaakmail met een link: via het draaiboek met een link in de kern
  const s = await api('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nurture', onderwerp: 'De kaart', kern: 'Lees de kaart op https://kikunoi.example/kaart of reserveer via /apps/mall.html?zaak=KIKUNOI&campagne=ab12cd34' }, manager);
  assert.equal(s.body.tekst, NIEMAND, JSON.stringify(s.body));
  await api('/api/supplier/marketing/balie/beslis', { id: s.body.voorstel.id, actie: 'goedkeuren' }, manager);
  const m = (await zaakpost(lidA)).find((x) => x.onderwerp === 'De kaart');
  assert.ok(m, 'de mail is bezorgd');
  assert.equal((await api('/api/member/rtmail/klik', { bericht: m.id, url: 'https://kikunoi.example/kaart' }, lidA)).body.geteld, true);
  assert.equal((await api('/api/member/rtmail/klik', { bericht: m.id, url: 'https://kikunoi.example/kaart' }, lidA)).body.geteld, true);
  assert.equal((await api('/api/member/rtmail/klik', { bericht: m.id, url: 'https://elders.example/' }, lidA)).body.geteld, false, 'een link die niet in de mail staat');
  // een adres in RTG telt ook (public/shared/huislink.js), maar alleen precies zoals het in de mail staat
  assert.equal((await api('/api/member/rtmail/klik', { bericht: m.id, url: '/apps/mall.html?zaak=KIKUNOI&campagne=ab12cd34' }, lidA)).body.geteld, true);
  for (const url of ['/apps/mall.html?zaak=KIKUNOI&campagne=zz12cd34', '/apps/app.html']) {
    assert.equal((await api('/api/member/rtmail/klik', { bericht: m.id, url }, lidA)).body.geteld, false, url);
  }
  assert.equal((await api('/api/member/rtmail/klik', { bericht: m.id, url: 'https://kikunoi.example/kaart' }, lidB)).body.geteld, false, 'andermans bericht');
  assert.equal((await api('/api/supplier/marketing/analyse/mailkliks', {}, kok)).status, 403);
  const k = await api('/api/supplier/marketing/analyse/mailkliks', {}, manager);
  assert.equal(k.status, 200, JSON.stringify(k.body));
  const mail = k.body.mails.find((x) => x.ref === s.body.voorstel.id);
  // een ontvanger: de kliks tellen wel, maar de zaak ziet ze niet. Vanaf vijf wel: test/marketing-ontvangers-routes.test.js
  assert.deepEqual([mail.ontvangers, mail.kliks, mail.perLink], [null, null, []]);
  assert.ok(k.body.mails.some((x) => x.ref.startsWith('nieuwsbrief:')), 'de nieuwsbrief staat er ook');
  assert.match(k.body.nietGemeten, /Wie klikte/);
  const lijf = JSON.stringify(k.body);
  assert.equal(lijf.includes(m.id), false, 'geen bericht-id per ontvanger');
  assert.equal(/user-|@/.test(lijf.replace(/https:\/\/[^"]+/g, '')), false, 'geen adres of lid');
});

test('Marketing: een geregistreerd Community-account leest zijn eigen zaakpost en kan altijd afmelden', async () => {
  const gratis = await registreerGratis(BASE);
  assert.ok(gratis, 'langs de echte registratie ontstaat een account met tier guest');
  const inbox = await api('/api/member/rtmail/inbox', {}, gratis.token);
  assert.equal(inbox.status, 200);
  assert.ok(inbox.body.adres, 'het gratis account heeft een eigen RTMAIL-postvak');
  const leeg = await api('/api/member/zaakpost', {}, gratis.token);
  assert.equal(leeg.status, 200, 'eigen toestemming lezen vraagt geen betaalde pas');
  assert.deepEqual(leeg.body.zaken, []);
  /* Aanmelden vraagt een pas (MARKETING.md par. 3.2: anders vult een zaak de drempel met gratis accounts). */
  const aan = await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, gratis.token);
  assert.equal(aan.status, 403);
  assert.deepEqual((await api('/api/member/zaakpost', {}, gratis.token)).body.zaken, []);
  const af = await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false }, gratis.token);
  assert.equal(af.status, 200);
  assert.equal(af.body.aan, false);
  assert.deepEqual((await api('/api/member/zaakpost', {}, gratis.token)).body.zaken, []);
});

/* Alleen de pasovergang is een fixture, via de bestaande account-eigenaar in
   dezelfde wegwerpdatabase als maakBetaaldRtgTestaccount. Registratie, sessie,
   aanmelding, postvak en intrekking lopen allemaal door de echte HTTP-deuren. */
function terugNaarCommunity(email) {
  const relatieveMap = path.relative(fs.realpathSync(os.tmpdir()), fs.realpathSync(TMP));
  assert.ok(relatieveMap && !relatieveMap.startsWith('..') && !path.isAbsolute(relatieveMap));
  const script = `
    if (process.env.NODE_ENV !== 'test' || !process.env.RTG_DATA_DIR || process.env.DATABASE_URL) throw Error('Geen testdatabase');
    const accounts = require('./server/accounts'); accounts.init();
    const user = accounts.findByLogin(process.argv[1]);
    if (!user || user.tier !== 'rtg') throw Error('Betaald testaccount ontbreekt');
    if (!accounts.setTier(user.id, 'guest')) throw Error('Pasovergang mislukt');
    if (accounts.checkpoint) accounts.checkpoint();
  `;
  const r = require('node:child_process').spawnSync(process.execPath, ['-e', script, email], {
    cwd: path.join(__dirname, '..'), encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'test', RTG_DATA_DIR: TMP, SMTP_URL: '',
      DATABASE_URL: '', PG_URL: '', RTG_STORE: 'sqlite', RTG_AUDIT_DATABASE_URL: '', REDIS_URL: '' }
  });
  assert.equal(r.status, 0, String(r.stderr || r.stdout || r.error || ''));
}

test('Marketing: na pasverlies blijven bestaande toestemming en afmelding bereikbaar', async () => {
  const email = 'marketing-pasverlies@example.test';
  const token = await lid('Marketing Pasverlies', email, '0612345603');
  const voor = (await api('/api/state', {}, token)).body.state.user;
  assert.equal(voor.tier, 'rtg');
  assert.equal((await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, token)).status, 200);
  const bezorg = async onderwerp => {
    const s = await api('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nurture', onderwerp, kern: 'Onze kaart staat klaar.' }, manager);
    assert.equal(s.status, 200);
    const b = await api('/api/supplier/marketing/balie/beslis',
      { id: s.body.voorstel.id, actie: 'goedkeuren', versie: s.body.voorstel.versie }, manager);
    assert.equal(b.status, 200);
  };
  await bezorg('Voor de pasovergang');
  assert.equal((await zaakpost(token)).filter(x => x.onderwerp === 'Voor de pasovergang').length, 1);
  terugNaarCommunity(email);
  const na = (await api('/api/state', {}, token)).body.state.user;
  assert.equal(na.tier, 'guest', 'dezelfde geldige sessie ziet de actuele pas');
  assert.equal(na.codename, voor.codename);
  assert.equal((await zaakpost(token)).filter(x => x.onderwerp === 'Voor de pasovergang').length, 1, 'eigen post blijft leesbaar');
  const lezen = await api('/api/member/zaakpost', {}, token);
  const af = await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false }, token);
  assert.deepEqual([lezen.status, af.status], [200, 200], 'lezen en intrekken blijven mogelijk na pasverlies');
  assert.deepEqual(lezen.body.zaken.map(x => x.zaak), ['KIKUNOI']);
  assert.equal(af.body.aan, false);
  assert.deepEqual((await api('/api/member/zaakpost', {}, token)).body.zaken, []);
  await bezorg('Na de afmelding');
  assert.equal((await zaakpost(token)).filter(x => x.onderwerp === 'Na de afmelding').length, 0);
});

test('Marketing: openbare toegang en een andermans codenaam geven geen zeggenschap', async () => {
  for (const pad of ['/api/member/zaakpost', '/api/member/zaakpost/zet']) {
    assert.equal((await api(pad, { zaak: 'KIKUNOI', aan: false })).status, 401);
  }
  const bezoeker = await api('/api/login', { tier: 'guest' });
  assert.ok(bezoeker.body.token, 'de demo-bezoeker heeft nadrukkelijk geen account');
  for (const pad of ['/api/member/zaakpost', '/api/member/zaakpost/zet']) {
    assert.equal((await api(pad, { zaak: 'KIKUNOI', aan: false }, bezoeker.body.token)).status, 403);
  }
  assert.equal((await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lidB)).status, 200);
  const codenaamB = (await api('/api/state', {}, lidB)).body.state.user.codename;
  await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false }, lidA);
  const eigenA = (await api('/api/member/zaakpost', {}, lidA)).body.zaken;
  assert.equal(eigenA.some(x => x.zaak === 'KIKUNOI'), false, 'lid A is hier niet aangemeld; anders bewijst dit niets');
  const vreemd = await api('/api/member/zaakpost', { codenaam: codenaamB }, lidA);
  assert.equal(vreemd.status, 200);
  assert.deepEqual(vreemd.body.zaken, eigenA, 'de body verandert niet wiens toestemmingen worden gelezen');
  await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false, codenaam: codenaamB }, lidA);
  assert.deepEqual((await api('/api/member/zaakpost', {}, lidB)).body.zaken.map(x => x.zaak), ['KIKUNOI']);
});
