/* Een mailing van een zaak door de voordeur: de PR Plus-nieuwsbrief en een draaiboek, in een
   huis dat bijna vol post ligt (server/kern/rtmail-bezorg.js en rtmail-ruimte.js). De regels
   zelf staan in test/rtmail-mailing.test.js; hier staat dat elke weg ze ook echt neemt.
   Draai: node --test test/rtmail-mailing-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-mailing-'));
const BAK = path.join(TMP, 'db.json');
const ENV = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_STORE: 'json', RTG_AI_UIT: '1', SMTP_URL: '' };
const MAX = 20000, AANTAL = 1200, NOG_VRIJ = 1500, URL = 'https://voorbeeld.test/kaart';
let srv, lezer, codenaam, managers = {};

async function api(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
const goed = async (pad, body, token) => { const r = await api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const naam = (i) => 'Zilveren Valk ' + (4096 + i).toString(16).toUpperCase();
const adres = (i) => naam(i).toLowerCase().replace(/ /g, '-') + '@rtgpass.rtg';

/* Het huis ligt vol post van anderen, op NOG_VRIJ plekken na. Twaalfhonderd leden zijn
   aangemeld bij KIKUNOI en bij HOSHI, met daarbij een lid dat echt kan inloggen. */
test.before(async () => {
  srv = await startServer({ env: ENV });
  const email = 'mailing-lezer@example.test';
  const r = await goed('/api/auth/register', { name: 'Trouwe Lezer', email, phone: '0612345680', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, email);
  codenaam = (await goed('/api/state', {}, r.token)).state.user.codename;
  await stopNet(srv.child);
  const d = JSON.parse(fs.readFileSync(BAK, 'utf8')), op = new Date(Date.now() - 86400e3).toISOString();
  d.rtmail = { ...(d.rtmail || {}), berichten: Array.from({ length: MAX - NOG_VRIJ }, (_, i) => { const id = 'aa' + i.toString(16).padStart(10, '0');
    return { id, draad: id, van: adres(3000 + i % 700), naar: adres(3000 + (i + 13) % 700), onderwerp: 'Gewone post ' + i, tekst: 'Tot zaterdag.', soort: 'bericht', bron: 'lid', vertrouwd: true, at: op, gelezen: false }; }) };
  const lijst = Object.fromEntries([codenaam, ...Array.from({ length: AANTAL - 1 }, (_, i) => naam(i))].map((c) => [c, { aan: true, op, af: null }]));
  d.zaakpost = { KIKUNOI: lijst, HOSHI: lijst };
  fs.writeFileSync(BAK, JSON.stringify(d));
  srv = await startServer({ env: ENV });
  lezer = (await goed('/api/auth/login', { login: email, password: 'geheim12345', pasApp: 'rtg' })).token;
  for (const code of ['KIKUNOI', 'HOSHI']) {
    const { staff } = await goed('/api/supplier/roster', { code });
    managers[code] = (await goed('/api/supplier/login', { code, staffId: staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
  }
});
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

/* Voor 22 december 2026 duurde dit een halve minuut, en al die tijd kreeg niemand antwoord.
   Gemeten is nu 0,1 seconde; de grens hieronder laat ruimte voor een drukke machine. */
test('een nieuwsbrief aan twaalfhonderd leden is zo weg, komt aan, en elke klik telt', async () => {
  const van = Date.now();
  const r = await goed('/api/supplier/pr/nieuwsbrief', { onderwerp: 'Winterkaart', tekst: 'De kaart staat op ' + URL }, managers.KIKUNOI);
  const duur = Date.now() - van;
  assert.deepEqual([r.verstuurd, r.volgers], [AANTAL, AANTAL]);
  assert.ok(duur < 6000, 'de nieuwsbrief hield de server ' + duur + ' ms bezig');
  const inbox = await goed('/api/member/rtmail/inbox', {}, lezer), brief = inbox.berichten.find((m) => m.onderwerp === 'Winterkaart');
  assert.ok(brief, 'de brief ligt in het postvak');
  assert.ok(!('zending' in brief) && !JSON.stringify(brief).includes(String(AANTAL)), 'de ontvanger leest niet hoeveel anderen hem kregen');
  assert.equal((await goed('/api/member/rtmail/klik', { bericht: brief.id, url: URL }, lezer)).geteld, true);
  const m = (await goed('/api/supplier/marketing/analyse/mailkliks', {}, managers.KIKUNOI)).mails;
  assert.deepEqual(m.map((x) => x.tekst), ['nog geen 5 kliks bij ' + AANTAL + ' ontvangers'], 'de zaak ziet de stand van gisteravond');
  const uit = (await goed('/api/supplier/rtmail/verzonden', {}, managers.KIKUNOI)).berichten;
  assert.deepEqual(uit.map((x) => [x.onderwerp, x.massa.aantal]), [['Winterkaart', AANTAL]]);
});

/* Nu zijn er nog driehonderd plekken. Dit was het moment waarop negenhonderd berichten van
   anderen stil verdwenen. */
test('past de mailing van een andere zaak er niet meer bij, dan gaat zij niet weg en verdwijnt er niets', async () => {
  const M = '/api/supplier/marketing/', z = managers.HOSHI;
  const r = await api('/api/supplier/pr/nieuwsbrief', { onderwerp: 'Nieuws van Hoshi', tekst: 'De kaart staat klaar.' }, z);
  assert.equal(r.status, 409); assert.match(r.body.error, /geen ruimte voor deze mailing; er is niets verstuurd/);
  const pr = (await goed('/api/supplier/pr/overzicht', {}, z)).nieuwsbrief;
  assert.deepEqual([pr.magWeer, pr.laatste], [true, null], 'de rem van zeven dagen loopt niet');

  await goed(M + 'dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon', 'website', 'rtmail', 'extern'] }, z);
  const v = (await goed(M + 'draaiboek/start', { draaiboek: 'nieuwsbrief', onderwerp: 'Weekkaart', kern: 'De kaart van deze week staat er.' }, z)).voorstel;
  await api(M + 'balie/beslis', { id: v.id, actie: 'goedkeuren' }, z);
  const na = (await goed(M + 'balie', {}, z)).voorstellen.find((x) => x.id === v.id);
  assert.ok(!na.uitgevoerd && /geen ruimte/.test(na.uitgangReden || ''), 'het voorstel zegt waarom: ' + JSON.stringify(na).slice(0, 300));
  assert.deepEqual((await goed(M + 'analyse/mailkliks', {}, z)).mails, []);
  assert.deepEqual((await goed('/api/supplier/rtmail/verzonden', {}, z)).berichten, []);

  await stopNet(srv.child); srv = null;
  const opslag = JSON.parse(fs.readFileSync(BAK, 'utf8')), post = opslag.rtmail.berichten;
  assert.deepEqual(Object.values(opslag.marketingkliks.KIKUNOI).map((x) => [x.ontvangers, x.kliks, x.perLink]), [[AANTAL, 1, { [URL]: 1 }]], 'de klik zelf is wel geteld');
  assert.equal(post.filter((m) => /^Gewone post/.test(m.onderwerp)).length, MAX - NOG_VRIJ, 'alle post van anderen ligt er nog');
  assert.equal(post.filter((m) => m.van.startsWith('hoshi@')).length, 0);
});
