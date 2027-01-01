/* BELLEN MET RTG -- de twee schermen.

   De routes waren al beproefd; deze toetsen gaan over wat een mens ziet en kan.
   Wat ze vastleggen:

   1. EEN RTG-LID KRIJGT DE BELKNOP NIET, MAAR WEL DE WEG NAAR EEN MENS. Bellen
      is een pas-dienst; hulp is dat niet. Als die twee op het scherm door elkaar
      gaan lopen, verkopen we toegang tot hulp.
   2. Het belscherm zegt wat er GEBEURT en belooft geen wachttijd.
   3. Er is een MEELEESBAAN. Een live gesprek zonder weg naar tekst sluit een
      dove deelnemer uit, en bij een hulplijn weegt dat het zwaarst: wie niet kan
      bellen, houdt anders geen kanaal over waar de rest er wel een bij kreeg.
   4. De medewerker ziet de oproep rinkelen en kan hem aannemen.
   5. BEELD EN GELUID KOMEN AAN. "Opgenomen" is nog geen verbinding: de cockpit
      luisterde ooit naar de verkeerde stroom, en toen stond alles hierboven
      groen terwijl geen enkel gesprek tot stand kwam.
   6. EEN TWEEDE OPROEP LAAT HET LOPENDE GESPREK STAAN. De rinkel tekende het
      werkblad opnieuw en nam de gesprekskaart mee: geen beeld en geen
      ophangknop meer, terwijl het lid doordeelde en de microfoon open bleef.
   7. EN DE KAART BLIJFT TOT HET VOLGENDE GESPREK ER ECHT IS. Een collega die net
      eerder is of een trage lijn mag niet wissen wat daar staat.

   Draait alleen waar Playwright met een passende browser staat; anders
   overgeslagen. Draai: npm run e2e */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { laadScherm, startServer, stop, browserOpties, geenBrowser, nepMediaArgs,
  letOpFouten, installeerNepMicrofoon, kantoorAlsPersoon, elevateTier, volgVerzoeken, wachtOpRust, wachtOpSchil } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadScherm();
const {openActie,weergaven}=require('./lib/persoonlijk-ds');

