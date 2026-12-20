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
    '/api/supplier/marketing/agent', '/api/supplier/marketing/hergebruik', '/api/supplier/marketing/analyse',
    '/api/supplier/marketing/finance/herinneringen', '/api/supplier/marketing/finance/koppelen',
    '/api/supplier/marketing/support/antwoorden']) {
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
  /* de marketingochtend rijdt mee op dezelfde deur; bereik, boekingen en omzet zijn gemeten (Analytics Loop) */
  const o = lijst.body.ochtend;
  assert.ok(o && Array.isArray(o.regels), 'de balie draagt de ochtend');
  for (const id of ['bereik', 'aanvragen', 'omzet']) assert.equal(o.regels.find((r) => r.id === id).graad, 'gemeten', id);
  assert.match(o.regels.find((r) => r.id === 'omzet').tekst, /betaald, zonder wat werd terugbetaald/);
  assert.match(o.regels.find((r) => r.id === 'bereik').tekst, /nog geen website/);
  assert.match(o.regels.find((r) => r.id === 'bereik').tekst, /De Salon wordt niet per dag geteld/);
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

test('7. de Repurposer legt een goedgekeurde post als voorstellen op de balie, en plaatst of verstuurt niets', async () => {
  const lijst = (await api('/api/supplier/marketing/balie', {}, manager)).body;
  const bron = lijst.voorstellen.find((v) => v.uitkomst === 'geplaatst op De Salon');
  assert.ok(bron, 'de post uit toets 6 is de bron');
  const postsVoor = (await api('/api/supplier/salon/stats', {}, manager)).body.posts;
  const conceptenVoor = (await api('/api/supplier/rtmail/concepten', {}, manager)).body.concepten.length;
  const openVoor = lijst.open;

  const r = await api('/api/supplier/marketing/hergebruik', { id: bron.id, uitgangen: ['rtmail', 'extern'] }, manager);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.werkwijze, 'opzet');
  assert.deepEqual(r.body.voorstellen.map((v) => v.uitgang).sort(), ['extern', 'extern', 'rtmail']);
  assert.ok(r.body.voorstellen.every((v) => v.status === 'wacht' && v.afgeleidVan === bron.id));

  assert.equal((await api('/api/supplier/salon/stats', {}, manager)).body.posts, postsVoor, 'niets geplaatst');
  assert.equal((await api('/api/supplier/rtmail/concepten', {}, manager)).body.concepten.length, conceptenVoor, 'geen concept in het postvak');
  assert.equal((await api('/api/supplier/marketing/balie', {}, manager)).body.open, openVoor + 3);

  /* een tweede keer: er ligt al iets voor die uitgangen, dus niets nieuws */
  const nog = await api('/api/supplier/marketing/hergebruik', { id: bron.id, uitgangen: ['rtmail', 'extern'] }, manager);
  assert.equal(nog.status, 200);
  assert.equal(nog.body.voorstellen.length, 0);
  assert.deepEqual(nog.body.overgeslagen.map((o) => o.uitgang).sort(), ['extern', 'rtmail']);
  assert.equal((await api('/api/supplier/marketing/hergebruik', { id: 'onbekend' }, manager)).status, 404);
});

test('8. de Post Analyst telt likes en reacties op de geplaatste post, en noemt niemand', async () => {
  const a = await api('/api/supplier/marketing/analyse', {}, manager);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const post = a.body.resultaten.find((r) => r.uitgang === 'salon');
  assert.ok(post, 'de post uit toets 6 staat erin');
  assert.equal(post.graad, 'gemeten');
  assert.equal(post.likes, 0);
  assert.equal(post.reacties, 0);
  assert.ok(a.body.resultaten.every((r) => r.uitgang !== 'extern'), 'niet uitgevoerd telt niet');
  assert.ok(a.body.nietGemeten.length > 0);
  assert.equal(/codenaam|customerCodename/.test(JSON.stringify(a.body)), false);
});

