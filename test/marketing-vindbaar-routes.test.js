/* Vindbaarheid in de RTG-browser tegen een echte server (MARKETING.md par. 3.5,
   stap 7). Een zaak met een online site en een lid dat zoekt:
     - een medewerker zonder managerrecht komt er niet in;
     - een lid vindt de site eerst niet op een woord dat alleen in de
       beschrijving gaat staan, en die vrije zoektekst komt niet in de marketingprojectie;
     - de SEO Writer legt een voorstel op de balie, en tot goedkeuring zoekt
       de browser er niet op;
     - na goedkeuring vindt het lid de site op dat woord, met de reden erbij,
       en telt de Rank Tracker de verschijning;
     - zoeken wijzigt niets aan de site zelf.
   Draai: node --test test/marketing-vindbaar-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let BASE, child, manager, kok, lid;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vindbaar-'));
const WOORD = 'kaiseki';

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const man = roster.staff.find((x) => x.role === 'manager');
  const mw = roster.staff.find((x) => x.role !== 'manager');
  manager = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
  kok = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: mw.id, pin: '5678' })).body.token;
  const r = await api('/api/auth/register', { name: 'Zoeker Een', email: 'zoeker-een@example.test', phone: '0612345611', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.ok(r.body.token, JSON.stringify(r.body));
  maakBetaaldRtgTestaccount(TMP, 'zoeker-een@example.test');
  lid = r.body.token;
  const d = await api('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website'] }, manager);
  assert.equal(d.status, 200, JSON.stringify(d.body));
});
test.after(async () => { if (child) await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('1. alleen de manager', async () => {
  for (const pad of ['/api/supplier/marketing/vindbaarheid', '/api/supplier/marketing/vindbaarheid/voorstel']) {
    assert.equal((await api(pad, {}, kok)).status, 403, pad);
  }
});

test('2. zonder site zegt de afdeling waarom, en de SEO Writer weigert', async () => {
  const l = await api('/api/supplier/marketing/vindbaarheid', {}, manager);
  assert.equal(l.status, 200);
  assert.equal(l.body.site, null);
  assert.equal((await api('/api/supplier/marketing/vindbaarheid/voorstel', {}, manager)).status, 409);
});

test('3. na goedkeuring vindt een lid de site op de beschrijving, en zoeken telt zonder zoeker', async () => {
  const gen = await api('/api/supplier/site/genereer', {}, manager);
  assert.equal(gen.status, 200, JSON.stringify(gen.body));
  const id = gen.body.design.id;
  assert.equal((await api('/api/supplier/site/publiceer', { id, adres: 'kikunoi-vindbaar' }, manager)).status, 200);

  /* Het woord staat nog nergens; herhaling levert geen zoekvraagprofiel op. */
  for (let i = 0; i < 3; i++) {
    const z = await api('/api/browser/zoek', { q: WOORD }, lid);
    assert.equal(z.status, 200);
    assert.ok(!z.body.sites.some((s) => s.adres === 'kikunoi-vindbaar'));
  }

  const v = await api('/api/supplier/marketing/vindbaarheid/voorstel', {}, manager);
  assert.equal(v.status, 200, JSON.stringify(v.body));
  assert.equal(v.body.voorstel.soort, 'vindbaar');
  assert.equal(v.body.voorstel.uitgang, 'website');
  /* de manager vult het woord aan op de balie; tot goedkeuring zoekt de browser er niet op */
  const concept = v.body.voorstel.concept.replace(/^Beschrijving: .*$/m, 'Beschrijving: Kyoto aan tafel: ' + WOORD + ' in negen gangen.');
  const aangepast = await api('/api/supplier/marketing/balie/beslis',
    { id: v.body.voorstel.id, actie: 'aanpassen', gezienConcept: v.body.voorstel.concept, concept }, manager);
  assert.equal(aangepast.status, 200, JSON.stringify(aangepast.body));
  assert.ok(!(await api('/api/browser/zoek', { q: WOORD }, lid)).body.sites.some((s) => s.adres === 'kikunoi-vindbaar'));

  const voorSite = (await api('/api/supplier/site/haal', { id }, manager)).body.design;
  const g = await api('/api/supplier/marketing/balie/beslis', { id: v.body.voorstel.id, actie: 'goedkeuren', gezienConcept: aangepast.body.voorstel.concept }, manager);
  assert.equal(g.status, 200, JSON.stringify(g.body));
  assert.equal(g.body.voorstel.uitgevoerd, true, g.body.voorstel.uitgangReden);
  assert.match(g.body.voorstel.uitkomst, /zoekt er nu op/);
  const naSite = (await api('/api/supplier/site/haal', { id }, manager)).body.design;
  assert.deepEqual(naSite.blokken, voorSite.blokken, 'de inhoud van de site verandert niet');

  const z = await api('/api/browser/zoek', { q: WOORD }, lid);
  const hit = z.body.sites.find((s) => s.adres === 'kikunoi-vindbaar');
  assert.ok(hit, 'gevonden op de beschrijving');
  assert.deepEqual(hit.waarom, ['beschrijving']);
  assert.match(hit.beschrijving, new RegExp(WOORD));

  const l = (await api('/api/supplier/marketing/vindbaarheid', {}, manager)).body;
  assert.equal(l.site.adres, 'kikunoi-vindbaar');
  assert.ok(l.rank.verschenen >= 1, 'de verschijning is geteld');
  assert.match(l.vindbaar.beschrijving, new RegExp(WOORD));
  assert.equal(JSON.stringify(l).includes('zoeker-een'), false, 'geen zoeker in de cijfers');
});

test('4. herhaalde vrije namen, medicatie en adresdelen worden geen API-suggesties', async () => {
  const termen = ['jan de vries', 'sertraline', 'dorpsstraat 42'];
  const wel = await api('/api/browser/zoek', { q: WOORD }, lid);
  assert.ok(wel.body.sites.some((s) => s.adres === 'kikunoi-vindbaar'), 'dezelfde zoekbalk vindt wel wat er staat');
  const voor = (await api('/api/supplier/marketing/vindbaarheid', {}, manager)).body;
  for (const q of termen) for (let i = 0; i < 4; i++) {
    const r = await api('/api/browser/zoek', { q }, lid);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.sites, []);
  }
  const na = (await api('/api/supplier/marketing/vindbaarheid', {}, manager)).body;
  assert.deepEqual(na.suggesties, voor.suggesties, 'zoekopdrachten wijzigen de eigen inhoudssuggesties niet');
  for (const q of termen) assert.equal(JSON.stringify(na).includes(q), false);
  assert.ok(na.suggesties.every(s => s.bronnen.length && !('aantal' in s)));
  assert.ok(na.nietGemeten.includes('marktbrede zoekvraag'));
});
