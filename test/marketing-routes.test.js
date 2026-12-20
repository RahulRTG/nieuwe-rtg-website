/* Het marketingteam van een zaak, de deuren (server/routes/supplier/marketing.js,
   MARKETING.md). Tegen een echte server: alleen de manager komt erin, de zaak
   komt uit het token, en een voorstel laat de post en de sites van de zaak
   ongemoeid tot het is goedgekeurd -- en ook daarna, zolang de uitgang niet is
   aangesloten.
   Draai: node --test test/marketing-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('./helper');

let BASE, child, manager, kok;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-marketing-'));

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const man = roster.staff.find((x) => x.role === 'manager');
  const mw = roster.staff.find((x) => x.role !== 'manager');
  manager = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
  kok = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: mw.id, pin: '5678' })).body.token;
});
test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

const DOSSIER = {
  versie: 0, voice: { aanspreekvorm: 'u', nietWoorden: ['goedkoop'] },
  publiek: 'Gasten die rust zoeken.', uitgangen: ['website', 'rtmail', 'extern']
};

test('1. zonder token geen toegang, en een medewerker zonder managerrecht krijgt 403', async () => {
  assert.equal((await api('/api/supplier/marketing/dossier', {})).status, 401);
  for (const pad of ['/api/supplier/marketing/dossier', '/api/supplier/marketing/dossier/zet',
    '/api/supplier/marketing/balie', '/api/supplier/marketing/balie/voorstel', '/api/supplier/marketing/balie/beslis',
    '/api/supplier/marketing/agent']) {
    assert.equal((await api(pad, DOSSIER, kok)).status, 403, pad);
  }
});

test('2. de manager legt het dossier vast; een verouderde versie geeft 409', async () => {
  const leeg = await api('/api/supplier/marketing/dossier', {}, manager);
  assert.equal(leeg.status, 200);
  assert.equal(leeg.body.versie, 0);
  const z = await api('/api/supplier/marketing/dossier/zet', DOSSIER, manager);
  assert.equal(z.status, 200);
  assert.equal(z.body.versie, 1);
  assert.equal((await api('/api/supplier/marketing/dossier/zet', DOSSIER, manager)).status, 409);
});

test('3. een zaakcode in het lijf verandert niet welke zaak wordt gelezen', async () => {
  const r = await api('/api/supplier/marketing/dossier', { code: 'ANDERE' }, manager);
  assert.equal(r.body.versie, 1);
});

test('4. voorstel, huisregel, aanpassen en goedkeuren; RTMAIL krijgt een concept en verstuurt niets', async () => {
  const v = await api('/api/supplier/marketing/balie/voorstel',
    { soort: 'mail', uitgang: 'rtmail', concept: 'Alleen vandaag: een avond bij ons.' }, manager);
  assert.equal(v.status, 200);
  assert.equal(v.body.voorstel.treffers[0].id, 'geen-urgentie');
  const id = v.body.voorstel.id;
  assert.equal((await api('/api/supplier/marketing/balie/beslis', { id, actie: 'goedkeuren', gezienConcept: v.body.voorstel.concept }, manager)).status, 422);
  const aangepast = await api('/api/supplier/marketing/balie/beslis',
    { id, actie: 'aanpassen', gezienConcept: v.body.voorstel.concept, concept: 'Een rustige avond bij ons.' }, manager);
  assert.equal(aangepast.status, 200);
  const g = await api('/api/supplier/marketing/balie/beslis', { id, actie: 'goedkeuren', gezienConcept: aangepast.body.voorstel.concept }, manager);
  assert.equal(g.status, 200);
  assert.equal(g.body.voorstel.status, 'goedgekeurd');
  assert.equal(g.body.voorstel.uitgevoerd, true);
  assert.match(g.body.voorstel.uitkomst, /concept in het RTMAIL-postvak/);
  const post = await api('/api/supplier/rtmail/concepten', {}, manager);
  const c = post.body.concepten.find((x) => x.tekst === 'Een rustige avond bij ons.');
  assert.ok(c, 'het concept staat in het postvak van de zaak');
  assert.equal(c.onderwerp, 'Een rustige avond bij ons.');
  assert.equal(c.naar, '', 'zonder ontvanger: de balie verstuurt niets');
  assert.equal((await api('/api/supplier/marketing/balie/beslis', { id, actie: 'afwijzen' }, manager)).status, 409);
  const lijst = await api('/api/supplier/marketing/balie', {}, manager);
  assert.equal(lijst.body.voorstellen.length, 1);
  assert.equal(lijst.body.open, 0);
  /* de marketingochtend rijdt mee op dezelfde deur, en belooft niet dat alles loopt */
  const o = lijst.body.ochtend;
  assert.ok(o && Array.isArray(o.regels), 'de balie draagt de ochtend');
  assert.equal(o.alles, false);
  assert.equal(o.regels.find((r) => r.id === 'omzet').graad, 'onbekend');
});

