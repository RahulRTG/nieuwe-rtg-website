/* EEN SCHERM DAT UIT ZICHZELF BEWAART, STUURT EEN BEWARING TEGELIJK, in een echte browser.

   Twee bewaringen die tegelijk onderweg zijn kunnen elkaar inhalen, en dan staat de oudste er terwijl het scherm
   "opgeslagen" zegt. Op een server houdt de opslag dat tegen (server/db/volgorde.js, test/volgorde.test.js); komen de
   twee bij verschillende servers binnen, dan kan alleen het scherm het voorkomen. Daarom twee schermen hier:

   1. Het schrift van een leerling (public/apps/foundation/schrift.html) bewaart na elke pauze in het typen en bij
      elke bordfoto.
   2. Het profiel in de Wereld (public/apps/wereld.html) bewaart elke keuze "wie mag dit zien".

   De toets houdt de eerste bewaring onderweg tegen en kijkt wat het scherm intussen doet.

   Draai los: node --test test/een-bewaring-tegelijk.e2e.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, wachtTot, wachtOpWaarde,
  maakBetaaldRtgTestaccount } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');

const { openActie } = require('./lib/persoonlijk-ds');
const pw = laadPlaywright();
const OVERSLAAN = geenBrowser(pw);

let child, base, browser, TMP;

const post = async (pad, body) => {
  const r = await fetch(base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

test.before(async () => {
  if (OVERSLAAN) return;
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-eenbewaring-'));
  ({ child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } }));
  browser = await pw.chromium.launch(browserOpties(pw));
});

test.after(async () => {
  if (browser) try { await browser.close(); } catch (e) { /* al dicht */ }
  if (child) await stop(child);
  if (TMP) try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* weg is weg */ }
});

async function open(opslag) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript((o) => {
    for (const k of Object.keys(o)) localStorage.setItem(k, o[k]);
    localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
  }, opslag);
  const page = await ctx.newPage(), fouten = [];
  letOpFouten(page, fouten);
  return { ctx, page, fouten };
}

/* Houdt de eerste bewaring naar `pad` onderweg tegen. `lijven` zijn de bewaringen die het scherm verstuurde, in volgorde;
   `af` telt de bewaringen die hun antwoord hebben. */
async function houdEersteTegen(page, pad) {
  const net = { lijven: [], af: 0, laatDoor: null };
  const vast = new Promise((k) => { net.laatDoor = k; });
  page.on('requestfinished', (r) => { if (r.url().endsWith(pad)) net.af++; });
  await page.route('**' + pad, async (route) => {
    if (net.lijven.push(route.request().postDataJSON()) === 1) await vast;
    await route.continue();
  });
  return net;
}
/* Een verzoek heen en terug. Wat het scherm hiervoor verstuurde, is daarna bij de toets aangekomen: de browser meldt
   verzoeken in de volgorde waarin ze vertrokken. */
const rondje = (page) => page.evaluate(() => fetch('/api/health').then((r) => r.status));
const klaar = async (page, net, n, wat) => { await wachtOpWaarde(() => net.af === n, { wat }); await rondje(page); };

