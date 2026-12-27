/* HET MARKETINGSCHERM OP EEN VERSE POSTGRESQL-DATABASE.

   WAAROM DEZE TOETS ER IS. Op 22 december 2026 bleek dat het marketingscherm
   van een zaak in productie een foutmelding gaf, terwijl alle marketingtoetsen
   groen waren. De balie leest sites, notities, aangiftes, post en werkruimtes,
   en een aantal van die lezers legde bij de eerste blik een lege bak aan zonder
   save(). De lokale opslag laat dat zitten; PostgreSQL weigert het verzoek
   (PG_SAVE_ONTBREEKT, server/db/postgres-verzoeken.js) en dan is het een 500.
   Geen enkele marketingtoets draaide op PostgreSQL.

   Wat hij doet: een LEGE database, en dan elk marketingscherm en elke lezer
   eromheen een keer openen. De volgorde doet niets, want geen lezer hoort iets
   aan te leggen. Daarna krijgt de zaak een website, en gaan dezelfde schermen nog
   eens open: een site die er al is maar nog geen trefwoorden, versies of tellingen
   heeft, loopt langs andere leesregels dan geen site. Dan de tegenproef: schrijven
   landt en overleeft een herstart. Tot slot dezelfde schermen met gegevens: een
   verstuurde nieuwsbrief, een campagne en een bestelling, en een aantal dat onder de
   vijf ook op PostgreSQL nergens staat (MARKETING.md par. 3.3).

   De regel zelf staat per eigenaar in test/leeszonderscheppen.test.js. Deze
   toets hoort bij de verplichte PostgreSQL-lijst (scripts/lib/pg-toetslijst.js);
   zonder database is hij rood en niet overgeslagen.
   Draai: DATABASE_URL=postgres://... node --test test/marketing-verse-opslag.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, stopNet, maakBetaaldRtgTestaccount } = require('./helper');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; het marketingscherm op een verse opslag vraagt PostgreSQL');
const M = '/api/supplier/marketing/';

/* Alles wat de zaak opent. Een getal is het antwoord dat bij een zaak zonder
   gegevens hoort: 200, of de weigering die zegt wat er ontbreekt. */
const ZAAK = [
  ['balie'], ['planning'], ['vindbaarheid'], ['dossier'], ['draaiboek'], ['teampost'],
  ['analyse'], ['analyse/campagnes'], ['analyse/mailkliks'],
  ['research/markt'], ['research/publiek'], ['research/trends'], ['research/briefs'],
  ['support/antwoorden'], ['support/helpdocs'], ['pipeline/opvolgen'], ['delivery/updates'], ['delivery/kickoff'],
  ['finance/herinneringen'], ['finance/koppelen'], ['salon/reacties'], ['outreach/openers'], ['beeld'],
  ['pipeline/voorbereiding', { klant: 'Rode Vos' }, 404]   // een klant die deze zaak niet kent
].map(([p, b, hoort]) => [M + p, b || {}, hoort]).concat([
  ['/api/supplier/pr/overzicht', {}],
  ['/api/supplier/rtmail/inbox', {}], ['/api/supplier/rtmail/verzonden', {}], ['/api/supplier/rtmail/ongelezen', {}], ['/api/supplier/rtmail/concepten', {}],
  ['/api/supplier/site/mijn', {}], ['/api/supplier/payroll/aangiftes', {}],
  ['/api/supplier/facturen/mijn', {}], ['/api/supplier/facturen/ai', { opdracht: 'hoeveel btw is het dit jaar?' }], ['/api/supplier/facturen/pdf', { id: 'bestaat-niet' }, 404]
]);
/* En wat een lid opent dat bij dezelfde opslag uitkomt: zijn post, zijn aanmeldingen, zijn facturen,
   zijn teampostvakken en de onderneming achter een zaak. */
const LID = ['/api/member/zaakpost', '/api/member/rtmail/adres', '/api/member/rtmail/inbox', '/api/member/rtmail/concepten',
  '/api/member/rtmail/documenten', '/api/facturen/mijn', '/api/member/rtmail/team/mijn', '/api/onderneming/mijn', '/api/concern/entiteiten', '/api/concern/overzicht'];

