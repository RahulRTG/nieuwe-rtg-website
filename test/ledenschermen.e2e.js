/* ============================================================================
   DE LEDENSCHERMEN: WAT HET HUIS OVER ZICHZELF ZEGT.

   Achttien schermen uit de lijst van TAKEN 4.9, en ze hebben iets gemeen dat de
   andere groepen niet hebben: ze staan het dichtst bij het lid, en juist daar
   doet dit huis een reeks beloften over zichzelf die nergens anders staan.

   DE EERLIJKHEIDSMELDING VAN MAGNAAT TEST is de belangrijkste. De echte vier
   werelden kennen geen demo. Alleen de afzonderlijke testwereld benoemt zichzelf
   als Magnaat Test en zegt zichtbaar dat klantdata, geldstromen en
   productieacties buiten bereik blijven. Zo kan een test nooit voor echt worden
   aangezien en draagt productie tegelijk geen proeftekst.

   DE PRIVACYBELOFTEN. "Wie ben ik voor Rahul" opent met "alles hier is van u, en
   alles is optioneel"; Vonk en Rendez-vous draaien op codenaam. Dat laatste is
   de privacy-by-design uit CLAUDE.md, op de twee schermen waar het gevoeligst
   ligt: daten.

   DE POORTEN. De Rechterhand en Rendez-vous horen bij de Lifestyle Pass en
   tonen zonder pas de deur. Dat ligt al vast voor de twaalf app-schermen
   (lifestyleschermen.e2e.js); hier gaat het om de twee ingangen ernaartoe.

   Draait alleen waar een browser is.
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, letOpFouten, laadPlaywright, browserOpties, geenBrowser, volgVerzoeken, wachtOpRust, edgeActies } = require('./helper');

const pw = laadPlaywright();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ledenscherm-'));

/* De schermen die met een ledenpas gewoon opengaan, elk met wat het scherm over
   zichzelf belooft. */
const OPEN = [
  { app: 'home', eist: /apparaten van de merken die u verbindt[\s\S]*niet bevestigen dat het apparaat zelf ook reageert/i },
  /* De levende Mall bouwt haar brongebonden etalage na `load`: eerst komen de
     vaste schil en de gedeelde Edge op, daarna de catalogus. Op een volle
     CI-run kon de algemene rustmeting precies tussen die twee fasen vallen.
     Wacht daarom op de inhoudelijke belofte die de Mall zelf rendert; de
     betekenisassertion hieronder blijft ongewijzigd. */
  { app: 'mall', eist: /niet alleen kopen[\s\S]*uw wereld uitbreiden/i, wachtOp: 'Niet alleen kopen' },
  { app: 'nieuws', eist: /redactie|nieuws/i },
  { app: 'krant', eist: /kranten|titel/i },
  { app: 'pulse', eist: /volgend|ontdek|mijn plank/i },
  { app: 'thuis', eist: /van lid aan lid|logeren bij leden/i },
  { app: 'stad', eist: /voor bewoners|hoe de stad/i, deel: 'Hoe de stad er nu bij staat' },
  /* horloge en uitzicht stonden hier tot 19 augustus 2026. Commit 261f1f83
     ("Elf schermen waren nergens vandaan te bereiken; twee zijn weg") haalde die
     twee pagina's weg maar liet deze lijst staan, en dan eist een toets een
     scherm dat met opzet niet meer bestaat: 404, en de melding luidt "zegt niet
     waar het voor is" terwijl er helemaal niets meer is. Het horloge leeft nog
     wel, maar alleen op het inlogscherm (WERELD.md), en dat is geen ledenscherm
     met een eigen pagina. */
  { app: 'browser', eist: /browser|rtg:\/\//i },
  { app: 'lesmaker', eist: /les|maker|opdracht/i },
  { app: 'pakketten', eist: /pakket|zending|bezorg/i }
];

async function nieuwLid(base) {
  const u = Date.now().toString().slice(-8) + Math.floor(Math.random() * 90 + 10);
  const reg = await fetch(base + '/api/auth/register', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Lid', email: 'ld' + u + '@x.nl', phone: '06' + u.slice(0, 8),
      password: 'geheim12345', geboortedatum: '1982-02-02', tier: 'rtg' }) }).then(r => r.json());
  assert.ok(reg.token, 'het lid is aangemeld: ' + JSON.stringify(reg).slice(0, 160));
  return reg.token;
}

