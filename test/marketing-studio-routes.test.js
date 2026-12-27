/* De rest van het marketingteam tegen een echte server (server/routes/supplier/
   marketing-studio.js, MARKETING.md par. 1.2 en 6.6a). Een zaak, twee leden:
     - een medewerker zonder managerrecht krijgt 403 op alle zes de deuren;
     - een lid reageert op een Salon-post van de zaak (nieuw en oud), de agent
       legt antwoorden op de balie, goedkeuren zet het antwoord onder de reactie;
     - een Salon-voorstel met een moment gaat naar de PR-klok, met beeld; de
       planning toont het; beeld van buiten wordt nooit beeld;
     - trends en publiek geven aantallen, geen namen;
     - de Lead Magnet legt een aanmeldlink op de balie, en het lid ziet de zaak
       via die link zonder dat het aangemeld is.
   Draai: node --test test/marketing-studio-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let BASE, child, manager, kok, lidA, postId;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-studio-'));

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
const balie = async () => (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen;
const beslis = (body) => api('/api/supplier/marketing/balie/beslis', body, manager);

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const man = roster.staff.find((x) => x.role === 'manager');
  const mw = roster.staff.find((x) => x.role !== 'manager');
  manager = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
  kok = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: mw.id, pin: '5678' })).body.token;
  lidA = await lid('Studio Een', 'studio-een@example.test', '0612345611');
  const d = await api('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon', 'website'] }, manager);
  assert.equal(d.status, 200, JSON.stringify(d.body));
});
test.after(() => stop(child));

test('1. alleen de manager: een medewerker krijgt 403 op alle zes', async () => {
  for (const pad of ['planning', 'salon/reacties', 'research/trends', 'research/publiek', 'beeld', 'leadmagnet']) {
    assert.equal((await api('/api/supplier/marketing/' + pad, {}, kok)).status, 403, pad);
  }
});

test('2. Comment & DM: antwoorden op de balie, goedkeuren zet ze onder de reactie', async () => {
  /* Met de RTG Pass reageert een lid alleen op wie hem eerst aansprak; een
     Business-lid (demo) mag op een zaak reageren. */
  const zakelijk = (await api('/api/login', { tier: 'business' })).body.token;
  const p = await api('/api/supplier/salon/post', { text: 'Onze nieuwe winterkaart staat klaar.' }, manager);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  postId = p.body.postId;
  const nieuw = await api('/api/salon/reageer', { id: postId, tekst: 'Heerlijk! Mijn zoon is allergisch voor noten, kan dat?' }, zakelijk);
  assert.equal(nieuw.status, 200, JSON.stringify(nieuw.body));
  const oud = await api('/api/comment', { postId, text: 'Mooi gedaan' }, zakelijk);
  assert.equal(oud.status, 200, JSON.stringify(oud.body));

  const r = await api('/api/supplier/marketing/salon/reacties', {}, manager);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.gemaakt, 2);
  assert.equal(r.body.spoed, 1);
  assert.equal((await api('/api/supplier/marketing/salon/reacties', {}, manager)).body.gemaakt, 0, 'geen tweede voorstel zolang er een wacht');

  const vs = (await balie()).filter((v) => v.soort === 'reactie' && v.status === 'wacht');
  assert.equal(vs.length, 2);
  const spoed = vs.find((v) => /^Spoed/.test(v.reactie.omschrijving));
  assert.ok(spoed, 'de spoedreactie is herkenbaar');
  const g = await beslis({ id: spoed.id, actie: 'aanpassen', gezienConcept: spoed.concept, concept: 'Dank voor uw vraag. Wij koken op verzoek zonder noten; laat het ons weten bij de reservering.' });
  assert.equal(g.status, 200);
  const verouderd = await beslis({ id: spoed.id, actie: 'goedkeuren', gezienConcept: spoed.concept });
  assert.equal(verouderd.status, 409, 'wie de oude tekst zag, keurt de nieuwe niet goed');
  const ok = await beslis({ id: spoed.id, actie: 'goedkeuren', gezienConcept: g.body.voorstel.concept });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.voorstel.uitgevoerd, true, ok.body.voorstel.uitgangReden || '');
  assert.match(ok.body.voorstel.uitkomst, /^als antwoord onder de reactie van/);

  const lees = await api('/api/salon/reacties', { id: postId }, zakelijk);
  const hoofd = lees.body.reacties.find((c) => /allergisch/.test(c.text));
  assert.equal(hoofd.antwoorden.length, 1, 'het antwoord staat onder de reactie');
  assert.match(hoofd.antwoorden[0].text, /zonder noten/);

  const tweede = vs.find((v) => v !== spoed);
  const ok2 = await beslis({ id: tweede.id, actie: 'goedkeuren', gezienConcept: tweede.concept });
  assert.equal(ok2.body.voorstel.uitgevoerd, true, ok2.body.voorstel.uitgangReden || '');
  const alle = (await api('/api/salon/reacties', { id: postId }, zakelijk)).body.reacties;
  assert.ok(alle.some((c) => /^Dank voor uw reactie/.test(c.text)), 'het antwoord op een oude reactie staat er als reactie');
  assert.equal((await api('/api/supplier/marketing/salon/reacties', {}, manager)).body.gemaakt, 0, 'beantwoorde reacties komen niet terug');
});

