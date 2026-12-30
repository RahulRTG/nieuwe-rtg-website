/* De rest van het marketingteam tegen een echte server (server/routes/supplier/
   marketing-studio.js, MARKETING.md par. 1.2 en 6.6a). Een zaak, twee leden:
     - een medewerker zonder managerrecht krijgt 403 op alle zes de deuren;
     - een lid reageert op een Salon-post van de zaak (nieuw en oud), de agent
       legt antwoorden op de balie, goedkeuren zet het antwoord onder de reactie;
     - een Salon-voorstel met een moment gaat naar de PR-klok, met beeld; de
       planning toont het; beeld dat de zaak niet mag gebruiken wordt geweigerd,
       en de naam eronder komt van de bron en niet uit het verzoek;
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
const crypto = require('crypto');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let BASE, child, manager, kok, lidA, postId;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-studio-'));
const ENC = 'b'.repeat(64);
/* De opslagnaam achter een ondertekende link (server/media/toegang.js). Alleen
   leesbaar met de sleutel van de server; de toets heeft die. */
function opslagnaam(link) {
  const raw = Buffer.from(link.slice('/media/t/'.length), 'base64url');
  /* De doelsleutel `media-link` van deze wegwerpmap (server/media/montage.js), uit een eigen proces. */
  const uit = require('node:child_process').spawnSync(process.execPath, ['-e',
    "const a = require('./server/accounts'); a.init(); process.stdout.write('SLEUTEL=' + Buffer.from(a.sleutelVoor('media-link')).toString('hex') + '=');"],
  { cwd: path.join(__dirname, '..'), encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test', RTG_DATA_DIR: TMP, RTG_ENC_KEY: ENC, SMTP_URL: '' } });
  const doel = (/SLEUTEL=([0-9a-f]+)=/.exec(uit.stdout) || [])[1];
  assert.ok(doel, uit.stderr);
  const d = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update('rtg-media-link-v1\0').update(Buffer.from(doel, 'hex')).digest(), raw.subarray(0, 12));
  d.setAAD(Buffer.from('rtg-media-link-v1')); d.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')).n;
}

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
  ({ child, base: BASE } = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, SMTP_URL: '', RTG_ENC_KEY: ENC } }));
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
  const g = await beslis({ id: spoed.id, actie: 'aanpassen', concept: 'Dank voor uw vraag. Wij koken op verzoek zonder noten; laat het ons weten bij de reservering.' });
  assert.equal(g.status, 200);
  const ok = await beslis({ id: spoed.id, actie: 'goedkeuren', versie: g.body.voorstel.versie });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.voorstel.uitgevoerd, true, ok.body.voorstel.uitgangReden || '');
  assert.equal(ok.body.voorstel.uitkomst, 'als antwoord onder de reactie gezet', 'onder wiens reactie staat bij de vraag, niet in de uitkomst');

  const lees = await api('/api/salon/reacties', { id: postId }, zakelijk);
  const hoofd = lees.body.reacties.find((c) => /allergisch/.test(c.text));
  assert.equal(hoofd.antwoorden.length, 1, 'het antwoord staat onder de reactie');
  assert.match(hoofd.antwoorden[0].text, /zonder noten/);

  const tweede = vs.find((v) => v !== spoed);
  const ok2 = await beslis({ id: tweede.id, actie: 'goedkeuren' });
  assert.equal(ok2.body.voorstel.uitgevoerd, true, ok2.body.voorstel.uitgangReden || '');
  const alle = (await api('/api/salon/reacties', { id: postId }, zakelijk)).body.reacties;
  // ook een reactie uit de ledenapp draagt nu een id: het antwoord staat eronder in plaats van los
  assert.match(alle.find((c) => c.text === 'Mooi gedaan').antwoorden[0].text, /^Dank voor uw reactie/);
  assert.equal((await api('/api/supplier/marketing/salon/reacties', {}, manager)).body.gemaakt, 0, 'beantwoorde reacties komen niet terug');
});