/* `wachtOp` is een stuk tekst dat op het scherm MOET verschijnen voordat we
   gaan kijken. Zonder dat argument blijft dit precies wat het was: even wachten
   en dan lezen.

   WAAROM DAT ERBIJ IS GEKOMEN. Een vaste seconde was een mes op de snede:
   asynchrone schermtekst kwam soms pas daarna, afhankelijk van hoe druk de
   machine was. Dan wees de fout naar een scherm dat niets mankeerde en zocht
   de volgende persoon op de verkeerde plek.

   Wachten op een VOORWAARDE lost dat op zonder de bewering te verzwakken:
   verschijnt de tekst niet, dan zakt de toets alsnog -- maar dan met "gewacht
   op ... maar dat verscheen niet", en dat is een uitspraak over het scherm in
   plaats van over de timing. */
async function toon(page, base, app, token, wachtOp) {
  const pad = '/apps/' + app + '.html';
  await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
  await page.evaluate(t => {
    localStorage.setItem('rtg_cookieinfo_v1', '1');
    localStorage.setItem('rtg_lang', 'nl');
    if (t) localStorage.setItem('rtg_member_token', t); else localStorage.removeItem('rtg_member_token');
  }, token || null);
  await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
  if (wachtOp) {
    await page.waitForFunction(
      (naald) => document.body.innerText.replace(/\s+/g, ' ').toLowerCase().includes(naald.toLowerCase()),
      wachtOp, { timeout: 15000 }
    ).catch(() => { throw new Error('gewacht op "' + wachtOp + '" op ' + pad + ', maar dat verscheen niet'); });
  } else {
    await wachtOpRust(page);
  }
  return page.evaluate(() => ({
    pad: location.pathname,
    deur: !!document.querySelector('.rtgdeur'),
    tekst: document.body.innerText.replace(/\s+/g, ' ')
  }));
}

async function opstelling() {
  const browser = await pw.chromium.launch(browserOpties(pw));
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await volgVerzoeken(page);
  const fouten = [];
  letOpFouten(page, fouten);
  return { browser, page, fouten };
}

