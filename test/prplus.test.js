/* PR-plus (server): de volle PR-kamer van elke zaak. Getoetst: de
   campagneplanner (inplannen, valideren, weghalen, en het rijpe plan dat
   bij het overzicht vanzelf op De Salon verschijnt), de nieuwsbrief met de
   7-dagenrem, de rolgrens (alleen management), en wat er gebeurt als RTG de
   zaak stilzet of de zaak haar Salon-marketing uitzet terwijl er nog iets
   gepland staat. De regels van de klok zelf staan in test/prplus-klok.test.js.
   Draai los: node --test test/prplus.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, stopNet, kantoorAlsPersoon, maakBetaaldRtgTestaccount, wachtOpWaarde } = require('./helper');
const fs = require('fs'); const os = require('os'); const path = require('path');

function verseDataDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pr-')); }
async function api(base, pad, body, token) {
  const h = { 'Content-Type': 'application/json' }; if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
const slaap = ms => new Promise(r => setTimeout(r, ms));
async function manager(base) {
  const roster = (await api(base, '/api/supplier/roster', { code: 'KIKUNOI' })).body;
  return (await api(base, '/api/supplier/login', { code: 'KIKUNOI', staffId: roster.staff.find(x => x.role === 'manager').id, pin: '1234' })).body.token;
}
async function lid(base, tmp, email) {
  const r = await api(base, '/api/auth/register', { name: 'Trouwe Lezer', email, phone: '0612345680', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.ok(r.body.token, JSON.stringify(r.body));
  maakBetaaldRtgTestaccount(tmp, email);   // aanmelden voor post vraagt een pas
  return r.body.token;
}
/* Wachten tot iets waar is, en niet gokken hoe lang dat duurt. */
async function tot(wat, vraag) {
  const eind = Date.now() + 20000;
  for (;;) { const r = await vraag(); if (r) return r; if (Date.now() >= eind) throw new Error('binnen 20 s niet gebeurd: ' + wat); await slaap(60); }
}