test('het schrift: wat erbij komt terwijl er een bewaring onderweg is, gaat daarna in een volgende mee', { skip: OVERSLAAN }, async () => {
  const account = await registreerGratis(base);
  const gezin = (await post('/api/foundation/gezin/maak', { gezinsnaam: 'Schriftgezin', naam: 'Papa',
    pin: '1234', geboortedatum: '1985-01-01', bevoegdGezin: true, privacyAkkoord: true })).body;
  assert.ok(gezin.token, 'het gezin bestaat: ' + JSON.stringify(gezin).slice(0, 160));
  const kind = (await post('/api/foundation/gezin/profiel/maak', { code: gezin.code, token: gezin.token,
    naam: 'Milan', rol: 'kind', geboortedatum: '2015-04-04', pin: '5678' })).body;
  const kies = (await post('/api/foundation/gezin/profiel/kies', { gezinscode: gezin.gezinscode, profielId: kind.profiel.id, pin: '5678' })).body;
  assert.ok(kies.token, 'Milan kiest zijn profiel');
  const sessie = (s) => ({ rtf_sessie: JSON.stringify(s) });
  const docent = await open({ ...sessie({ code: gezin.code, token: gezin.token, profiel: { naam: 'Papa', beheerder: true } }), rtg_member_token: account.token });
  const leerling = await open(sessie({ code: gezin.code, token: kies.token, profiel: kies.profiel }));
  try {
    const bord = docent.page, p = leerling.page;
    await bord.goto(base + '/apps/foundation/leren.html', { waitUntil: 'domcontentloaded' });
    await wachtTot(bord, () => !!document.getElementById('dStart'), null, { wat: 'het venster Nieuwe les' });
    await bord.evaluate(() => document.getElementById('dlgDocent').showModal());
    await bord.fill('#dVak', 'Taal');
    await bord.fill('#dNaam', 'Juf');
    await bord.locator('#dStart').click();
    await bord.waitForURL(/\/apps\/foundation\/bord\.html\?code=/);
    await wachtTot(bord, () => /^LES\.[A-F0-9]{32}$/.test(document.querySelector('#lesCode').textContent), null, { wat: 'de lescode op het bord' });
    const lescode = await bord.evaluate(() => document.querySelector('#lesCode').textContent);
    await p.goto(base + '/apps/foundation/leren.html#les=' + lescode, { waitUntil: 'domcontentloaded' });
    await wachtTot(p, () => document.querySelector('#dlgLeerling').open, null, { wat: 'het venster Meedoen' });
    await p.fill('#lNaam', 'Milan');
    await p.locator('#lJoin').click();
    await p.waitForURL(/\/apps\/foundation\/schrift\.html\?code=/);
    await wachtTot(p, () => !!document.querySelector('#pgStrip [data-add="tekst"]'), null, { wat: 'het schrift is geladen' });

    /* "Bewaar dit bord in mijn schrift" bewaart meteen, zonder de pauze van het typen af te wachten. */
    const net = await houdEersteTegen(p, '/api/foundation/schrift/opslaan');
    const bordfoto = async () => { await p.locator('.tabbar [data-tab="bord"]').click(); await p.locator('#bewaarFoto').click(); };
    await bordfoto();
    await wachtOpWaarde(() => net.lijven.length === 1, { wat: 'de eerste bewaring is onderweg' });
    await bordfoto();
    await bordfoto();
    await rondje(p);
    assert.equal(net.lijven.length, 1, 'zolang de eerste onderweg is, vertrekt er geen tweede');
    net.laatDoor();
    await klaar(p, net, 2, 'de volgende bewaring is klaar');
    assert.deepEqual(net.lijven.map((l) => l.pages.length), [1, 3], 'een volgende bewaring, met alles wat erbij kwam');
    await wachtTot(p, () => document.querySelector('#bewaard').textContent === 'opgeslagen', null, { wat: 'het schrift zegt opgeslagen' });

    /* Typen bewaart na een pauze, langs dezelfde weg. */
    await p.locator('#pgStrip [data-add="tekst"]').click();
    await p.fill('#schrijf', 'een twee drie');
    await klaar(p, net, 3, 'de bewaring na het typen is klaar');
    const blad = (pages) => pages[pages.length - 1];
    assert.deepEqual([net.lijven.length, blad(net.lijven[2].pages).inhoud], [3, 'een twee drie']);
    const bewaard = await p.evaluate(() => {
      const s = window.RTGSchoolSession.lees('rtf_leerling');
      return fetch('/api/foundation/schrift/' + s.code, { headers: { Authorization: 'Bearer ' + s.token } }).then((r) => r.json());
    });
    assert.deepEqual([bewaard.schrift.pages.length, blad(bewaard.schrift.pages).inhoud], [4, 'een twee drie'], 'en dat staat er ook');
    assert.deepEqual(leerling.fouten, [], 'geen fouten in het schrift');
  } finally {
    await docent.ctx.close();
    await leerling.ctx.close();
  }
});