test('5. een agent legt een opzet op de balie, met de werkwijze erbij', async () => {
  const fout = await api('/api/supplier/marketing/agent', { agent: 'mail', uitgang: 'website', onderwerp: 'x', kern: 'y' }, manager);
  assert.equal(fout.status, 400);
  const r = await api('/api/supplier/marketing/agent',
    { agent: 'pagina', onderwerp: 'Het wintermenu', kern: 'Vanaf januari koken wij met wat de winter brengt.' }, manager);
  assert.equal(r.status, 200);
  assert.equal(r.body.werkwijze, 'opzet');
  assert.equal(r.body.voorstel.uitgang, 'website');
  assert.equal(r.body.voorstel.bron.agent, 'Page Updater');
  assert.equal(r.body.voorstel.concept.split('\n')[0], '# Het wintermenu');
  const lijst = await api('/api/supplier/marketing/balie', {}, manager);
  assert.equal(lijst.body.open, 1);
});

test('6. de website krijgt het voorstel in zijn concept, De Salon plaatst het', async () => {
  const goed = async (body) => {
    const v = await api('/api/supplier/marketing/agent', body, manager);
    assert.equal(v.status, 200, JSON.stringify(v.body));
    return (await api('/api/supplier/marketing/balie/beslis',
      { id: v.body.voorstel.id, actie: 'goedkeuren', gezienConcept: v.body.voorstel.concept }, manager)).body.voorstel;
  };
  const zonder = await goed({ agent: 'pagina', onderwerp: 'Wintermenu', kern: 'Vanaf januari.' });
  assert.equal(zonder.uitgevoerd, false);
  assert.match(zonder.uitgangReden, /nog geen website/);

  const gen = await api('/api/supplier/site/genereer', {}, manager);
  assert.equal(gen.status, 200, JSON.stringify(gen.body));
  const voor = gen.body.design.blokken.length;
  const met = await goed({ agent: 'pagina', onderwerp: 'Wintermenu', kern: 'Vanaf januari koken wij met de winter.' });
  assert.equal(met.uitgevoerd, true);
  assert.match(met.uitkomst, /concept van de site/);
  const site = (await api('/api/supplier/site/haal', { id: gen.body.design.id }, manager)).body.design;
  assert.equal(site.blokken.length, voor + 2);
  assert.deepEqual(site.blokken.slice(-2).map((b) => [b.type, b.tekst]),
    [['kop', 'Wintermenu'], ['tekst', 'Vanaf januari koken wij met de winter.']]);
  assert.equal(site.wacht, true, 'het staat in het concept en wacht op publiceren door de leiding');

  const d = (await api('/api/supplier/marketing/dossier', {}, manager)).body;
  await api('/api/supplier/marketing/dossier/zet', { ...DOSSIER, versie: d.versie, uitgangen: ['salon', 'rtmail', 'website', 'extern'] }, manager);
  const postsVoor = (await api('/api/supplier/salon/stats', {}, manager)).body.posts;
  const s = await goed({ agent: 'post', onderwerp: 'Een stille winteravond', kern: 'Het vuur brandt.' });
  assert.equal(s.uitgevoerd, true, s.uitgangReden);
  assert.equal(s.uitkomst, 'geplaatst op De Salon');
  assert.equal((await api('/api/supplier/salon/stats', {}, manager)).body.posts, postsVoor + 1, 'een post erbij op De Salon');
});

async function marketingDossier(uitgangen) {
  const huidig = await api('/api/supplier/marketing/dossier', {}, manager);
  assert.equal(huidig.status, 200);
  const r = await api('/api/supplier/marketing/dossier/zet',
    { ...DOSSIER, versie: huidig.body.versie, uitgangen }, manager);
  assert.equal(r.status, 200, JSON.stringify(r.body));
}