test('3. Scheduler en Graphic Designer: later naar de PR-klok, met beeld', async () => {
  const beeld = await api('/api/supplier/marketing/beeld', {}, manager);
  assert.equal(beeld.status, 200);
  const campagne = beeld.body.beelden.find((b) => b.bron === 'campagne');
  assert.ok(campagne && campagne.naam === null);

  const v = await api('/api/supplier/marketing/balie/voorstel', { soort: 'post', uitgang: 'salon', concept: 'Ons kerstmenu staat op de kaart.' }, manager);
  assert.equal(v.status, 200, JSON.stringify(v.body));
  const later = new Date(Date.now() + 2 * 86400000).toISOString();
  const ok = await beslis({ id: v.body.voorstel.id, actie: 'goedkeuren', moment: later, beeld: { src: campagne.src, naam: null } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.match(ok.body.voorstel.uitkomst, /^ingepland op De Salon voor \d+-\d+-\d{4} om \d\d:\d\d uur$/, 'in de tijd van de zaak, niet in UTC');
  assert.equal(ok.body.voorstel.uitgevoerd, false, 'gepland is nog niet naar buiten');
  const zelfde = ok.body.voorstel.uitkomst.replace('ingepland op De Salon voor ', 'plande via de marketingbalie een Salon-post voor ');
  const log = (await api('/api/supplier/activity', { aantal: 20 }, manager)).body.activity;
  assert.ok(log.some((x) => x.text === zelfde), 'het logboek noemt hetzelfde moment als de balie: ' + JSON.stringify(log.slice(0, 2)));
  assert.deepEqual(ok.body.voorstel.gepland, { op: later, stand: 'gepland' });
  const pr = (await api('/api/supplier/pr/overzicht', {}, manager)).body.campagnes;
  const gepland = pr.find((c) => c.balie === v.body.voorstel.id);
  assert.equal(gepland.status, 'gepland');
  assert.equal(gepland.photo, campagne.src);
  assert.equal(gepland.publiceerOp, later);

  const plan = async () => (await api('/api/supplier/marketing/planning', {}, manager)).body.items.filter((i) => /kerstmenu/.test(i.wat));
  const items = await plan();
  assert.equal(items.length, 1, 'een post staat een keer in de planning');
  assert.deepEqual([items[0].kanaal, items[0].wanneer, items[0].voorstel, items[0].stand],
    ['salon', later, v.body.voorstel.id, 'gaat op dat moment naar De Salon; terugnemen kan op de balie']);
  assert.match(items[0].tijd, /^\d+-\d+-\d{4} om \d\d:\d\d uur$/);
  /* Een post die in de PR-kamer is ingepland, heeft op de balie geen kaart; hij wijst dus daarheen. */
  const kamer = await api('/api/supplier/pr/plan', { soort: 'post', tekst: 'Een kerstmenu uit de PR-kamer.', publiceerOp: later }, manager);
  assert.equal(kamer.status, 200, JSON.stringify(kamer.body));
  const erbij = (await plan()).find((i) => /PR-kamer/.test(i.wat));
  assert.deepEqual([erbij.voorstel, erbij.stand], [null, 'gaat op dat moment naar De Salon; weghalen kan in de PR-kamer']);
  assert.equal((await api('/api/supplier/pr/plan/weg', { id: kamer.body.campagne.id }, manager)).status, 200, 'en daar kan het ook echt');

  /* Zolang hij niet geplaatst is, kan de manager hem terughalen: van de klok af en weer op de balie. */
  const terug = await beslis({ id: v.body.voorstel.id, actie: 'terugnemen' });
  assert.equal(terug.status, 200, JSON.stringify(terug.body));
  assert.equal(terug.body.voorstel.status, 'wacht');
  assert.equal((await api('/api/supplier/pr/overzicht', {}, manager)).body.campagnes.some((c) => c.balie === v.body.voorstel.id), false, 'ook in de PR-kamer weg');
  assert.deepEqual((await plan()).map((i) => i.stand), ['wacht op uw besluit'], 'het moment blijft staan, het besluit is terug');

  /* Een moment dat voorbij is of bij een andere uitgang hoort, wordt geweigerd en doet niets. */
  const oud = await beslis({ id: v.body.voorstel.id, actie: 'goedkeuren', versie: terug.body.voorstel.versie, moment: '2020-01-01T10:00:00.000Z' });
  assert.equal(oud.status, 400);
  assert.match(oud.body.error, /al voorbij/);
  const site = await api('/api/supplier/marketing/balie/voorstel', { soort: 'pagina', uitgang: 'website', concept: '# Kerst\n\nHet kerstmenu staat klaar.' }, manager);
  const nee = await beslis({ id: site.body.voorstel.id, actie: 'goedkeuren', moment: later });
  assert.equal(nee.status, 400);
  assert.match(nee.body.error, /Plannen kan alleen voor De Salon/);
  assert.equal((await balie()).find((x) => x.id === site.body.voorstel.id).status, 'wacht', 'er is niets op de site gezet');
});

/* Een foto in een Salon-post van een zaak is voor iedereen leesbaar, ook zonder
   inlog. Wat de server hier aanneemt wordt dus openbaar. */
test('3a. beeld: een privefoto van een lid wordt nooit openbaar, en de naam eronder komt van de bron', async () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const haal = async (src) => (await fetch(BASE + src)).status;
  const legPost = async (concept) => (await api('/api/supplier/marketing/balie/voorstel', { soort: 'post', uitgang: 'salon', concept }, manager)).body.voorstel.id;

  /* Het lid plaatst een foto voor vrienden. Ook wie de opslagnaam kent (hij staat
     versleuteld in de link), kan hem zonder inlog niet lezen. */
  const post = await api('/api/salon/plaats', { tekst: 'Alleen voor vrienden.', media: [{ beeld: PNG, alt: 'thuis' }], publiek: 'vrienden' }, lidA);
  assert.equal(post.status, 200, JSON.stringify(post.body));
  const prive = '/media/' + opslagnaam(post.body.post.media[0].src);
  assert.equal(await haal(post.body.post.media[0].src), 200, 'de foto bestaat');
  assert.notEqual(await haal(prive), 200, 'vooraf: de foto is prive');

  const id = await legPost('Ook de lunch is vernieuwd.');
  for (const beeld of [{ src: prive, naam: null }, { src: prive, naam: 'Uit eigen keuken' }, { src: 'https://elders.example/foto.jpg', naam: 'Iemand' }]) {
    const r = await beslis({ id, actie: 'goedkeuren', beeld });
    assert.equal(r.status, 400, JSON.stringify(r.body)); assert.match(r.body.error, /Kies een ander beeld/);
  }
  assert.equal((await balie()).find((v) => v.id === id).status, 'wacht', 'het voorstel wacht nog');
  assert.notEqual(await haal(prive), 200, 'de foto is prive gebleven');

  /* Een andere zaak zet een foto op De Salon; die mag, met haar naam. */
  const rost = (await api('/api/supplier/roster', { code: 'HOSHI' })).body.staff.find((x) => x.role === 'manager');
  const hotel = (await api('/api/supplier/login', { code: 'HOSHI', staffId: rost.id, pin: '1234' })).body.token;
  assert.equal((await api('/api/supplier/photo/add', { image: PNG }, hotel)).status, 200);
  const bord = (await api('/api/supplier/marketing/beeld', {}, hotel)).body.beelden.find((b) => b.bron === 'eigen');
  assert.equal(bord.naam, null, 'eigen beeld draagt geen vermelding');
  assert.equal((await beslis({ id, actie: 'goedkeuren', beeld: { src: bord.src } })).status, 400, 'een paginafoto van een ander is nog geen Salon-beeld');
  assert.equal((await api('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon'] }, hotel)).status, 200);
  const hv = await api('/api/supplier/marketing/balie/voorstel', { soort: 'post', uitgang: 'salon', concept: 'Het terras is open.' }, hotel);
  const hp = await api('/api/supplier/marketing/balie/beslis', { id: hv.body.voorstel.id, actie: 'goedkeuren', beeld: { src: bord.src } }, hotel);
  assert.equal(hp.body.voorstel.uitkomst, 'geplaatst op De Salon, met beeld', JSON.stringify(hp.body));

  const ok = await beslis({ id, actie: 'goedkeuren', beeld: { src: bord.src, naam: 'Verzonnen Naam' } });
  assert.equal(ok.body.voorstel.uitkomst, 'geplaatst op De Salon, met beeld', JSON.stringify(ok.body));
  const naam = (await api('/api/supplier/marketing/beeld', {}, manager)).body.beelden.find((b) => b.src === bord.src).naam;
  assert.ok(naam && naam !== 'Verzonnen Naam');
  assert.deepEqual(ok.body.voorstel.beeld, { src: bord.src, naam });
  const feed = (await api('/api/salon/feed', {}, lidA)).body;
  const geplaatst = JSON.stringify(feed).match(/Ook de lunch is vernieuwd\.[^"]*/)[0];
  assert.ok(geplaatst.endsWith('Beeld: Uit De Salon \u00b7 ' + naam), geplaatst);
  assert.equal((await beslis({ id, actie: 'goedkeuren' })).status, 409);

  /* Hetzelfde geleende beeld in een post voor later: ook op de PR-klok blijft staan van wie
     het is. Raakt die naam daar kwijt, dan geldt het beeld daarna als eigen werk van deze
     zaak, en leent de volgende het onder haar naam. */
  const later = new Date(Date.now() + 86400000).toISOString(), straks = await legPost('Morgen weer open.');
  const gepland = await beslis({ id: straks, actie: 'goedkeuren', moment: later, beeld: { src: bord.src, naam: 'Verzonnen Naam' } });
  assert.match(gepland.body.voorstel.uitkomst, /^ingepland op De Salon voor /, JSON.stringify(gepland.body));
  const rij = (await api('/api/supplier/pr/overzicht', {}, manager)).body.campagnes.find((c) => c.balie === straks);
  assert.deepEqual([rij.photo, rij.photoVan], [bord.src, naam]);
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