test('het marketingscherm opent op een lege PostgreSQL-database, en wat erop geschreven wordt overleeft een herstart', { timeout: 240000 }, async () => {
  const pg = await require('./lib/living-world-pg-database')(BRON);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-marketing-pg-'));
  const env = { DATABASE_URL: pg.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_DATA_DIR: tmp, RTG_DEMO: '1', SMTP_URL: '' };
  let srv, manager;
  const api = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const goed = async (pad, body, token) => { const r = await api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const inlog = async () => {
    const team = (await goed('/api/supplier/roster', { code: 'KIKUNOI' })).staff;
    manager = (await goed('/api/supplier/login', { code: 'KIKUNOI', staffId: team.find((x) => x.role === 'manager').id, pin: '1234' })).token;
  };
  try {
    srv = await startServer({ env }); await inlog();
    const stuk = [];
    const open = async (wanneer) => { for (const [pad, body, hoort = 200] of ZAAK) { const r = await api(pad, body, manager); if (r.status !== hoort) stuk.push(wanneer + ' ' + pad + ' ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 160)); } };
    await open('leeg');
    const email = 'vers-' + crypto.randomUUID() + '@example.test';
    const lid = await goed('/api/auth/register', { name: 'Verse Opslag', email, phone: '0612345670', password: 'geheim12345',
      geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    for (const pad of LID) { const r = await api(pad, {}, lid.token); if (r.status !== 200) stuk.push(pad + ' ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 160)); }
    /* Een eigen entiteit, terwijl nog niemand bij de bank een rekening heeft: zoeken legt niets aan. */
    const { entiteit } = await goed('/api/concern/entiteit/nieuw', { naam: 'Vers BV', land: 'NL', rechtsvorm: 'bv' }, lid.token);
    const rk = await goed('/api/concern/rekening', { entiteit: entiteit.id }, lid.token);
    assert.deepEqual([rk.rekening, rk.werkruimtes], [null, []]);
    /* En het overzicht Ondernemen in Werk OS, terwijl nog niemand in dit huis een betaling begon. */
    const ruimte = await goed('/api/bedrijf/werkruimte/maak', { naam: 'Vers werk', idem: crypto.randomUUID() }), wie = await goed('/api/bedrijf/lid/aanmeld', { werkruimte: ruimte.werkruimte, naam: 'Ondernemer' });
    for (const [pad, b] of [['besluit', { akkoord: true }], ['rollen', { rollen: ['directie'] }]]) await goed('/api/bedrijf/lid/' + pad, { werkruimte: ruimte.werkruimte, beheerToken: ruimte.beheerToken, lidId: wie.lidId, ...b });
    await goed('/api/bedrijf/ondernemen', { werkruimte: ruimte.werkruimte, lidToken: wie.lidToken });
    assert.deepEqual(stuk, [], 'elk leesscherm opent op een lege database');

    /* Nu een website, en alles nog eens. */
    const site = await goed('/api/supplier/site/bewaar', { design: { titel: 'Proefkeuken', adres: 'proefkeuken-' + crypto.randomBytes(3).toString('hex'), blokken: [] } }, manager);
    await open('met een site');
    const eigen = (await goed('/api/supplier/site/mijn', {}, manager)).lijst;
    assert.equal(eigen.length, 1, 'de site staat er: ' + JSON.stringify(site).slice(0, 200));
    for (const pad of ['haal', 'versies', 'spoor', 'cijfers']) { const r = await api('/api/supplier/site/' + pad, { id: eigen[0].id }, manager); if (r.status !== 200) stuk.push('site/' + pad + ' ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 160)); }
    assert.deepEqual(stuk, [], 'en opent ook voor een zaak die al een website heeft');

    /* TEGENPROEF: het schrijfpad is heel. Wie een lezer op een vluchtige bak zet
       waar een schrijver hoort, krijgt "gelukt" terug terwijl er niets staat. */
    await goed(M + 'dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website', 'rtmail', 'salon'] }, manager);
    const v = (await goed(M + 'balie/voorstel', { agent: 'nieuwsbrief', soort: 'mail', uitgang: 'rtmail', concept: 'Wij zijn weer open.' }, manager)).voorstel;
    await goed(M + 'balie/beslis', { id: v.id, actie: 'afwijzen' }, manager);
    maakBetaaldRtgTestaccount(tmp, email);   // aanmelden vraagt een pas
    await goed('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lid.token);
    const brief = (await goed(M + 'draaiboek/start', { draaiboek: 'nieuwsbrief', onderwerp: 'Lente', kern: 'De lentekaart staat klaar.' }, manager)).voorstel;
    await goed(M + 'balie/beslis', { id: brief.id, actie: 'goedkeuren' }, manager);
    await goed(M + 'analyse/campagnes/maak', { naam: 'Lente' }, manager);
    const kaart = (await goed('/api/supplier/state', {}, manager)).state.menu;
    const bon = (await goed('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: kaart.find((m) => !m.alcohol && m.station !== 'bar').id, qty: 1 }] }, lid.token)).order;
    await goed('/api/order/pay', { ref: bon.ref }, lid.token);
    await stopNet(srv.child); srv = await startServer({ env }); await inlog();
    const terug = (await goed(M + 'balie', {}, manager)).voorstellen.find((x) => x.id === v.id);
    assert.equal(terug && terug.status, 'afgewezen', 'het besluit staat er na een herstart nog');
    assert.equal((await goed(M + 'dossier', {}, manager)).dossier.voice.aanspreekvorm, 'u');
    const opnieuw = await goed('/api/auth/login', { login: email, password: 'geheim12345', pasApp: 'rtg' });
    assert.equal((await goed('/api/member/zaakpost', {}, opnieuw.token)).zaken.length, 1, 'en de aanmelding van het lid ook');

    await open('met gegevens');
    assert.deepEqual(stuk, [], 'en elk scherm opent ook als er gegevens staan');
    const verstuurd = (await goed(M + 'balie', {}, manager)).voorstellen.find((x) => x.id === brief.id);
    assert.deepEqual([verstuurd.status, verstuurd.uitkomst, verstuurd.verwijzing.bezorgd],
      ['goedgekeurd', 'verstuurd via RTMAIL aan minder dan 5 aangemelde klanten', null]);
    assert.equal((await goed('/api/member/rtmail/inbox', {}, opnieuw.token)).berichten.filter((m) => m.soort === 'zaakpost').length, 1);
    for (const draaiboek of ['nurture', 'nieuwsbrief']) assert.equal((await goed(M + 'draaiboek', { draaiboek }, manager)).tekst,
      'Er was gisteren nog niemand aangemeld voor post van uw zaak.', draaiboek + ': een aanmelding van vandaag staat er morgen in');
  } finally { if (srv) stop(srv.child || srv); await pg.close().catch(() => {}); fs.rmSync(tmp, { recursive: true, force: true }); }
});