test('9. Finance: de agents antwoorden voor de eigen zaak, en een financevoorstel komt niet uit een verzoek', async () => {
  const voor = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.length;
  const h = await api('/api/supplier/marketing/finance/herinneringen', {}, manager);
  assert.equal(h.status, 200);
  assert.equal(h.body.ok, true);
  assert.equal(typeof h.body.gemaakt, 'number');
  const k = await api('/api/supplier/marketing/finance/koppelen', { zaak: 'ANDERE' }, manager);
  assert.equal(k.status, 200);
  assert.equal(typeof k.body.nietEenduidig, 'number');
  for (const soort of ['herinnering', 'afboeking']) {
    const r = await api('/api/supplier/marketing/balie/voorstel', { soort, uitgang: 'facturen', concept: 'Betaal nu.' }, manager);
    assert.equal(r.status, 400, soort);
    assert.match(r.body.error, /alleen de Finance-afdeling/);
  }
  const na = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen;
  assert.equal(na.length, voor + h.body.gemaakt + k.body.gemaakt, 'alleen wat de agents maakten staat erbij');
  assert.ok(na.filter((v) => v.uitgang === 'facturen').every((v) => v.status === 'wacht' && !v.uitgevoerd));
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

/* Beperkte routefixture: echte marketinghandlers, balie en uitgangen, met
   gecontroleerde actuele financebron en effecttellers. Auth is hier aangereikt;
   de HTTP-/managergrens wordt door toetsen 1 en 9 hierboven gemeten. Geen geld
   wordt overgemaakt en deze fixture bewijst geen duurzame opslag. */
test('Marketing: de financebeslisroute weigert verouderde bron en voert een actueel voorstel eenmaal uit', () => {
  const handlers = new Map(), db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const stand = { open: [{ id: 'f1', nummer: 'F-1', klant: 'Gast', klantBron: 'fixture-klant', totaal: 12, vervaldatum: '2026-12-01' }],
    inkomend: [{ id: 'b1', at: '2026-12-20T09:00:00Z', centen: 1200, oms: 'F-1', van: 'GAST', naar: 'ZAAK' }] };
  let saves = 0, afboekingen = 0, bronlezingen = 0;
  const zaakKanalen = {
    financeStand: code => { assert.equal(code, 'ZAAK'); bronlezingen++; return stand; },
    factuurAfboeken: (code, id) => { assert.equal(code, 'ZAAK'); assert.equal(id, 'f1'); afboekingen++; return { ok: true }; },
    dagcijfers: () => ({ binnen: 0, omzet: 0, site: null })
  };
  require('../server/routes/supplier/marketing')({
    app: { post: (pad, ...rij) => handlers.set(pad, rij[rij.length - 1]) }, db, save: () => { saves++; }, zaakKanalen,
    supplierAuth: () => {}, managerOnly: () => true
  });
  const roep = (pad, body) => {
    const antwoord = { status: 200, body: null };
    const res = { status(n) { antwoord.status = n; return this; }, json(b) { antwoord.body = structuredClone(b); return this; } };
    handlers.get('/api/supplier/marketing/' + pad)({ supplier: { code: 'ZAAK' }, actor: { name: 'Manager' }, body }, res);
    return antwoord;
  };
  assert.equal(roep('finance/koppelen', {}).body.gemaakt, 1);
  const v = roep('balie', {}).body.voorstellen[0];
  stand.inkomend[0].oms = 'andere factuur';
  const voor = structuredClone(db.data), savesVoor = saves;
  const nee = roep('balie/beslis', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept });
  assert.equal(nee.status, 409);
  assert.deepEqual(db.data, voor);
  assert.equal(saves, savesVoor);
  assert.equal(afboekingen, 0);
  stand.inkomend[0].oms = 'F-1';
  const gelezen = roep('balie', {}).body.voorstellen[0];
  const lezingenVoor = bronlezingen;
  const goed = roep('balie/beslis', { id: gelezen.id, actie: 'goedkeuren', gezienConcept: gelezen.concept });
  assert.equal(goed.status, 200);
  assert.equal(goed.body.voorstel.uitgevoerd, true);
  assert.equal(bronlezingen, lezingenVoor + 2, 'broncontrole voor het besluit en opnieuw voor de uitvoering');
  assert.equal(afboekingen, 1);
  assert.equal(roep('balie/beslis', { id: gelezen.id, actie: 'goedkeuren', gezienConcept: gelezen.concept }).status, 409);
  assert.equal(afboekingen, 1);
});

test('10. Support: de agent antwoordt voor de eigen zaak, en een gastchatantwoord komt niet uit een verzoek', async () => {
  const r = await api('/api/supplier/marketing/support/antwoorden', { zaak: 'ANDERE' }, manager);
  assert.equal(r.status, 200);
  assert.equal(typeof r.body.gemaakt, 'number');
  assert.equal(typeof r.body.spoed, 'number');
  const nee = await api('/api/supplier/marketing/balie/voorstel', { soort: 'antwoord', uitgang: 'gastchat', concept: 'Hallo' }, manager);
  assert.equal(nee.status, 400);
  assert.match(nee.body.error, /alleen de Support-afdeling/);
  const balie = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen;
  assert.ok(balie.filter((v) => v.uitgang === 'gastchat').every((v) => v.status === 'wacht' && !v.uitgevoerd));
});

test('11. Support met een echte gastchat: gast vraagt, agent stelt voor, manager keurt goed, gast leest het antwoord', async () => {
  const lid = (await api('/api/login', { tier: 'rtg', pasApp: 'rtg' })).body.token;
  assert.ok(lid, 'demo-inlog');
  const vraag = await api('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: 'Team', text: 'Mijn zoon is allergisch voor noten. Kan de keuken daar rekening mee houden?' }, lid);
  assert.equal(vraag.status, 200, vraag.body.error || '');
  const r = await api('/api/supplier/marketing/support/antwoorden', {}, manager);
  assert.ok(r.body.gemaakt >= 1);
  assert.ok(r.body.spoed >= 1);
  const v = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen
    .find((x) => x.uitgang === 'gastchat' && /allergisch voor noten/.test(x.gastlijn?.vraag));
  assert.ok(v, 'het voorstel draagt de vraag van de gast');
  assert.deepEqual(v.gastlijn.spoed, ['allergisch']);
  assert.doesNotMatch(JSON.stringify(v.gastlijn.vraag), /user-|demo-/, 'geen lidsleutel in de vraag');
  const tekst = 'Zeker, wij koken voor uw zoon zonder noten. Laat het bij aankomst nog even weten.';
  const aangepast = await api('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: tekst }, manager);
  assert.equal(aangepast.status, 200);
  const ok = await api('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', gezienConcept: aangepast.body.voorstel.concept }, manager);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.voorstel.uitgevoerd, true, ok.body.voorstel.uitgangReden || '');
  assert.match(ok.body.voorstel.uitkomst, /verstuurd in de chat met/);
  const hist = await api('/api/partner/chat/history', { supplierCode: 'KIKUNOI', dept: 'Team' }, lid);
  const laatste = hist.body.messages[hist.body.messages.length - 1];
  assert.equal(laatste.from, 'partner');
  assert.equal(laatste.text, tekst);
  const weer = await api('/api/supplier/marketing/support/antwoorden', {}, manager);
  const nogEens = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen
    .filter((x) => x.uitgang === 'gastchat' && x.status === 'wacht' && /allergisch voor noten/.test(x.gastlijn?.vraag));
  assert.equal(nogEens.length, 0, 'na het antwoord wacht deze gast niet meer');
  assert.equal(typeof weer.body.gemaakt, 'number');
});