test('Marketing: een tweede manager kan geen andere tekst onder een oud akkoord klaarzetten', async () => {
  await marketingDossier(['rtmail']);
  const extra = await api('/api/supplier/staff/add', { name: 'Tweede marketingmanager', role: 'manager' }, manager);
  assert.equal(extra.status, 200, JSON.stringify(extra.body));
  const login = await api('/api/supplier/login', { code: 'KIKUNOI', staffId: extra.body.staff.id, pin: extra.body.pin });
  assert.equal(login.status, 200);
  const tweede = login.body.token;
  assert.ok(tweede);
  const v = await api('/api/supplier/marketing/balie/voorstel',
    { soort: 'mail', uitgang: 'rtmail', concept: 'Het menu voor januari.' }, manager);
  assert.equal(v.status, 200);
  const id = v.body.voorstel.id;
  const lees = async token => (await api('/api/supplier/marketing/balie', {}, token)).body.voorstellen.find(x => x.id === id);
  const a = await lees(manager), b = await lees(tweede);
  const aangepast = await api('/api/supplier/marketing/balie/beslis',
    { id, actie: 'aanpassen', gezienConcept: b.concept, concept: 'Het menu voor februari.' }, tweede);
  assert.equal(aangepast.status, 200);
  const postvak = async () => (await api('/api/supplier/rtmail/concepten', {}, manager)).body.concepten;
  const voor = await postvak();
  const oud = await api('/api/supplier/marketing/balie/beslis',
    { id, actie: 'goedkeuren', gezienConcept: a.concept }, manager);
  assert.deepEqual(await postvak(), voor, 'een akkoord vanuit het oude scherm zet geen ongelezen tekst klaar');
  assert.equal(oud.status, 409);
  const actueel = await lees(manager);
  assert.equal(actueel.status, 'wacht');
  assert.equal(actueel.concept, 'Het menu voor februari.');
  const goed = await api('/api/supplier/marketing/balie/beslis',
    { id, actie: 'goedkeuren', gezienConcept: actueel.concept }, manager);
  assert.equal(goed.status, 200);
  const erbij = (await postvak()).filter(x => !voor.some(p => p.id === x.id));
  assert.deepEqual(erbij.map(x => [x.tekst, x.naar]), [['Het menu voor februari.', '']]);
});

test('Marketing: een Salon-concept boven 600 tekens wordt niet stil ingekort gepubliceerd', async () => {
  await marketingDossier(['salon']);
  const concept = 'Onze keuken werkt met seizoensgroenten. '.repeat(20) + 'Vraag onze bediening naar allergenen.';
  assert.ok(concept.length > 600 && concept.length < 4000);
  const v = await api('/api/supplier/marketing/balie/voorstel', { soort: 'post', uitgang: 'salon', concept }, manager);
  assert.equal(v.status, 200);
  assert.equal(v.body.voorstel.concept, concept, 'de manager ziet de volledige tekst');
  const id = v.body.voorstel.id;
  const posts = async () => (await api('/api/supplier/salon/stats', {}, manager)).body.posts;
  const voor = await posts();
  const goed = await api('/api/supplier/marketing/balie/beslis', { id, actie: 'goedkeuren', gezienConcept: concept }, manager);
  assert.equal(await posts(), voor, 'er verschijnt geen afgekapt deel van het goedgekeurde concept');
  assert.equal(goed.status, 422);
  const bewaard = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.find(x => x.id === id);
  assert.equal(bewaard.status, 'wacht');
  assert.equal(bewaard.concept, concept);
  const passend = 'Ons wintermenu is er. Vraag onze bediening naar allergenen.';
  const kort = await api('/api/supplier/marketing/balie/beslis',
    { id, actie: 'aanpassen', gezienConcept: bewaard.concept, concept: passend }, manager);
  assert.equal(kort.status, 200);
  const gelezen = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.find(x => x.id === id);
  const plaats = await api('/api/supplier/marketing/balie/beslis',
    { id, actie: 'goedkeuren', gezienConcept: gelezen.concept }, manager);
  assert.equal(plaats.status, 200);
  assert.equal(plaats.body.voorstel.uitgevoerd, true);
  assert.equal(await posts(), voor + 1);
});

test('Marketing: de directe Salon-deur weigert 601 tekens en bewaart de grens van 600', async () => {
  const posts = async () => (await api('/api/supplier/salon/stats', {}, manager)).body.posts;
  const voor = await posts();
  const lang = await api('/api/supplier/salon/post', { text: 'S'.repeat(601) }, manager);
  assert.equal(lang.status, 422);
  assert.equal(await posts(), voor, 'de kanaaleigenaar weigert vóór opslag of publicatie');
  const precies = await api('/api/supplier/salon/post', { text: 'S'.repeat(600) }, manager);
  assert.equal(precies.status, 200);
  assert.equal(await posts(), voor + 1);
});