test('het bureaublad zegt eerlijk dat dit een demo is, en wat er precies uit staat',
  { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const token = await nieuwLid(base);
    const o = await opstelling();
    browser = o.browser;

    const r = await toon(o.page, base, 'magnaat', token, 'Magnaat Test');
    assert.equal(r.pad, '/apps/magnaat.html', 'de afgeschermde testwereld opent');

    /* Magnaat Test is de enige testversie. De melding noemt daarom niet meer
       de brede en verwarrende term "demo", maar wel de harde grens met de
       echte omgeving. */
    assert.match(r.tekst, /Veilige oefenwereld/i, 'het benoemt de testomgeving expliciet');
    assert.match(r.tekst, /Synthetische gegevens/i, 'het benoemt de veilige oefengegevens expliciet');
    assert.match(r.tekst, /Geen risico voor klanten of geld/i,
      'het benoemt expliciet wat de oefenwereld beschermt');
    assert.match(r.tekst, /afgeschermd van klantdata|klantdata .*buiten bereik/i,
      'en sluit echte klantdata uit');
    assert.match(r.tekst, /afgeschermd van .*productieacties|productieacties .*buiten bereik/i,
      'en sluit productieacties uit');
    assert.deepEqual(o.fouten, [], 'paginafouten: ' + o.fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
});

test(OPEN.length + ' ledenschermen tonen waar ze voor zijn',
  { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const token = await nieuwLid(base);
    const o = await opstelling();
    browser = o.browser;

    const stuk = [];
    for (const s of OPEN) {
      const r = await toon(o.page, base, s.app, token, s.wachtOp);
      /* Op het Design System (stad, TRAVELOS-MIGRATIE.md) is er geen deelmenu
         meer: het deel staat als Status op het scherm zelf. Dezelfde eis: het
         deel is er en draagt de standen van de stad. */
      if (s.deel && await o.page.locator('html[data-ds]').count()) {
        await o.page.getByText(s.deel, { exact: true }).waitFor({ state: 'visible' });
        await o.page.locator('#app [data-stand]').first().waitFor({ state: 'visible' });
      } else if (s.deel) {
        await edgeActies(o.page);
        r.tekst = await o.page.locator('body').innerText();
        await o.page.locator('.rtg-adaptive-controls').getByRole('button', { name: s.deel, exact: true }).click();
        await o.page.locator('#app .dom').first().waitFor({ state: 'visible' });
      }
      if (r.pad !== '/apps/' + s.app + '.html') { stuk.push(s.app + ': stuurt weg naar ' + r.pad); continue; }
      if (r.tekst.trim().length < 60) { stuk.push(s.app + ': bijna leeg (' + r.tekst.trim().length + ' tekens)'); continue; }
      if (!s.eist.test(r.tekst)) stuk.push(s.app + ': zegt niet waar het voor is -- ' + r.tekst.slice(0, 130));
    }
    assert.deepEqual(stuk, [], 'de ' + OPEN.length + ' ledenschermen staan er:\n  ' + stuk.join('\n  '));
    assert.deepEqual(o.fouten, [], 'paginafouten: ' + o.fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
});

test('daten gaat op codenaam, en "wie ben ik" vraagt niets verplicht',
  { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const token = await nieuwLid(base);
    const o = await opstelling();
    browser = o.browser;

    /* VONK draait op codenaam. Dat is de privacy-by-design uit CLAUDE.md op het
       scherm waar hij het gevoeligst ligt: wie hier zijn echte naam toont, kan
       dat nooit meer terugnemen. */
    const vonk = await toon(o.page, base, 'vonk', token);
    assert.equal(vonk.pad, '/apps/vonk.html', 'Vonk opent');
    assert.match(vonk.tekst, /codenaam/i, 'en daten gaat op codenaam: ' + vonk.tekst.slice(0, 180));

    /* "WIE BEN IK VOOR RAHUL" is het profiel dat de AI gebruikt. De belofte
       staat er letterlijk: alles is van u, en alles is optioneel. Een veld dat
       hier verplicht wordt, is een vraag die een lid niet kan weigeren. */
    const ik = await toon(o.page, base, 'ik', token);
    assert.match(ik.tekst, /alles is optioneel|vult u niets in/i,
      'invullen is optioneel: ' + ik.tekst.slice(0, 200));
    const verplicht = await o.page.evaluate(() =>
      document.querySelectorAll('#main [required], #main [aria-required="true"]').length);
    assert.equal(verplicht, 0, 'en er staat geen enkel verplicht veld (' + verplicht + ')');

    /* DE TWEE LIFESTYLE-INGANGEN tonen zonder pas hun deur. */
    for (const app of ['lifestyle', 'rendezvous']) {
      const r = await toon(o.page, base, app, token);
      assert.equal(r.pad, '/apps/' + app + '.html', app + ' blijft op zijn eigen adres');
      assert.ok(r.deur || /Lifestyle Pass/i.test(r.tekst),
        app + ' toont de Lifestyle-poort: ' + r.tekst.slice(0, 160));
    }

    assert.deepEqual(o.fouten, [], 'paginafouten: ' + o.fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    child.kill();
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