async function api(base, pad, body, tok) {
  const r = await fetch(base + pad, { method: 'POST',
    headers: Object.assign({ 'content-type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
    body: JSON.stringify(body || {}) });
  return r.json();
}

async function metLid(pas, fn) {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bel-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'RTG-OFFICE' } });
  let browser;
  try {
    const mail = 'belscherm' + pas + '@x.nl';
    const reg = await api(base, '/api/auth/register', { name: 'Bel Lid', email: mail, phone: '061234571' + pas.length,
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    let token = reg.token;
    if (pas !== 'rtg') {
      await elevateTier(base, token, pas);
      const her = await api(base, '/api/auth/login', { login: mail, password: 'geheim123', pasApp: pas });
      token = her.token || token;
    }
    const balie = await kantoorAlsPersoon(base);
    /* Nepmedia: de browser levert een camera en microfoon die er niet zijn, en
       vraagt er ook niet om. Zonder deze vlaggen blijft elke beltoets hangen op
       een toestemmingsvenster dat niemand kan wegklikken. */
    /* browserOpties() verwacht een OBJECT met `args`, geen kale array. Hier
       stond `browserOpties(pw, nepMediaArgs())`, en dan verdwijnen de vlaggen
       geruisloos: de toets zag daarna "wij kunnen uw microfoon niet gebruiken"
       en dat leek een fout in het scherm terwijl het de opstelling was. */
    browser = await pw.chromium.launch(browserOpties(pw, { args: nepMediaArgs() }));
    const ctx = await browser.newContext({ viewport: { width: 900, height: 1000 },
      reducedMotion:'reduce', serviceWorkers:'block', permissions: ['microphone', 'camera'] });
    /* Een ECHTE live audiotrack uit Web Audio, want een RTCPeerConnection heeft
       aan een kaal testobject niets. */
    await installeerNepMicrofoon(ctx);
    await ctx.addInitScript((t) => {
      try { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {}
    }, token);
    const page = await ctx.newPage();
    await fn(page, base, token, balie, ctx);
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
}

const nieuwLid = async (base) => (await api(base, '/api/auth/register', { name: 'Tweede Lid', email: 'tweede@x.nl',
  phone: '0612345799', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;

/* De cockpit, op het blad Bellen, met zijn live stroom open: een rinkel van
   voor dat moment komt daar niet aan. */
async function cockpit(ctx, base, balie, blad = 'bel') {
  const kantoor = await ctx.newPage();
  await volgVerzoeken(kantoor);
  await kantoor.addInitScript((t) => { try { localStorage.setItem('rtg_office_token', t); } catch (e) {} }, balie);
  /* De stroom gaat open met het bord zelf, op welk blad ook. */
  const stroom = kantoor.waitForResponse((r) => r.url().includes('/api/office/stream?'), { timeout: 20000 });
  await kantoor.goto(base + '/apps/service.html', { waitUntil: 'domcontentloaded' });
  await wachtOpSchil(kantoor);
  await stroom;
  if (blad === 'bel') await kantoor.click('#tBel', { timeout: 20000 });
  return kantoor;
}
/* EEN TRAGE LIJN ZONDER KLOK: het verzoek blijft liggen tot de toets het loslaat.
   Zo staat de volgorde vast, hoe druk de machine ook is. */
async function houdVast(page, pad) {
  let los; const poort = new Promise(k => { los = k; });
  await page.route(pad, async (r) => { await poort; await r.continue(); });
  return los;
}

test('een RTG-lid ziet geen belknop, maar wel de weg naar een mens', { skip: geenBrowser(pw) }, async () => {
  await metLid('rtg', async (page, base) => {
    await page.goto(base + '/apps/service-bel.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !/Bezig met laden/.test(document.body.textContent), null, { timeout: 20000 });
    const tekst = await page.textContent('#main');
    assert.match(tekst, /Lifestyle|Business/, 'de weigering zegt niet waar bellen bij hoort');
    /* DE KERN. Zonder deze zin leest "u mag niet bellen" als "u krijgt geen
       hulp", en dan is een mens stilletjes een pas-dienst geworden. */
    assert.match(tekst, /mens/i, 'het scherm noemt de weg naar een mens niet');
    assert.equal(await page.locator('#bAudio').count(), 0, 'er staat toch een belknop');
    await weergaven(page,'servicebel-toegang');
  });
});

test('een Lifestyle-lid belt, en het scherm belooft geen wachttijd', { skip: geenBrowser(pw) }, async () => {
  await metLid('lifestyle', async (page, base, token) => {
    const fouten=[];letOpFouten(page,fouten);
    await page.goto(base + '/apps/service-bel.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#bAudio', { timeout: 20000 });
    await weergaven(page,'servicebel-start');
    const belLos=await houdVast(page,'**/api/service/bel');
    await openActie(page,'Bellen met RTG');
    assert.equal(await page.locator('#bAudio').isDisabled(),true);
    assert.equal(await page.locator('#bVideo').isDisabled(),true);
    belLos();
    await page.waitForSelector('#bStop', { timeout: 20000 });

    const tekst = await page.textContent('#main');
    assert.match(tekst, /rinkelt/i, 'het scherm zegt niet wat er gebeurt');
    assert.doesNotMatch(tekst, /wachttijd|nummer \d|binnen \d+ minu/i,
      'er wordt een wachttijd beloofd die niemand meet: ' + tekst);
    /* De melder hoort waar zijn verhaal blijft, ook als er niet wordt opgenomen. */
    assert.match(tekst, /SUP-/, 'het scherm noemt de zaak niet waar de melding blijft staan');

    /* DE MEELEESBAAN. Bij een hulplijn is dit geen extraatje: wie niet kan
       bellen houdt anders geen kanaal over waar de rest er wel een bij kreeg. */
    assert.equal(await page.locator('[data-meelees]').count(), 1,
      'er is geen weg naar tekst in dit gesprek');

    const mijn = await api(base, '/api/service/bel/mijn', {}, token);
    assert.equal(mijn.gesprekken.length, 1);
    assert.equal(mijn.gesprekken[0].status, 'rinkelt');
    assert.equal(await page.locator('#stand').getAttribute('role'),'status');
    await weergaven(page,'servicebel-gesprek');
    await openActie(page,'Gesprek beëindigen');
    await page.getByText('Klaar',{exact:true}).waitFor();
    const na=await api(base,'/api/service/bel/mijn',{},token);
    assert.ok(na.gesprekken.every(g=>g.status!=='rinkelt' && g.status!=='bezig'));
    assert.deepEqual(fouten,[]);
  });
});

test('de cockpit ziet de oproep rinkelen en neemt op', { skip: geenBrowser(pw) }, async () => {
  await metLid('business', async (page, base, token, balie, ctx) => {
    const g = (await api(base, '/api/service/bel', {}, token)).gesprek;
    const kantoor = await cockpit(ctx, base, balie);
    await kantoor.waitForSelector('[data-neem]', { timeout: 20000 });

    const rij = await kantoor.textContent('#main');
    assert.match(rij, new RegExp(g.id), 'de oproep staat niet in de belrij');
    /* Het bord legt uit waarom een RTG-lid hier niet tussen staat -- anders
       leest een medewerker de afwezigheid als een storing. */
    assert.match(rij, /ondergrens|wacht op een mens/i,
      'het bord legt niet uit dat een RTG-lid via de wachtrij komt en niet via de lijn');

    await kantoor.click('[data-neem]');
    await kantoor.waitForSelector('#bStop', { timeout: 20000 });
    assert.equal(await kantoor.locator('[data-meelees]').count(), 1,
      'de medewerker heeft geen weg naar tekst');

    const na = await api(base, '/api/office/service/gesprekken', {}, balie);
    assert.equal(na.gesprekken[0].status, 'bezig', 'de oproep staat niet op bezig');
    assert.ok(na.gesprekken[0].mens, 'er staat geen naam onder het aangenomen gesprek');
  });
});

/* Een lopende meekijksessie: het lid deelt, de medewerker kijkt mee. */
async function meekijken(page, base, token, balie, ctx) {
  const { zaak } = await api(base, '/api/service/open', { titel: 'Kijk even mee', tekst: 'Het lukt niet' }, token);
  /* Alleen de schermkiezer is nagebootst; de track is echt en rijdt over de
     echte WebRTC-verbinding. */
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const doek = document.createElement('canvas'); doek.width = 640; doek.height = 360;
      const pen = doek.getContext('2d'); let n = 0;
      setInterval(() => { pen.fillStyle = n++ % 2 ? '#fff' : '#000'; pen.fillRect(0, 0, 640, 360); }, 50);
      return doek.captureStream(15);
    };
  });
  await page.goto(base + '/apps/service-bel.html?ondersteuning=1&zaak=' + zaak.id, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#bSupport',{timeout:20000});
  await openActie(page,'Meekijksessie starten');
  await page.waitForSelector('#bDeel', { timeout: 20000 });
  assert.equal(await page.locator('#bDeel').isDisabled(), true, 'delen kan al voordat er een medewerker is');

  const kantoor = await cockpit(ctx, base, balie);
  await kantoor.click('[data-neem]', { timeout: 20000 });

  await page.waitForSelector('#bDeel:not([disabled])', { timeout: 20000 });
  const sporen = () => kantoor.evaluate(() => {
    const v = document.querySelector('#bExtern'), s = v && v.srcObject;
    return { beeld: s ? s.getVideoTracks().length : 0, geluid: s ? s.getAudioTracks().length : 0 };
  });
  assert.deepEqual(await sporen(), { beeld: 0, geluid: 1 }, 'er is beeld voordat het lid iets deelt, of er is geen geluid');

  await openActie(page,'Mijn scherm delen');
  await kantoor.waitForFunction(() => document.querySelector('#bExtern').videoWidth > 0, null, { timeout: 20000 });
  assert.deepEqual(await sporen(), { beeld: 1, geluid: 1 }, 'het gedeelde scherm heeft het geluid van het lid vervangen');
  return { kantoor, zaak };
}

test('een RTG-lid deelt zijn scherm, en de medewerker krijgt beeld en houdt geluid', { skip: geenBrowser(pw) }, async () => {
  await metLid('rtg', meekijken);
});

test('een tweede oproep laat het lopende gesprek en het werkblad staan', { skip: geenBrowser(pw) }, async () => {
  await metLid('rtg', async (page, base, token, balie, ctx) => {
    const { kantoor, zaak } = await meekijken(page, base, token, balie, ctx);
    const leeft = () => kantoor.evaluate(() => {
      const v = document.querySelector('#bExtern'), s = v && v.srcObject;
      return { ophangen: !!document.querySelector('#bStop'), speelt: !!v && !v.paused,
        sporen: s ? s.getTracks().filter(x => x.readyState === 'live').length : 0 };
    });
    const heel = { ophangen: true, speelt: true, sporen: 2 };
    assert.deepEqual(await leeft(), heel);

    const ander = await nieuwLid(base);
    const zaak2 = (await api(base, '/api/service/open', { titel: 'Ik ook', tekst: 'Graag hulp' }, ander)).zaak;
    const rinkel = async () => (await api(base, '/api/service/bel', { id: zaak2.id, ondersteuning: true }, ander)).gesprek.id;
    const tweede = await rinkel();
    const neem = '[data-neem="' + tweede + '"]';
    await kantoor.waitForSelector(neem, { timeout: 20000 });
    assert.deepEqual(await leeft(), heel, 'de tweede oproep veegde het lopende gesprek weg');

    /* Een gesprek tegelijk: anders hoort het eerste lid het tweede gesprek mee. */
    await kantoor.click(neem);
    await kantoor.waitForFunction(() => /nog in gesprek/.test(document.querySelector('#melding').textContent), null, { timeout: 20000 });
    const stand = async () => Object.fromEntries((await api(base, '/api/office/service/gesprekken', {}, balie))
      .gesprekken.map(g => [g.zaak, g.status]));
    assert.deepEqual(await stand(), { [zaak.id]: 'bezig', [zaak2.id]: 'rinkelt' });

    await kantoor.click('#bOpen');
    await kantoor.waitForSelector('#main .cockpit', { timeout: 20000 });
    assert.deepEqual(await leeft(), heel, '"Open de zaak" veegde het lopende gesprek weg');

    await kantoor.click('#bStop');
    await page.waitForFunction(() => /beëindigd/.test(document.querySelector('#stand').textContent), null, { timeout: 20000 });
    await kantoor.waitForFunction(() => !document.querySelector('#bStop'), null, { timeout: 20000 });
    assert.equal(await kantoor.locator('#main .cockpit').count(), 1, 'ophangen haalde de medewerker uit de zaak');
    assert.deepEqual(await stand(), { [zaak2.id]: 'rinkelt' });

    /* En na het ophangen kan de volgende gewoon. Op een trage lijn lijkt er na
       een klik niets te gebeuren; wie dan een ander aanklikt, neemt er toch een op. */
    const derde = (await api(base, '/api/service/bel', { id: zaak.id, ondersteuning: true }, token)).gesprek.id;
    const neemLos = await houdVast(kantoor, '**/gesprek/neem');
    await kantoor.click('#terug');
    await kantoor.click('#tBel', { timeout: 20000 });
    await kantoor.click(neem, { timeout: 20000 });
    await kantoor.click('[data-neem="' + derde + '"]');
    await kantoor.waitForFunction(() => /Een ogenblik/.test(document.querySelector('#melding').textContent), null, { timeout: 20000 });
    neemLos();
    await kantoor.waitForSelector('#bStop', { timeout: 20000 });
    await wachtOpRust(kantoor, '#main');
    assert.deepEqual(await stand(), { [zaak2.id]: 'bezig', [zaak.id]: 'rinkelt' }, 'er zijn twee gesprekken tegelijk aangenomen');

    /* Een oproep trekt de medewerker niet uit een ander blad, maar is daar WEL te
       zien: in de balk erboven, met een knop. */
    const staat = (kop) => kantoor.waitForFunction((k) => document.querySelector('#main').textContent.includes(k), kop, { timeout: 20000 });
    const teller = () => kantoor.evaluate(() => ({ rij: window.__rij }));
    await kantoor.evaluate(() => {
      window.__rij = 0;
      const haal = window.fetch;
      window.fetch = (...a) => { if (/service\/gesprekken$/.test(String(a[0]))) window.__rij += 1; return haal(...a); };
    });
    const op = (gesprek) => api(base, '/api/service/bel/eind', { gesprek }, ander);
    for (const [tab, kop] of [['#tPatronen', 'Vermoedens'], ['#tFouten', 'Wat er in browsers stukgaat'], ['#tKwaliteit', 'Zonder opnieuw uitleggen']]) {
      await kantoor.click(tab);
      await staat(kop);
      const id = await rinkel();
      await kantoor.waitForSelector('#belbalk [data-balkneem="' + id + '"]', { timeout: 20000 });
      assert.ok((await kantoor.textContent('#main')).includes(kop), 'een oproep verving het blad ' + tab);
      await op(id);
      await kantoor.click('#tWachtrij');
      await kantoor.click('#tBel', { timeout: 20000 });
      await staat('Wie er belt');
      assert.equal(await kantoor.locator('#belbalk [data-balkneem]').count(), 0, 'op het blad Bellen staat de oproep dubbel');
    }
    /* En een rij die laat binnenkomt, verdringt niet het blad dat er intussen staat. */
    const rijLos = await houdVast(kantoor, '**/service/gesprekken');
    const { rij } = await teller();
    await rinkel();
    await kantoor.waitForFunction((n) => window.__rij > n, rij, { timeout: 20000 });
    await kantoor.click('#tPatronen');
    await staat('Vermoedens');
    rijLos();
    await wachtOpRust(kantoor, '#main', { rondes: 2 });
    assert.match(await kantoor.textContent('#main'), /Vermoedens/, 'een late belrij verving het blad Patronen');
  });
});

test('de gesprekskaart blijft staan tot het volgende gesprek er echt is', { skip: geenBrowser(pw) }, async () => {
  await metLid('rtg', async (page, base, token, balie, ctx) => {
    const beller = async (tok, titel) => {
      const { zaak } = await api(base, '/api/service/open', { titel, tekst: 'Graag hulp' }, tok);
      return { bel: async () => (await api(base, '/api/service/bel', { id: zaak.id, ondersteuning: true }, tok)).gesprek.id,
        sein: (gesprek, kind, payload) => api(base, '/api/service/bel/signaal', { gesprek, kind, payload }, tok) };
    };
    const een = await beller(token, 'Kijk even mee'), twee = await beller(await nieuwLid(base), 'Ik ook');
    const kantoor = await cockpit(ctx, base, balie);
    const neemOp = async (gesprek) => {
      await kantoor.click('[data-neem="' + gesprek + '"]', { timeout: 20000 });
      await kantoor.waitForFunction((id) => (document.querySelector('#belKop') || {}).textContent === 'Gesprek ' + id, gesprek, { timeout: 20000 });
    };
    const kaart = () => kantoor.textContent('#belblad');

    const eerste = await een.bel();
    await neemOp(eerste);
    assert.equal(await kantoor.evaluate(() => document.activeElement.id), 'belKop', 'na Opnemen staat het toetsenbord nergens');

    /* Het lid typt terwijl de medewerker een antwoord schrijft. De baan vouwt
       open, en wat de medewerker schrijft blijft in de zaak. */
    await kantoor.click('#bOpen');
    await kantoor.click('#aTekst', { timeout: 20000 });
    await kantoor.keyboard.type('Ik kijk ');
    await een.sein(eerste, 'tekst', { r: 'Mijn scherm is zwart' });
    await kantoor.getByText('Mijn scherm is zwart').waitFor({ state: 'visible', timeout: 20000 });
    await kantoor.keyboard.type('met u mee');
    assert.equal(await kantoor.inputValue('#aTekst'), 'Ik kijk met u mee', 'de cursor sprong naar de baan met het lid');

    /* Het lid hangt op. Een collega is bij de volgende oproep net eerder: dan
       staat er nog wat er in dit gesprek is getypt. */
    await een.sein(eerste, 'hangup');
    await kantoor.waitForFunction(() => document.querySelector('#bStop').textContent === 'Sluiten', null, { timeout: 20000 });
    const tweede = await twee.bel();
    await kantoor.click('#terug');
    await kantoor.click('#tBel', { timeout: 20000 });
    await kantoor.waitForSelector('[data-neem="' + tweede + '"]', { timeout: 20000 });
    await api(base, '/api/office/service/gesprek/neem', { gesprek: tweede }, balie);
    await kantoor.click('[data-neem="' + tweede + '"]');
    await kantoor.waitForFunction(() => /is bezig/.test(document.querySelector('#melding').textContent), null, { timeout: 20000 });
    assert.match(await kaart(), /Mijn scherm is zwart/, 'een mislukte poging wiste de kaart van het vorige gesprek');
    await api(base, '/api/office/service/gesprek/eind', { gesprek: tweede }, balie);

    /* Een geslaagde poging ruimt hem wel op. En komt het antwoord op het ophangen
       pas als het volgende gesprek er al staat, dan blijft dat staan. */
    const derde = await twee.bel();
    await neemOp(derde);
    assert.doesNotMatch(await kaart(), /Mijn scherm is zwart/, 'de kaart toont wat een ander lid typte');
    const vierde = await een.bel();
    await kantoor.waitForSelector('[data-neem="' + vierde + '"]', { timeout: 20000 });
    const eindLos = await houdVast(kantoor, '**/gesprek/eind');
    await kantoor.click('#bStop');
    await neemOp(vierde);
    eindLos();
    await wachtOpRust(kantoor, '#belblad', { rondes: 2 });
    assert.match(await kaart(), new RegExp(vierde), 'het late ophangen wiste het nieuwe gesprek');
    const { gesprekken } = await api(base, '/api/office/service/gesprekken', {}, balie);
    assert.deepEqual(gesprekken.map(g => [g.id, g.status]), [[vierde, 'bezig']]);
  });
});

test('zonder microfoon is er wel een gesprek: meetypen en scherm delen werken', { skip: geenBrowser(pw) }, async () => {
  await metLid('rtg', async (page, base, token, balie, ctx) => {
    /* Het venster blijft open staan tot de toets het beantwoordt: eerst niet, dan ja. */
    await page.addInitScript(() => {
      const echt = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = (w) => new Promise((k) => { window.__geefMicrofoon = () => k(echt(w)); });
    });
    const { kantoor } = await meekijken(page, base, token, balie, ctx);
    const hoort = () => kantoor.evaluate(async () => {
      const uit = await BELMOTOR && document.querySelector('#bExtern').srcObject.getAudioTracks()[0];
      return !!uit && !uit.muted;
    });
    assert.equal(await hoort(), false, 'er kwam geluid terwijl het lid nog geen toestemming gaf');
    await page.evaluate(() => window.__geefMicrofoon());
    await kantoor.waitForFunction(() => {
      const t = document.querySelector('#bExtern').srcObject.getAudioTracks()[0]; return t && !t.muted;
    }, null, { timeout: 20000 });

    /* Stoppen met delen haalt het beeld bij de medewerker weg; opnieuw delen kan. */
    await openActie(page, 'Schermdelen stoppen');
    await kantoor.waitForFunction(() => /niet meer gedeeld/.test(document.querySelector('#belStand').textContent), null, { timeout: 20000 });
    assert.equal(await kantoor.evaluate(() => document.querySelector('#bExtern').srcObject.getVideoTracks().length), 0,
      'het laatste beeld bleef bij de medewerker staan');
    await openActie(page, 'Mijn scherm delen');
    await kantoor.waitForFunction(() => document.querySelector('#bExtern').videoWidth > 0, null, { timeout: 20000 });
  });
});

test('ophangen tijdens de microfoonvraag laat geen microfoon open, en een dubbelklik belt een keer', { skip: geenBrowser(pw) }, async () => {
  await metLid('business', async (page, base, token) => {
    await page.addInitScript(() => {
      window.__sporen = []; window.__vragen = 0;
      const echt = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = (w) => { window.__vragen += 1;
        return new Promise((k) => { window.__geef = async () => { const s = await echt(w); window.__sporen.push(...s.getTracks()); k(s); }; }); };
    });
    await page.goto(base + '/apps/service-bel.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#bAudio', { timeout: 20000 });
    await page.evaluate(() => { const b = document.querySelector('#bAudio'); b.click(); b.click(); });
    await page.waitForFunction(() => window.__vragen > 0, null, { timeout: 20000 });
    /* Er is nog niemand: een getypte regel is niet aangekomen, en dat staat erbij. */
    await page.click('.meelees-knop, [data-meelees] button');
    await page.fill('.meelees-veld', 'Bent u daar?');
    await page.click('.meelees-zend');
    await page.getByText('(niet aangekomen)').waitFor({ timeout: 20000 });
    await page.click('#bStop');
    await page.evaluate(() => window.__geef());
    await page.waitForFunction(() => window.__sporen.length && window.__sporen.every((t) => t.readyState === 'ended'), null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => window.__vragen), 1, 'een dubbelklik vroeg twee microfoons');
    assert.equal((await api(base, '/api/service/bel/mijn', {}, token)).gesprekken.length, 1);
  });
});

test('neemt niemand op, dan zegt het scherm dat en kan het lid opnieuw bellen', { skip: geenBrowser(pw) }, async () => {
  await metLid('business', async (page, base, token) => {
    await page.clock.install();
    await page.goto(base + '/apps/service-bel.html', { waitUntil: 'domcontentloaded' });
    await page.click('#bAudio', { timeout: 20000 });
    await page.waitForSelector('#bStop', { timeout: 20000 });
    /* De server beslist; hier zegt hij dat de oproep verlopen is. */
    await page.route('**/api/service/bel/mijn', async (r) => {
      const a = await r.fetch(), d = await a.json();
      d.gesprekken.forEach((g) => { g.status = 'gemist'; });
      await r.fulfill({ response: a, json: d });
    });
    await page.clock.fastForward(125000);
    await page.waitForSelector('#bWeer', { timeout: 20000 });
    assert.match(await page.textContent('#main'), /niet opgenomen/i);
    await page.click('#bWeer');
    await page.waitForSelector('#bStop', { timeout: 20000 });
    const { gesprekken } = await api(base, '/api/service/bel/mijn', {}, token);
    assert.deepEqual(gesprekken.map((g) => g.status).sort(), ['beeindigd', 'rinkelt']);
    assert.equal(new Set(gesprekken.map((g) => g.zaak)).size, 1, 'opnieuw bellen maakte een tweede zaak');
  });
});

test('opnemen kan vanuit de wachtrij, en twee vensters houden hun gesprek apart', { skip: geenBrowser(pw) }, async () => {
  await metLid('rtg', async (page, base, token, balie, ctx) => {
    const oproep = async (tok, titel) => {
      const { zaak } = await api(base, '/api/service/open', { titel, tekst: 'Graag hulp' }, tok);
      return (await api(base, '/api/service/bel', { id: zaak.id, ondersteuning: true }, tok)).gesprek.id;
    };
    const ander = await nieuwLid(base);
    const a = await cockpit(ctx, base, balie, 'wachtrij'), b = await cockpit(ctx, base, balie, 'wachtrij');
    const neem = async (venster, id) => {
      await venster.click('[data-balkneem="' + id + '"]', { timeout: 20000 });
      await venster.waitForFunction((k) => (document.querySelector('#belKop') || {}).textContent === 'Gesprek ' + k, id, { timeout: 20000 });
    };
    const een = await oproep(token, 'Een'); await neem(a, een);
    const twee = await oproep(ander, 'Twee'); await neem(b, twee);
    await api(base, '/api/service/bel/signaal', { gesprek: een, kind: 'tekst', payload: { r: 'Regel voor het eerste venster' } }, token);
    await api(base, '/api/service/bel/signaal', { gesprek: twee, kind: 'tekst', payload: { r: 'Regel voor het tweede venster' } }, ander);
    await a.getByText('Regel voor het eerste venster').waitFor({ timeout: 20000 });
    await b.getByText('Regel voor het tweede venster').waitFor({ timeout: 20000 });
    assert.doesNotMatch(await a.textContent('#belblad'), /tweede venster/);
    assert.doesNotMatch(await b.textContent('#belblad'), /eerste venster/);
  });
});