test('3. Scheduler en Graphic Designer: later naar de PR-klok, met beeld; beeld van buiten niet', async () => {
  const beeld = await api('/api/supplier/marketing/beeld', {}, manager);
  assert.equal(beeld.status, 200);
  const campagne = beeld.body.beelden.find((b) => b.bron === 'campagne');
  assert.ok(campagne && campagne.naam === null);

  const v = await api('/api/supplier/marketing/balie/voorstel', { soort: 'post', uitgang: 'salon', concept: 'Ons kerstmenu staat op de kaart.' }, manager);
  assert.equal(v.status, 200, JSON.stringify(v.body));
  const later = new Date(Date.now() + 2 * 86400000).toISOString();
  const ok = await beslis({ id: v.body.voorstel.id, actie: 'goedkeuren', gezienConcept: v.body.voorstel.concept, moment: later, beeld: { src: campagne.src, naam: null } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.match(ok.body.voorstel.uitkomst, /^ingepland op De Salon voor /);
  const pr = (await api('/api/supplier/pr/overzicht', {}, manager)).body.campagnes;
  const gepland = pr.find((c) => c.balie === v.body.voorstel.id);
  assert.equal(gepland.status, 'gepland');
  assert.equal(gepland.photo, campagne.src);
  assert.equal(gepland.publiceerOp, later);

  const plan = await api('/api/supplier/marketing/planning', {}, manager);
  assert.ok(plan.body.items.some((i) => i.kanaal === 'salon' && i.stand === 'de PR-klok plaatst hem' && /kerstmenu/.test(i.wat)));

  const fout = await api('/api/supplier/marketing/balie/voorstel', { soort: 'post', uitgang: 'salon', concept: 'Ook de lunch is vernieuwd.' }, manager);
  const nu = await beslis({ id: fout.body.voorstel.id, actie: 'goedkeuren', gezienConcept: fout.body.voorstel.concept, beeld: { src: 'https://elders.example/foto.jpg', naam: 'Iemand' } });
  assert.equal(nu.body.voorstel.uitkomst, 'geplaatst op De Salon', 'een beeld van buiten wordt geen beeld');
  assert.equal(nu.body.voorstel.beeld, null);
  assert.equal((await beslis({ id: fout.body.voorstel.id, actie: 'goedkeuren' })).status, 409);
});

test('4. trends en publiek: aantallen, geen namen', async () => {
  const t = await api('/api/supplier/marketing/research/trends', {}, manager);
  assert.equal(t.status, 200);
  assert.ok(Array.isArray(t.body.trends));
  assert.equal(t.body.venster, 14);
  const p = await api('/api/supplier/marketing/research/publiek', {}, manager);
  assert.equal(p.status, 200);
  assert.equal(typeof p.body.klanten, 'number');
  assert.equal(typeof p.body.volgers, 'number');
  assert.equal(JSON.stringify(p.body).includes('codenaam'), false);
});

test('5. Lead Magnet: een aanmeldlink op de balie; via de link ziet het lid de zaak, niet aangemeld', async () => {
  const r = await api('/api/supplier/marketing/leadmagnet', {}, manager);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.link, '/apps/mijnmall.html?postvan=KIKUNOI');
  assert.equal(r.body.voorstel.uitgang, 'website');
  assert.match(r.body.voorstel.concept, /Aanmelden: \/apps\/mijnmall\.html\?postvan=KIKUNOI$/);
  const zp = await api('/api/member/zaakpost', { ook: 'KIKUNOI' }, lidA);
  assert.equal(zp.body.ook.zaak, 'KIKUNOI');
  assert.ok(zp.body.ook.naam);
  assert.deepEqual(zp.body.zaken.map((z) => z.zaak).filter((z) => z === 'KIKUNOI'), [], 'de link meldt niemand aan');
  assert.equal((await api('/api/member/zaakpost', { ook: 'BESTAATNIET' }, lidA)).body.ook, null);
});
