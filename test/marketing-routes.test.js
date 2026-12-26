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
const { startServer, maakBetaaldRtgTestaccount } = require('./helper');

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
    '/api/supplier/marketing/support/antwoorden', '/api/supplier/marketing/support/helpdocs',
    '/api/supplier/marketing/teampost', '/api/supplier/marketing/teampost/zet', '/api/supplier/marketing/outreach/openers',
    '/api/supplier/marketing/research/markt', '/api/supplier/marketing/research/briefs']) {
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
  /* en de startgids: dossier, voorstel en besluit staan, de aanmeldingen nog niet */
  assert.equal(lijst.body.start.volgende, 'aanmelding');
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
  const meld = (await api('/api/supplier/notifications', {}, manager)).body.notifications || [];
  assert.ok(meld.some((m) => /^Spoed \(allergisch\)/.test(m.title || '')), 'escalatie: de melding draagt Spoed met het woord');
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

test('12. Support met het echte zaakpostvak: post komt binnen, ontbrekende broncontrole voorkomt voorstel en antwoord', async () => {
  const rooster = (await api('/api/supplier/roster', { code: 'HOSHI' })).body;
  const hm = rooster.staff.find((x) => x.role === 'manager');
  const hoshi = (await api('/api/supplier/login', { code: 'HOSHI', staffId: hm.id, pin: '1234' })).body.token;
  const onderwerp = 'Tafel voor twaalf ' + Math.random().toString(36).slice(2, 8);
  const vraag = await api('/api/supplier/rtmail/stuur', { naar: 'KIKUNOI', onderwerp, tekst: 'Kunnen jullie zaterdag een tafel voor twaalf gasten dekken?' }, hoshi);
  assert.equal(vraag.status, 200, JSON.stringify(vraag.body));
  const r = await api('/api/supplier/marketing/support/antwoorden', {}, manager);
  assert.equal(r.body.perKanaal.postvak, 0);
  assert.ok(r.body.geblokkeerdeKanalen.length >= 1);
  assert.match(r.body.bronReden, /actuele broncontrole/);
  const balie = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen;
  assert.ok(!balie.some(v => v.uitgang === 'postvak' && v.gastlijn?.afdeling === onderwerp));
  const inbox = (await api('/api/supplier/rtmail/inbox', {}, hoshi)).body.berichten || [];
  assert.ok(!inbox.some(m => m.onderwerp === 'Re: ' + onderwerp), 'geen verzending zonder volledige broncontrole');
});

test('13. Pipeline: alleen de manager, voor de eigen zaak; een opvolging komt niet uit een verzoek, en de voorbereiding bewaart niets', async () => {
  assert.equal((await api('/api/supplier/marketing/pipeline/opvolgen', {}, kok)).status, 403);
  assert.equal((await api('/api/supplier/marketing/pipeline/voorbereiding', { klant: 'x' }, kok)).status, 403);
  const voor = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.length;
  const o = await api('/api/supplier/marketing/pipeline/opvolgen', { zaak: 'ANDERE' }, manager);
  assert.equal(o.status, 200, JSON.stringify(o.body));
  assert.equal(o.body.drempelDagen, 10);
  assert.equal(typeof o.body.gemaakt, 'number');
  const r = await api('/api/supplier/marketing/balie/voorstel', { soort: 'opvolging', uitgang: 'offertes', concept: 'Nog vragen?' }, manager);
  assert.equal(r.status, 400);
  assert.match(r.body.error, /alleen de Pipeline-afdeling/);
  assert.equal((await api('/api/supplier/marketing/pipeline/voorbereiding', {}, manager)).status, 400);
  const onbekend = await api('/api/supplier/marketing/pipeline/voorbereiding', { klant: 'Niemand Hier' }, manager);
  assert.equal(onbekend.status, 404);
  assert.match(onbekend.body.error, /geen gegevens van Niemand Hier/);
  const na = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen;
  assert.equal(na.length, voor + o.body.gemaakt, 'alleen wat de agent maakte staat erbij');
});

test('14. Delivery: alleen de manager, voor de eigen zaak; een kickoff of update komt niet uit een verzoek', async () => {
  for (const pad of ['kickoff', 'updates']) assert.equal((await api('/api/supplier/marketing/delivery/' + pad, {}, kok)).status, 403, pad);
  const voor = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.length;
  const k = await api('/api/supplier/marketing/delivery/kickoff', { zaak: 'ANDERE' }, manager);
  assert.equal(k.status, 200, JSON.stringify(k.body));
  assert.equal(typeof k.body.gemaakt, 'number');
  const u = await api('/api/supplier/marketing/delivery/updates', {}, manager);
  assert.equal(u.status, 200, JSON.stringify(u.body));
  assert.equal(u.body.gemaakt, 0, 'zonder goedgekeurde kickoff geen update');
  for (const soort of ['kickoff', 'update']) {
    const r = await api('/api/supplier/marketing/balie/voorstel', { soort, uitgang: 'klussen', concept: 'Hoe gaat het?' }, manager);
    assert.equal(r.status, 400, soort);
    assert.match(r.body.error, /alleen de Delivery-afdeling/);
  }
  const na = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen;
  assert.equal(na.length, voor + k.body.gemaakt, 'alleen wat de agent maakte staat erbij');
  assert.ok(na.filter((v) => v.uitgang === 'klussen').every((v) => v.status === 'wacht' && !v.uitgevoerd));
});

test('15. Finance in de ochtend: de afsluiting van vorige maand en de uitgaven staan erbij, gemeten', async () => {
  const r = await api('/api/supplier/marketing/balie', {}, manager);
  assert.equal(r.status, 200);
  const regels = Object.fromEntries(r.body.ochtend.regels.map((x) => [x.id, x]));
  assert.equal(regels.afsluiting.graad, 'gemeten', regels.afsluiting.tekst);
  assert.match(regels.afsluiting.tekst, /^(De afsluiting van|In) \d{4}-\d{2}/);
  assert.equal(regels.uitgaven.graad, 'gemeten', regels.uitgaven.tekst);
  assert.match(regels.uitgaven.tekst, /leverancier/);
});

/* Het teampostvak (MARKETING.md par. 6.6a): de manager koppelt een RTMAIL-team
   waarvan hij met zijn eigen ledenaccount eigenaar is. Een manager met alleen
   een pincode heeft geen eigen teams en krijgt 403; na koppelen beantwoordt
   Support ook dat postvak, en het goedgekeurde antwoord vertrekt vanaf het team. */
test('16. Support met een gekoppeld teampostvak: alleen een eigen team, verzending blijft zonder volledige broncontrole dicht', async () => {
  const u = Date.now().toString(36);
  const email = 'teambaas-' + u + '@voorbeeld.test';
  const reg = await api('/api/auth/register', { name: 'Teambaas ' + u, email, phone: '0613' + String(Date.now()).slice(-6),
    password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.ok(reg.body.token, JSON.stringify(reg.body));
  maakBetaaldRtgTestaccount(TMP, email);
  const lid = reg.body.token;
  const team = await api('/api/member/rtmail/team/maak', { naam: 'Reserveringen ' + u }, lid);
  assert.equal(team.status, 200, JSON.stringify(team.body));
  const nieuw = await api('/api/supplier/staff/add', { name: 'Teambaas ' + u, role: 'manager', func: 'Leiding' }, manager);
  await api('/api/account/koppel', { soort: 'personeel', code: 'KIKUNOI', staffId: nieuw.body.staff.id, pin: nieuw.body.pin }, lid);
  const baas = (await api('/api/account/start', { rol: 'personeel', code: 'KIKUNOI', staffId: nieuw.body.staff.id }, lid)).body.token;
  assert.ok(baas, 'een werksessie aan het ledenaccount');

  const lijst = await api('/api/supplier/marketing/teampost', {}, baas);
  assert.deepEqual(lijst.body.teams.map((t) => t.id), [team.body.team.id]);
  assert.equal((await api('/api/supplier/marketing/teampost', {}, manager)).body.teams.length, 0, 'pincode-manager: geen eigen teams');
  assert.equal((await api('/api/supplier/marketing/teampost/zet', { team: team.body.team.id }, manager)).status, 403, 'een vreemd team niet');
  assert.equal((await api('/api/supplier/marketing/teampost/zet', { team: team.body.team.id }, kok)).status, 403);
  for (let i = 0; i < 2; i++) {
    const z = await api('/api/supplier/marketing/teampost/zet', { team: team.body.team.id }, baas);
    assert.equal(z.status, 200, JSON.stringify(z.body));
    assert.equal(z.body.koppeling.teamId, team.body.team.id);
  }

  const rooster = (await api('/api/supplier/roster', { code: 'HOSHI' })).body;
  const hoshi = (await api('/api/supplier/login', { code: 'HOSHI', staffId: rooster.staff.find((x) => x.role === 'manager').id, pin: '1234' })).body.token;
  const onderwerp = 'Groepsdiner ' + u;
  const vraag = await api('/api/supplier/rtmail/stuur', { naar: team.body.team.adres, onderwerp, tekst: 'Hebben jullie plek voor een groep van twintig?' }, hoshi);
  assert.equal(vraag.status, 200, JSON.stringify(vraag.body));
  const r = await api('/api/supplier/marketing/support/antwoorden', {}, baas);
  assert.equal(r.body.perKanaal.teampost, 0);
  assert.ok(r.body.geblokkeerdeKanalen.length >= 1);
  const balie = (await api('/api/supplier/marketing/balie', {}, baas)).body.voorstellen;
  assert.ok(!balie.some(v => v.uitgang === 'teampost'));
  const inbox = (await api('/api/supplier/rtmail/inbox', {}, hoshi)).body.berichten || [];
  assert.ok(!inbox.some(m => m.onderwerp === 'Re: ' + onderwerp));
  assert.equal((await api('/api/supplier/marketing/teampost/zet', {}, baas)).body.koppeling, null);
});

/* Outreach en Research (MARKETING.md par. 6.1, 6.3 en 6.6a): een lid stelt een
   vraag in de Mall; de Opener Writer legt een reactie op de balie, er gebeurt
   niets tot goedkeuring, en daarna leest het lid precies die reactie. Research
   leest alleen. */
test('17. Outreach op een echte Mall-aanvraag, en Research die alleen leest', async () => {
  const u = Date.now().toString(36);
  const email = 'vrager-' + u + '@voorbeeld.test';
  const reg = await api('/api/auth/register', { name: 'Vrager ' + u, email, phone: '0614' + String(Date.now()).slice(-6),
    password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, email);
  const lid = reg.body.token;
  const wat = 'Privediner voor tien ' + u;
  const a = await api('/api/mall/aanvraag', { wat, verdieping: 'eten', plek: 'Ibiza' }, lid);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const r = await api('/api/supplier/marketing/outreach/openers', {}, manager);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.gemaakt >= 1, JSON.stringify(r.body));
  const v = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen
    .find((x) => x.uitgang === 'aanvragen' && x.aanvraag.omschrijving === wat);
  assert.ok(v, 'de opener draagt de vraag van het lid');
  assert.equal(v.status, 'wacht');
  const mijn = async () => (await api('/api/mall/aanvragen/mijn', {}, lid)).body.aanvragen.find((x) => x.id === a.body.aanvraag.id);
  assert.equal((await mijn()).aantalReacties, 0, 'zonder goedkeuring geen reactie');
  const aangepast = await api('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: 'Graag koken wij voor tien bij u aan tafel.' }, manager);
  const ok = await api('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', gezienConcept: aangepast.body.voorstel.concept }, manager);
  assert.equal(ok.body.voorstel.uitgevoerd, true, ok.body.voorstel.uitgangReden || '');
  const na = await mijn();
  assert.equal(na.aantalReacties, 1);
  assert.equal(na.reacties[0].tekst, 'Graag koken wij voor tien bij u aan tafel.');
  assert.equal(na.reacties[0].code, 'KIKUNOI');
  await api('/api/supplier/marketing/outreach/openers', {}, manager);
  const nogEens = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen
    .filter((x) => x.uitgang === 'aanvragen' && x.aanvraag.omschrijving === wat && x.status === 'wacht');
  assert.equal(nogEens.length, 0, 'na de reactie geen tweede opener');

  const voor = JSON.stringify((await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.length);
  const m = await api('/api/supplier/marketing/research/markt', {}, manager);
  assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.equal(m.body.gemeten, true);
  assert.ok(m.body.verkenning.bronnen.some((b) => b.id === 'concurrentie'));
  assert.ok(!JSON.stringify(m.body).includes('Sal de Mar'), 'geen namen van zaken');
  const br = await api('/api/supplier/marketing/research/briefs', {}, manager);
  assert.equal(br.status, 200);
  assert.ok(Array.isArray(br.body.briefs));
  assert.equal(JSON.stringify((await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.length), voor, 'research legt niets op de balie');
});