test('1. campagneplanner: inplannen, valideren, weghalen en vanzelf publiceren', async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  try {
    const roster = (await api(base, '/api/supplier/roster', { code: 'KIKUNOI' })).body;
    const mgr = roster.staff.find(x => x.role === 'manager');
    const sup = (await api(base, '/api/supplier/login', { code: 'KIKUNOI', staffId: mgr.id, pin: '1234' })).body.token;
    assert.ok(sup, 'manager ingelogd');

    // valideren: lege tekst, moment in het verleden, deal zonder titel
    let r = await api(base, '/api/supplier/pr/plan', { tekst: '', publiceerOp: new Date(Date.now() + 3600000).toISOString() }, sup);
    assert.equal(r.status, 400, 'lege tekst geweigerd');
    r = await api(base, '/api/supplier/pr/plan', { tekst: 'x', publiceerOp: new Date(Date.now() - 3600000).toISOString() }, sup);
    assert.equal(r.status, 400, 'verleden geweigerd');
    // een verkeerd jaartal: dezelfde grens als op de balie, anders gaat hij een jaar te laat of nooit
    r = await api(base, '/api/supplier/pr/plan', { tekst: 'x', publiceerOp: new Date(Date.now() + 367 * 86400000).toISOString() }, sup);
    assert.deepEqual([r.status, r.body.error], [400, 'Kies een geldig moment, binnen een jaar.']);
    r = await api(base, '/api/supplier/pr/plan', { soort: 'deal', tekst: 'x', publiceerOp: new Date(Date.now() + 3600000).toISOString() }, sup);
    assert.equal(r.status, 400, 'deal zonder titel geweigerd');

    /* ZONDER TIJDZONE IS TIEN UUR OVERAL EEN ANDER MOMENT. Een server op UTC maakte er in
       Nederland elf uur van. Er wordt niet geraden: er staat niets gepland, en de zin zegt
       wat de manager kan doen. Het scherm zelf stuurt hem mee (marketing-ontvangers.e2e.js). */
    const kaal = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 16);
    r = await api(base, '/api/supplier/pr/plan', { tekst: 'Ontbijt om tien uur.', publiceerOp: kaal }, sup);
    assert.equal(r.status, 400, JSON.stringify(r.body)); assert.match(r.body.error, /laad de pagina opnieuw/);
    assert.deepEqual((await api(base, '/api/supplier/pr/overzicht', {}, sup)).body.campagnes, []);

    // een plan ver vooruit: blijft gepland en is weg te halen
    r = await api(base, '/api/supplier/pr/plan', { tekst: 'Volgende maand een nieuwe kaart.', publiceerOp: new Date(Date.now() + 30 * 86400000).toISOString() }, sup);
    assert.equal(r.status, 200);
    const verWeg = r.body.campagne.id;
    r = await api(base, '/api/supplier/pr/plan/weg', { id: verWeg }, sup);
    assert.equal(r.status, 200, 'gepland plan weggehaald');

    /* HET LOGBOEK NOEMT HET MOMENT IN DE TIJD VAN DE ZAAK (Ibiza), net als de balie. In de
       zomer is vijf over tien 's avonds UTC daar al vijf over twaalf, op de volgende dag. */
    const zomer = (j) => j + '-07-14T22:05:00.000Z', dit = new Date().getUTCFullYear(), jaar = Date.parse(zomer(dit)) > Date.now() + 60000 ? dit : dit + 1;
    r = await api(base, '/api/supplier/pr/plan', { tekst: 'Middernachtconcert.', publiceerOp: zomer(jaar) }, sup);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const logboek = async () => (await api(base, '/api/supplier/activity', { aantal: 20 }, sup)).body.activity.map((x) => x.text);
    let log = await logboek();
    assert.ok(log.includes('plande een campagne (post) voor 15-7-' + jaar + ' om 00:05 uur'), JSON.stringify(log.slice(0, 3)));
    // en weghalen staat er net zo goed in: anders lijkt hij voor wie het naleest nog te komen
    assert.equal((await api(base, '/api/supplier/pr/plan/weg', { id: r.body.campagne.id }, sup)).status, 200);
    log = await logboek();
    assert.equal(log[0], 'haalde een geplande campagne (post) voor 15-7-' + jaar + ' om 00:05 uur weg', JSON.stringify(log.slice(0, 3)));

    // een plan dat zo meteen rijp is: het overzicht publiceert het vanzelf
    r = await api(base, '/api/supplier/pr/plan', { tekst: 'Vanavond een proeverij aan zee.', publiceerOp: new Date(Date.now() + 800).toISOString() }, sup);
    assert.equal(r.status, 200);
    /* WACHTEN TOT HET PLAN RIJP EN GEPLAATST IS, en niet 1200 ms gokken.

       Het plan staat op `publiceerOp = nu + 800 ms`, en het overzicht plaatst
       het bij het eerste opvragen daarna. Er zijn dus twee dingen nodig: de
       klok moet voorbij dat moment zijn, en er moet iemand kijken. De 1200 ms
       dekten het eerste met marge en het tweede met geluk. Nu vragen we het
       overzicht net zo lang op tot de campagne op `geplaatst` staat -- dat is
       het teken, en het opvragen IS meteen de handeling die hem plaatst. */
    let c = null;
    {
      const eind = Date.now() + 20000;
      for (;;) {
        r = await api(base, '/api/supplier/pr/overzicht', {}, sup);
        assert.equal(r.status, 200);
        c = (r.body.campagnes || []).find(x => x.tekst.includes('proeverij'));
        if (c && c.status === 'geplaatst') break;
        if (Date.now() >= eind) throw new Error('het rijpe plan werd binnen 20 s niet geplaatst (stand: ' +
          (c ? c.status : 'campagne niet gevonden') + ')');
        await slaap(50);
      }
    }
    assert.equal(c.status, 'geplaatst', 'rijp plan is gepubliceerd');
    assert.ok(c.postId, 'met een echte Salon-post');
    assert.ok(r.body.bereik.some(p => p.tekst.includes('proeverij')), 'en telt mee in het bereik');

    // net te laat om hem tegen te houden: dat is geen "niet gevonden", hij is voor iedereen te lezen
    r = await api(base, '/api/supplier/pr/plan/weg', { id: c.id }, sup);
    assert.deepEqual([r.status, r.body.error], [409, 'Deze post staat al op De Salon; van de planning halen kan niet meer.']);
    assert.equal((await api(base, '/api/supplier/pr/plan/weg', { id: 'nooitgepland' }, sup)).status, 404);
  } finally {
    stop(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

test('2. nieuwsbrief met 7-dagenrem, en de rolgrens voor de hele kamer', async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  try {
    const roster = (await api(base, '/api/supplier/roster', { code: 'KIKUNOI' })).body;
    const mgr = roster.staff.find(x => x.role === 'manager');
    const med = roster.staff.find(x => x.role !== 'manager');
    const supM = (await api(base, '/api/supplier/login', { code: 'KIKUNOI', staffId: mgr.id, pin: '1234' })).body.token;
    const supW = (await api(base, '/api/supplier/login', { code: 'KIKUNOI', staffId: med.id, pin: '5678' })).body.token;

    // zonder onderwerp geen brief, en een te lange wordt niet stil afgeknipt
    let r = await api(base, '/api/supplier/pr/nieuwsbrief', { onderwerp: '', tekst: 'x' }, supM);
    assert.equal(r.status, 400);
    r = await api(base, '/api/supplier/pr/nieuwsbrief', { onderwerp: 'Nieuws', tekst: 'a'.repeat(4001) }, supM);
    assert.equal(r.status, 400); assert.match(r.body.error, /4000 tekens; dit zijn er 4001/);
    r = await api(base, '/api/supplier/pr/nieuwsbrief', { onderwerp: 'b'.repeat(121), tekst: 'x' }, supM);
    assert.equal(r.status, 400); assert.match(r.body.error, /120 tekens; dit zijn er 121/);

    /* AAN NIEMAND IS GEEN BRIEF. Er staat niemand op de lijst: dat wordt gezegd, en de rem van
       zeven dagen gaat niet lopen. Voor 22 december 2026 zat een zaak daarna een week vast. */
    r = await api(base, '/api/supplier/pr/nieuwsbrief', { onderwerp: 'Nieuws van het huis', tekst: 'De herfstkaart staat online.' }, supM);
    assert.equal(r.status, 409); assert.match(r.body.error, /nog niemand aangemeld/);
    r = await api(base, '/api/supplier/pr/overzicht', {}, supM);
    assert.deepEqual([r.body.nieuwsbrief.magWeer, r.body.nieuwsbrief.laatste], [true, null]);

    // staat er wel iemand op de lijst, dan gaat hij weg, heel
    const lezer = await lid(base, TMP, 'pr-lezer@example.test');
    assert.equal((await api(base, '/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lezer)).status, 200);
    const lang = 'De herfstkaart staat online. ' + 'c'.repeat(3960) + ' Tot snel.';
    r = await api(base, '/api/supplier/pr/nieuwsbrief', { onderwerp: 'Nieuws van het huis', tekst: lang }, supM);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.verstuurd, null, 'onder de vijf ziet een zaak geen aantal');
    assert.match(r.body.tekst, /minder dan 5 aangemelde leden/);
    const post = await api(base, '/api/member/rtmail/inbox', {}, lezer);
    assert.ok(JSON.stringify(post.body).includes('Nieuws van het huis'), 'de brief ligt in het postvak');
    // de rem: een tweede brief binnen 7 dagen wordt geweigerd
    r = await api(base, '/api/supplier/pr/nieuwsbrief', { onderwerp: 'Nog een keer', tekst: 'Te snel.' }, supM);
    assert.equal(r.status, 429, 'de 7-dagenrem staat erop');
    // het overzicht weet het ook
    r = await api(base, '/api/supplier/pr/overzicht', {}, supM);
    assert.equal(r.body.nieuwsbrief.magWeer, false);
    assert.equal(r.body.nieuwsbrief.laatste.onderwerp, 'Nieuws van het huis');

    /* DE ROLGRENS, EN WAAROM DIT NIET `>= 400` MAG ZIJN.

       De manager heeft hierboven net een nieuwsbrief verstuurd, en daarop staat
       een rem van zeven dagen. Een medewerker die /nieuwsbrief aanriep kreeg dus
       een 429 van die rem -- ook als de managerOnly-poort helemaal weg zou zijn.
       De toets slaagde op het verkeerde antwoord.

       Nu eisen we 401 of 403: de POORT moet weigeren, niet de rem. Een 429 is
       hier een fout, want die zegt "je mag wel, maar niet nu". */
    for (const pad of ['/api/supplier/pr/overzicht', '/api/supplier/pr/plan', '/api/supplier/pr/nieuwsbrief']) {
      r = await api(base, pad, { onderwerp: 'x', tekst: 'x', publiceerOp: new Date(Date.now() + 3600000).toISOString() }, supW);
      assert.ok(r.status === 401 || r.status === 403,
        pad + ' hoort de medewerker op de POORT te weigeren (401/403), niet met ' + r.status +
        ' -- een 429 komt van de zevendagenrem en bewijst niets over de rol');
    }
  } finally {
    stop(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

/* INGEPLAND, EN DAN VERANDERT ER IETS. De klok loopt hier elke 200 ms, zonder dat iemand
   het overzicht opent. */
test('3. wat gepland stond gaat niet de deur uit als RTG de zaak stilzet of zij haar Salon uitzet', async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_STORE: 'json', RTG_DATA_DIR: TMP, RTG_PRKLOK_MS: '200' } });
  try {
    let sup = await manager(base);
    const kantoor = await kantoorAlsPersoon(base);
    assert.ok(kantoor, 'kantoor binnen');
    const over = (ms) => new Date(Date.now() + ms).toISOString();
    const plan = async (body) => api(base, '/api/supplier/pr/plan', { publiceerOp: over(3000), ...body }, sup);
    const campagne = async (tekst) => (await api(base, '/api/supplier/pr/overzicht', {}, sup)).body.campagnes.find(x => x.tekst === tekst);
    const bereik = async () => (await api(base, '/api/supplier/pr/overzicht', {}, sup)).body.bereik.map(p => p.tekst);

    // te lang wordt gezegd en niet afgeknipt; er staat dan ook niets gepland
    for (const [body, zin] of [[{ tekst: 'd'.repeat(601) }, /600 tekens; dit zijn er 601/], [{ soort: 'deal', titel: 'Amuse', tekst: 'd'.repeat(401) }, /400 tekens; dit zijn er 401/],
      [{ soort: 'deal', titel: 'e'.repeat(81), tekst: 'x' }, /80 tekens; dit zijn er 81/], [{ tekst: 'Met een foto die er niet is', photoIndex: 99 }, /Deze foto staat niet op uw pagina/]]) {
      const r = await plan(body);
      assert.equal(r.status, 400, JSON.stringify(r.body)); assert.match(r.body.error, zin);
    }
    assert.deepEqual((await api(base, '/api/supplier/pr/overzicht', {}, sup)).body.campagnes, []);

    // DE SALON UIT IN DE BOARDROOM: wat er stond blijft staan met de reden, en erbij plannen kan niet
    assert.equal((await plan({ tekst: 'Vanavond livemuziek.' })).status, 200);
    let r = await api(base, '/api/supplier/zaak/functie', { id: 'salon', aan: false }, sup);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    let c = await tot('de klok komt langs', async () => { const x = await campagne('Vanavond livemuziek.'); return x.status !== 'gepland' && x; });
    assert.equal(c.status, 'tegengehouden'); assert.match(c.reden, /Salon-marketing staat uit/);
    r = await plan({ tekst: 'Toch nog een.' });
    assert.equal(r.status, 409); assert.match(r.body.error, /Salon-marketing staat uit/);
    assert.equal((await api(base, '/api/supplier/zaak/functie', { id: 'salon', aan: true }, sup)).status, 200);
    assert.ok(!(await bereik()).includes('Vanavond livemuziek.'), 'en hij komt niet alsnog vanzelf');
    assert.equal((await api(base, '/api/supplier/pr/plan/weg', { id: c.id }, sup)).status, 200, 'de manager haalt hem weg');

    // DOOR RTG GESCHORST: niets op De Salon, en niemand kan zich nog aanmelden voor haar post
    const lezer = await lid(base, TMP, 'pr-schorsing@example.test');
    assert.equal((await api(base, '/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lezer)).status, 200);
    assert.equal((await api(base, '/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false }, lezer)).status, 200);
    assert.equal((await plan({ tekst: 'Morgen een nieuwe kaart.' })).status, 200);
    r = await api(base, '/api/office/partner/status', { code: 'KIKUNOI', status: 'geschorst', reden: 'toets' }, kantoor);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    r = await api(base, '/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lezer);
    assert.equal(r.status, 409); assert.match(r.body.error, /niet actief op RTG/);
    assert.equal((await api(base, '/api/member/zaakpost', { ook: 'KIKUNOI' }, lezer)).body.ook, null, 'haar aanmeldlink biedt niets meer aan');
    assert.equal((await api(base, '/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: false }, lezer)).status, 200, 'afmelden kan altijd');
    // een geschorste zaak kan zelf niet meer kijken; dat de klok geweest is staat in de opslag
    await tot('de klok komt ook bij een geschorste zaak langs', () => {
      try { return JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8')).campagnes.KIKUNOI.some((x) => x.tekst === 'Morgen een nieuwe kaart.' && x.status !== 'gepland'); }
      catch (e) { return false; }
    });
    assert.equal((await api(base, '/api/office/partner/status', { code: 'KIKUNOI', status: 'actief' }, kantoor)).status, 200);
    sup = await manager(base);
    c = await campagne('Morgen een nieuwe kaart.');
    assert.equal(c.status, 'tegengehouden'); assert.match(c.reden, /door RTG stilgezet/);
    assert.ok(!(await bereik()).includes('Morgen een nieuwe kaart.'));
  } finally {
    stop(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

/* DE SERVER STOND STIL. Drie posten van de balie waren in die tijd aan de beurt; de eerste
   ronde na de herstart komt ze tegen, zonder dat iemand het overzicht opent. De stilstand is
   nagemaakt door hun moment terug te zetten terwijl de server uit is. */
test('4. na een stilstand gaat een post van dagen terug niet meer weg, en een latere zegt dat hij later ging', async () => {
  const TMP = verseDataDir(), bestand = path.join(TMP, 'db.json');
  const start = (ms) => startServer({ env: { SMTP_URL: '', RTG_STORE: 'json', RTG_DATA_DIR: TMP, RTG_PRKLOK_MS: ms } });
  let srv = await start('600000');
  try {
    let sup = await manager(srv.base);
    const goed = async (pad, body) => { const r = await api(srv.base, '/api/supplier/' + pad, body, sup); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
    await goed('marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon'] });
    const terug = { 'Vanavond livemuziek vanaf acht uur.': 3 * 1440, 'Vandaag verse vis.': 45, 'De luiken staan open.': 1 };
    for (const concept of Object.keys(terug)) {
      const v = (await goed('marketing/balie/voorstel', { soort: 'post', uitgang: 'salon', concept })).voorstel;
      await goed('marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', moment: new Date(Date.now() + 3600000).toISOString() });
    }
    await stopNet(srv.child);
    const d = JSON.parse(fs.readFileSync(bestand, 'utf8'));
    assert.equal(d.campagnes.KIKUNOI.length, 3);
    for (const c of d.campagnes.KIKUNOI) c.publiceerOp = new Date(Date.now() - terug[c.tekst] * 60000).toISOString();
    fs.writeFileSync(bestand, JSON.stringify(d));

    srv = await start('200');
    const stand = () => JSON.parse(fs.readFileSync(bestand, 'utf8')).campagnes.KIKUNOI;
    await wachtOpWaarde(() => stand().every((c) => c.status !== 'gepland'), { ms: 20000, wat: 'de eerste ronde na de herstart' });
    sup = await manager(srv.base);
    const op = Object.fromEntries((await goed('marketing/balie', {})).voorstellen.map((v) => [v.concept, v]));
    const muziek = op['Vanavond livemuziek vanaf acht uur.'], vis = op['Vandaag verse vis.'];
    assert.deepEqual([muziek.uitgevoerd, muziek.uitgangReden, muziek.terug],
      [false, 'niet geplaatst: het gekozen moment was al meer dan zes uur voorbij; kies een nieuw moment als de post nog klopt', true]);
    assert.match(vis.uitkomst, /^geplaatst op De Salon, 4[5-9] minuten later dan gepland$/);
    assert.equal(op['De luiken staan open.'].uitkomst, 'geplaatst op De Salon, zoals gepland');
    const over = await goed('pr/overzicht', {});
    assert.deepEqual(over.bereik.map((p) => p.tekst).filter((t) => t in terug).sort(), ['De luiken staan open.', 'Vandaag verse vis.']);
    const bel = JSON.parse(fs.readFileSync(bestand, 'utf8')).supplierNotifications.KIKUNOI.filter((n) => /livemuziek/.test(n.body));
    assert.equal(bel.length, 1, 'de managers horen het in de bel');

    /* Terug naar de balie en een nieuw moment: dan staat hij weer gewoon op de planning. */
    const weer = (await goed('marketing/balie/beslis', { id: muziek.id, actie: 'terugnemen' })).voorstel;
    const na = (await goed('marketing/balie/beslis', { id: weer.id, actie: 'goedkeuren', versie: weer.versie, moment: new Date(Date.now() + 86400000).toISOString() })).voorstel;
    assert.equal(na.gepland.stand, 'gepland');
  } finally {
    stop(srv.child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

/* TWEE KEER HETZELFDE IS EEN KEER. Een dubbele klik stuurt het verzoek twee keer; dan stond de
   post twee keer op de planning, kwam hij twee keer op De Salon en kreeg elke volger twee
   meldingen. Wat anders is, blijft gewoon een eigen plan. */
test('5. een gelijk plan staat er een keer, ook bij een dubbele klik', async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_PRKLOK_MS: '600000' } });
  try {
    const sup = await manager(base), op = new Date(Date.now() + 86400000).toISOString();
    const plan = (meer) => api(base, '/api/supplier/pr/plan', { tekst: 'Vrijdag live muziek.', publiceerOp: op, ...meer }, sup);
    // met PostgreSQL delen de toetsen van dit bestand een database: wat al geplaatst is, is niet van deze toets
    const lijst = async () => (await api(base, '/api/supplier/pr/overzicht', {}, sup)).body.campagnes.filter((c) => c.status !== 'geplaatst');
    const gelogd = async () => (await api(base, '/api/supplier/activity', { aantal: 100 }, sup)).body.activity.filter((x) => /plande een campagne/.test(x.text)).length;
    const eerder = await gelogd();
    const [een, twee] = await Promise.all([plan(), plan({ tekst: '  Vrijdag live muziek. ' })]);
    assert.deepEqual([een.status, twee.status], [200, 200], JSON.stringify([een.body, twee.body]));
    assert.equal(een.body.campagne.id, twee.body.campagne.id, 'beide antwoorden wijzen dezelfde post aan');
    assert.deepEqual([een.body.stondAl, twee.body.stondAl].filter(Boolean), [true], 'en een van de twee zegt dat hij er al stond');
    assert.deepEqual((await lijst()).map((c) => c.id), [een.body.campagne.id]);
    assert.equal(await gelogd() - eerder, 1, 'ook het logboek noemt hem een keer');

    /* Een andere tekst, een ander moment, een aanbieding, of een aanbieding met een andere titel. */
    const later = new Date(Date.parse(op) + 60000).toISOString();
    for (const meer of [{ tekst: 'Zaterdag live muziek.' }, { publiceerOp: later }, { soort: 'deal', titel: 'Een glas' }, { soort: 'deal', titel: 'Een fles' }]) {
      const r = await plan(meer);
      assert.deepEqual([r.status, r.body.stondAl], [200, undefined], JSON.stringify(meer));
    }
    assert.equal((await lijst()).length, 5);

    /* Vol is vol, maar wat er al staat is niet te veel. */
    for (let i = 5; i < 20; i++) assert.equal((await plan({ tekst: 'Post ' + i })).status, 200);
    assert.equal((await plan({ tekst: 'Post 20' })).status, 409);
    assert.equal((await plan()).body.stondAl, true);

    /* Een tegengehouden post staat niet op de planning: dezelfde tekst op hetzelfde moment
       is dan een nieuwe poging en geen dubbele. */
    for (const c of await lijst()) await api(base, '/api/supplier/pr/plan/weg', { id: c.id }, sup);
    const net = new Date(Date.now() - 20000).toISOString();
    const a = (await plan({ publiceerOp: net })).body.campagne;
    await api(base, '/api/supplier/zaak/functie', { id: 'salon', aan: false }, sup);
    assert.deepEqual((await lijst()).map((c) => c.status), ['tegengehouden']);
    await api(base, '/api/supplier/zaak/functie', { id: 'salon', aan: true }, sup);
    const b = await plan({ publiceerOp: net });
    assert.equal(b.status, 200, JSON.stringify(b.body));
    assert.equal(b.body.stondAl, undefined); assert.notEqual(b.body.campagne.id, a.id);

    /* DE BALIE ZET IN DEZELFDE PLANNING (salon/voorbalie.js), en vraagt dus hetzelfde. Keurt een
       manager daar een post goed die de PR-kamer al plande, dan komt hij er niet nog eens bij en
       zegt de kaart waarom. Een ander moment is gewoon een eigen plan. */
    const balie = async (pad, body) => { const r = await api(base, '/api/supplier/marketing' + pad, body, sup); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.voorstel; };
    await balie('/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon'] });
    await plan({ tekst: 'Zondag brunch.' });
    const brunch = async () => (await lijst()).filter((c) => c.tekst === 'Zondag brunch.').map((c) => [c.publiceerOp, !!c.balie]);
    const v = await balie('/balie/voorstel', { soort: 'post', uitgang: 'salon', concept: 'Zondag brunch.' });
    const keur = (moment) => balie('/balie/beslis', { id: v.id, actie: 'goedkeuren', versie: v.versie, moment });
    const nee = await keur(op);
    assert.equal(nee.status, 'wacht', JSON.stringify(nee));
    assert.match(nee.uitgangReden, /staat al op de planning voor /);
    assert.deepEqual(await brunch(), [[op, false]], 'hij staat er een keer');
    assert.equal((await keur(later)).status, 'goedgekeurd');
    assert.deepEqual((await brunch()).sort(), [[op, false], [later, true]]);
  } finally {
    stop(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