test('het profiel in de Wereld: een tweede keuze wacht tot de eerste klaar is, en dan gaat alleen de laatste', { skip: OVERSLAAN }, async () => {
  const adres = 'profiel-keuze@example.test';
  const reg = (await post('/api/auth/register', { name: 'Profiel Keuze', email: adres, phone: '0612345678',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' })).body;
  assert.ok(reg.token, 'het lid bestaat: ' + JSON.stringify(reg).slice(0, 160));
  maakBetaaldRtgTestaccount(TMP, adres);
  const lid = await open({ rtg_member_token: reg.token });
  try {
    const p = lid.page;
    await p.goto(base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    await wachtTot(p, () => !!document.getElementById('profielTab'), null, { wat: 'de Wereld is geladen' });
    await openActie(p, 'Bekijk uw profiel');
    const veld = p.locator('#profiel select[aria-label^="Wie mag"]').first();
    await veld.waitFor();   // ook op het bureau, waar dit werkvlak in een dichtgeklapt overzicht ligt
    const begin = await veld.inputValue();
    const [a, b] = (await veld.locator('option').evaluateAll((os) => os.map((o) => o.value))).filter((v) => v !== begin);
    assert.ok(a && b, 'er zijn naast de huidige keuze nog twee andere');

    const net = await houdEersteTegen(p, '/api/wereld/profiel/zicht');
    await veld.selectOption(a);
    await wachtOpWaarde(() => net.lijven.length === 1, { wat: 'de eerste keuze is onderweg' });
    await veld.selectOption(begin);
    await veld.selectOption(b);
    await rondje(p);
    assert.equal(net.lijven.length, 1, 'zolang de eerste onderweg is, vertrekt er geen tweede');
    net.laatDoor();
    await klaar(p, net, 2, 'de laatste keuze is klaar');
    assert.deepEqual(net.lijven.map((l) => l.niveau), [a, b], 'de keuze ertussen is nooit verstuurd');
    assert.equal(net.lijven[0].pad, net.lijven[1].pad);

    /* Wie terugkiest wat al onderweg is, stuurt niets meer. */
    await p.unroute('**/api/wereld/profiel/zicht');
    const net2 = await houdEersteTegen(p, '/api/wereld/profiel/zicht');
    await veld.selectOption(a);
    await wachtOpWaarde(() => net2.lijven.length === 1, { wat: 'de keuze is onderweg' });
    await veld.selectOption(begin);
    await veld.selectOption(a);
    net2.laatDoor();
    await klaar(p, net2, 1, 'de keuze is klaar');
    assert.deepEqual(net2.lijven.map((l) => l.niveau), [a]);
    assert.deepEqual(lid.fouten, [], 'geen fouten in de Wereld');
  } finally {
    await lid.ctx.close();
  }
});

/* Het bureau komt na de inhoud en neemt het bestaande werkvlak op. Een keuze
   van voor die verhuizing moet zichtbaar blijven, ook in de DS-schil. */
test('wie zijn profiel opent voordat het bureau er is, houdt het in beeld', { skip: OVERSLAAN }, async () => {
  const reg = (await post('/api/auth/register', { name: 'Vroege Keuze', email: 'vroege-keuze@example.test', phone: '0612345679',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' })).body;
  maakBetaaldRtgTestaccount(TMP, 'vroege-keuze@example.test');
  const lid = await open({ rtg_member_token: reg.token });
  try {
    const p = lid.page;
    /* Een scriptrequest blokkeren houdt ook de geordende DS-scriptwachtrij
       tegen. Houd uitsluitend de publieke desktopstart vast; de echte
       profielbediening laadt en de oorspronkelijke start hervat ongewijzigd. */
    await p.addInitScript(() => {
      let desktop;
      Object.defineProperty(window, 'RTGDesktopHome', {configurable:true,
        get() { return desktop; },
        set(api) {
          desktop = api; const start = api.start;
          api.start = function (...args) { window.__hervatBureau = () => start.apply(api,args); };
        }
      });
    });
    await p.goto(base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    await openActie(p, 'Bekijk uw profiel');
    const veld = p.locator('#profiel select[aria-label^="Wie mag"]').first();
    await veld.waitFor();
    assert.equal(await p.locator('.wd-shell').count(), 0, 'de proef klopt: het bureau is er nog niet');
    await p.waitForFunction(() => typeof window.__hervatBureau === 'function');
    await p.evaluate(() => window.__hervatBureau());
    await p.waitForSelector('body[data-rtg-desktop-state="ready"]');
    assert.equal(await p.locator('.wd-shell .wd-page #profiel[data-gekozen]').count(), 1, 'het gekozen profiel ligt nu in het echte bureau');
    assert.equal(await veld.isVisible(), true, 'en blijft in beeld');
    assert.deepEqual(lid.fouten, [], 'geen fouten in de Wereld');
  } finally {
    await lid.ctx.close();
  }
});
