/* AFMELDEN KAN ALTIJD, EN WEG IS WEG (MARKETING.md par. 3.2), tegen een echte
   server. Twee dingen die eerst niet konden:

   - Wie zijn pas opzegt houdt zijn account en zijn postvak, en kreeg dus nog de
     post waarvoor hij zich had aangemeld. Alleen uitzetten kon niet: elke route
     weigerde hem omdat hij geen pas meer had.
   - Wie "verwijder mijn gegevens" kiest, bleef bij elke zaak aangemeld en stond
     met zijn vraag en al op de marketingbalie van de zaak.

   Draai: node --test test/zaakpost-gast-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, wachtOpWaarde, maakBetaaldRtgTestaccount } = require('./helper');

let BASE, child, manager;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zaakpost-gast-'));
const WACHTWOORD = 'geheim12345';

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
const goed = async (pad, body, token) => { const r = await api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
async function nieuwLid(naam) {
  const email = naam + '@example.test';
  const r = await goed('/api/auth/register', { name: naam + ' Proef', email, phone: '0612' + String(Date.now()).slice(-6),
    password: WACHTWOORD, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, email);
  const staat = await goed('/api/state', {}, r.token);
  return { email, token: r.token, codenaam: (staat.state || staat).user.codename };
}
/* Of zij nu aangemeld is, staat in de opslag: een scherm van de zaak toont de stand van gisteren. */
function rijBijZaak(codenaam) {
  try { return ((JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8')).zaakpost || {}).KIKUNOI || {})[codenaam] || null; } catch (e) { return null; }
}
const staatBijZaak = (codenaam, aan) => wachtOpWaarde(() => { const r = rijBijZaak(codenaam); return r && r.aan === aan; }, { ms: 15000, wat: 'aangemeld staat bij de zaak op ' + aan });

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_STORE: 'json', RTG_AI_UIT: '1', SMTP_URL: '' } }));
  const roster = await goed('/api/supplier/roster', { code: 'KIKUNOI' });
  manager = (await goed('/api/supplier/login', { code: 'KIKUNOI', staffId: roster.staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
});
test.after(async () => { if (child) await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('1. een bezoeker zonder account komt er niet in, en dat zegt de weigering ook', async () => {
  const bezoeker = (await goed('/api/login', { tier: 'guest' })).token;
  for (const [pad, body] of [['/api/member/zaakpost', {}], ['/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false }], ['/api/member/rtmail/klik', {}]]) {
    const r = await api(pad, body, bezoeker);
    assert.equal(r.status, 403, pad);
    assert.equal(r.body.error, 'Hiervoor heeft u een account nodig.');
  }
});

test('2. wie zijn pas opzegt ziet zijn aanmelding, kan haar uitzetten, en niet opnieuw aanzetten', async () => {
  const lid = await nieuwLid('oudlid');
  await goed('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lid.token);
  assert.equal((await goed('/api/member/zaakpost', {}, lid.token)).magAanmelden, true);
  await staatBijZaak(lid.codenaam, true);

  assert.equal((await goed('/api/mijn/pas/gast', { wanneer: 'nu' }, lid.token)).naar, 'guest');
  const gast = await goed('/api/auth/login', { login: lid.email, password: WACHTWOORD, pasApp: 'rtg' });
  assert.equal(gast.state.user.tier, 'guest');
  await staatBijZaak(lid.codenaam, true); // opzeggen van de pas is geen afmelden: de toestemming loopt door

  const zicht = await goed('/api/member/zaakpost', {}, gast.token);
  assert.deepEqual(zicht.zaken.map((z) => z.zaak), ['KIKUNOI']);
  assert.equal(zicht.magAanmelden, false);
  const uit = await goed('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false }, gast.token);
  assert.equal(uit.aan, false);
  assert.deepEqual((await goed('/api/member/zaakpost', {}, gast.token)).zaken, []);
  await staatBijZaak(lid.codenaam, false); // en de zaak kan haar niet meer mailen

  const weer = await api('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, gast.token);
  assert.equal(weer.status, 403);
  assert.equal(weer.body.error, 'Aanmelden voor post van een zaak kan met een pas. Afmelden kan altijd.');
  assert.deepEqual((await goed('/api/member/zaakpost', {}, gast.token)).zaken, [], 'een geweigerde aanmelding laat niets achter');
});

test('3. "verwijder mijn gegevens": bij geen zaak meer aangemeld, en van de balie af', async () => {
  const lid = await nieuwLid('wegduiker'), blijver = await nieuwLid('blijver');
  for (const l of [lid, blijver]) {
    await goed('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, l.token);
    await goed('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: 'Team', text: 'Kan er een taart klaarstaan voor ' + (l === lid ? 'mijn zilveren bruiloft' : 'de verjaardag van mijn vader') + '?' }, l.token);
  }
  await goed('/api/supplier/marketing/support/antwoorden', {}, manager);
  const voor = (await goed('/api/supplier/marketing/balie', {}, manager)).voorstellen.filter((v) => v.uitgang === 'gastchat');
  const vanLid = voor.find((v) => /zilveren bruiloft/.test(v.gastlijn.vraag)), vanBlijver = voor.find((v) => /van mijn vader/.test(v.gastlijn.vraag));
  assert.ok(vanLid && vanBlijver, 'beide vragen staan op de balie');
  assert.equal(vanLid.status, 'wacht');

  await goed('/api/privacy/delete', {}, lid.token);

  const na = (await goed('/api/supplier/marketing/balie', {}, manager)).voorstellen;
  const weg = na.find((v) => v.id === vanLid.id);
  assert.equal(weg.status, 'afgewezen');
  assert.equal(weg.gastlijn.gast, '(verwijderd)');
  assert.equal(weg.gastlijn.vraag, '');
  assert.equal(JSON.stringify(na).includes(lid.codenaam), false);
  assert.match(na.find((v) => v.id === vanBlijver.id).gastlijn.vraag, /van mijn vader/, 'de vraag van een ander blijft staan');
  assert.equal((await api('/api/supplier/marketing/balie/beslis', { id: vanLid.id, actie: 'goedkeuren' }, manager)).status, 409);

  // wat er op schijf staat, is wat na een herstart en in een back-up terugkomt
  const schijf = JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8'));
  for (const tak of ['zaakpost', 'zaakpostjournaal', 'marketingbalie', 'marketingjournaal']) {
    const tekst = JSON.stringify(schijf[tak]);
    assert.ok(tekst, tak + ' bestaat, anders bewijst het volgende niets');
    assert.equal(/zilveren bruiloft/.test(tekst) || tekst.includes(lid.codenaam), false, tak + ' noemt het verwijderde lid niet meer');
  }
  assert.ok(schijf.zaakpost.KIKUNOI[blijver.codenaam], 'het andere lid blijft aangemeld');
  assert.equal((await goed('/api/supplier/marketing/balie', {}, manager)).journaal.klopt, true);
});

test('3b. haar mail aan de zaak: beantwoord, op een pagina gezet en wachtend -- na het wissen nergens meer op de balie, ook niet na een nieuwe druk', async () => {
  const lid = await nieuwLid('mailster'), blijver = await nieuwLid('antwoorder');
  await goed('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website', 'rtmail'] }, manager);
  const mail = async (l, tekst) => {
    const c = await goed('/api/member/rtmail/concept/bewaar', { naar: 'kikunoi@partner.rtg', onderwerp: 'Vraag vooraf', tekst }, l.token);
    await goed('/api/member/rtmail/concept/verstuur', { id: c.concept.id }, l.token);
  };
  const lees = async (wat) => goed('/api/supplier/marketing/' + wat, {}, manager);
  const post = async () => (await lees('balie')).voorstellen.filter((v) => v.uitgang === 'postvak');
  await mail(lid, 'Mag mijn HULPHONDPROEF mee?'); await mail(blijver, 'Is er PARKEERPROEF bij de deur?');
  await lees('support/antwoorden');
  for (const v of await post()) {
    const ok = await goed('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren' }, manager);
    assert.equal(ok.voorstel.uitgevoerd, true, ok.voorstel.uitgangReden || '');
    assert.equal(ok.voorstel.uitkomst, 'als antwoord verstuurd in de draad');
  }
  assert.equal((await lees('support/helpdocs')).gemaakt, 1);
  await mail(lid, 'En is er een ROLSTOELPROEF ingang?');
  await lees('support/antwoorden');

  /* Een codenaam staat er ook als adres: `Stille Reiger · 77B0` is stille-reiger-77b0@... */
  const stam = lid.codenaam.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const spoor = (o) => { const t = JSON.stringify(o); return ['HULPHONDPROEF', 'ROLSTOELPROEF', lid.codenaam].concat(stam + '@').filter((x) => t.toLowerCase().includes(x.toLowerCase())); };
  assert.deepEqual(spoor(await lees('balie')), ['HULPHONDPROEF', 'ROLSTOELPROEF', stam + '@'], 'tegenproef: tot nu toe staat alles er');

  await goed('/api/privacy/delete', {}, lid.token);
  for (const wat of ['balie', 'analyse', 'planning']) assert.deepEqual(spoor(await lees(wat)), [], wat);
  assert.match(JSON.stringify(await lees('balie')), /PARKEERPROEF/, 'de vraag van een ander staat er nog');

  /* Haar mails liggen nog in het postvak van de zaak (dat is van RTMAIL). De balie
     haalt ze er niet opnieuw uit. */
  const weer = await lees('support/antwoorden');
  assert.equal(weer.perKanaal.postvak, 0, JSON.stringify(weer));
  assert.deepEqual(spoor(await lees('balie')), [], 'ook niet na een nieuwe druk op de knop');
  const schijf = JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8'));
  assert.deepEqual(spoor([schijf.marketingbalie, schijf.marketingjournaal, schijf.marketinggewist]), []);
  assert.ok(schijf.marketinggewist.KIKUNOI.length >= 2, 'de aantekening staat er, met alleen het nummer');
});

test('4. van een zaak die er niet meer is, kan een lid zich nog afmelden', async () => {
  const deuren = {}, db = { data: {} };
  const app = { post: (pad, _auth, h) => { deuren[pad] = h; } };
  const zaken = { WEG01: { code: 'WEG01', name: 'Gesloten zaak' } };
  require('../server/routes/member/zaakpost')({ app, auth: null, db, save() {}, findSupplier: (c) => zaken[c] || null, liveCodename: () => 'Stille Reiger · 77B0' });
  const roep = (pad, body, session) => { const uit = { status: 200 }; const res = { status(s) { uit.status = s; return res; }, json(b) { uit.body = b; return res; } };
    deuren[pad]({ body, session: session || { tier: 'rtg' } }, res); return uit; };
  assert.equal(roep('/api/member/zaakpost/zet', { zaak: 'WEG01', aan: true }).status, 200);
  delete zaken.WEG01;
  assert.deepEqual(roep('/api/member/zaakpost', {}).body.zaken.map((z) => [z.zaak, z.naam]), [['WEG01', null]]);
  assert.equal(roep('/api/member/zaakpost/zet', { zaak: 'WEG01', aan: true }).status, 404, 'opnieuw aanmelden kan niet');
  const uit = roep('/api/member/zaakpost/zet', { zaak: 'WEG01', aan: false });
  assert.deepEqual([uit.status, uit.body.aan, uit.body.zaak], [200, false, 'WEG01']);
  assert.deepEqual(roep('/api/member/zaakpost', {}).body.zaken, []);
  assert.equal(roep('/api/member/zaakpost/zet', { zaak: 'WEG01', aan: false }).status, 404, 'wat er niet is, is er ook niet uit te zetten');
});
