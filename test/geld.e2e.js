/* Scherm-test voor RTG Geld als ECHTE app: vier rustige hoofdingangen met de
   twaalf vertrouwde geldstanden bereikbaar achter Meer
   (PLATFORM.md par. 0, de eerste wereld die werkelijk is samengevoegd).

   Wat hier bewezen wordt:
   1. elke stand opent en tekent iets -- ook de premium-standen, die op een
      RTG-pas de weigering van de SERVER tonen en geen leeg vlak;
   2. wisselen laat geen fouten achter in de console;
   3. de tien oude paden leiden om naar hun stand, met de querystring erbij --
      een oude bladwijzer of alarmmail komt precies uit waar hij heen wilde.

   Draait alleen waar een browser beschikbaar is; anders overgeslagen.
   Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, letOpFouten, laadPlaywright, browserOpties, geenBrowser, volgVerzoeken, wachtOpRust, wachtTot, stopHard } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();
const api = async (base, pad, body, token) => (await fetch(base + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {})
})).json();

/* De standenbalk, in de volgorde waarin hij op het scherm staat. Deze lijst is
   met opzet met de HAND bijgehouden en niet uit de app gelezen: een toets die
   zijn verwachting bij het onderwerp ophaalt, keurt elke uitkomst goed. Komt er
   een stand bij, dan hoort die hier ook bij te komen -- en dat is precies wat
   deze toets afdwingt.

   `waarde` staat achter `wallet` omdat dat de volgorde met betekenis is: de
   wallet toont EEN saldo, de stand Waarde toont waarom dat getal alleen niet
   meer genoeg is zodra er een werkgeversbudget of gemeentetegoed naast staat. */
const STANDEN = ['overzicht', 'wallet', 'waarde', 'bank', 'wbw', 'kosten', 'lidmaatschap', 'metier', 'balans',
  'rtgcode', 'labfonds', 'mecenaat', 'logboek', 'nalatenschap'];
const HOOFDSTANDEN = ['overzicht', 'betalen', 'vooruit', 'meer'];
const OUDE_PADEN = {
  '/apps/wallet.html': 'wallet', '/apps/bank.html': 'bank', '/apps/wbw.html': 'wbw',
  '/apps/metier.html': 'metier', '/apps/balans.html': 'balans', '/apps/rtgcode.html': 'rtgcode',
  '/apps/labfonds.html': 'labfonds', '/apps/mecenaat.html': 'mecenaat',
  '/apps/logboek.html': 'logboek', '/apps/nalatenschap.html': 'nalatenschap'
};

async function openHoofdstand(page, id) {
  const naam = { overzicht: 'Overzicht', betalen: 'Betalen', vooruit: 'Vooruit', meer: 'Meer' }[id];
  await page.locator('.ds-edge__balk [data-ds-edge="acties"]').waitFor({state:'attached'});
  await require('./lib/persoonlijk-ds').openActie(page, naam);
}

test('RTG Geld: vier hoofdingangen en twaalf vertrouwde standen openen schoon',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geldapp-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const t = Date.now();
    const reg = await api(base, '/api/auth/register', { name: 'Geld Echt', email: 'ge' + t + '@e.test',
      phone: '06' + String(t).slice(-8), password: 'geheim123', geboortedatum: '1980-03-03', tier: 'rtg' });
    assert.ok(reg.token, 'registreren hoort een token te geven');

    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
    await ctx.addInitScript((tok) => {
      try {
        localStorage.setItem('rtg_member_token', tok);
        localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1');
      } catch (e) {}
    }, reg.token);
    const page = await ctx.newPage();
    await volgVerzoeken(page);
    const fouten = [];
    letOpFouten(page, fouten);

    await page.goto(base + '/apps/geld.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#standen button', { state: 'attached', timeout: 15000 });

    // De echte platformmeter moet dezelfde catalogusstand openen als het lid.
    const {meetIngang,rijen,openIngang}=require('../scripts/appwerkt');
    for (const id of ['wallet','bank']) {
      const row=rijen().find(r=>r.functie==='link:'+id);
      assert.ok(row);
      await openIngang(page,base,meetIngang(row));
      await page.locator('#paneel[data-stand="'+id+'"]').waitFor({state:'visible',timeout:15000});
      assert.equal(new URL(page.url()).hash,'#'+id,'APPWERKT moet de bedoelde geldstand openen');
    }
    await openIngang(page,base,meetIngang({pad:'/apps/geld.html',ingang:'/apps/geld.html'},{}));

    const knoppen = await page.evaluate(() =>
      [...document.querySelectorAll('#standen button')].map((b) => b.dataset.id));
    assert.deepEqual(knoppen, HOOFDSTANDEN,
      'de rustige standenbalk hoort overzicht, betalen, vooruit en meer te dragen');

    /* Elke stand openen. "Iets tekenen" is hier de lat: een premium-stand op
       een RTG-pas toont de weigering van de server, en dat is ook iets -- een
       LEEG paneel is het enige dat altijd fout is. */
    for (const id of HOOFDSTANDEN.concat(STANDEN.filter((x) => x !== 'overzicht'))) {
      if (HOOFDSTANDEN.includes(id)) await openHoofdstand(page, id);
      else {
        await openHoofdstand(page, 'meer');
        await page.click('.gx-more a[href="#' + id + '"]');
      }
      /* Elke stand vult zijn paneel; wachten tot het paneel iets ZEGT is precies
         de bewering eronder ("een leeg paneel is het enige dat altijd fout is"). */
      await wachtTot(page, (x) => {
        const p = document.getElementById('paneel');
        return location.hash === '#' + x && !!p && p.dataset.stand === x &&
          (p.innerText || '').trim().length > 0;
      }, id, { wat: 'het gevulde paneel van ' + id });
      const beeld = await page.evaluate(() => ({
        hash: location.hash,
        stand: document.getElementById('paneel').dataset.stand,
        tekst: (document.getElementById('paneel').innerText || '').trim().length,
        actief: (document.querySelector('#standen button[aria-current="true"]') || {}).dataset
      }));
      assert.equal(beeld.hash, '#' + id, 'het adres hoort de stand te dragen');
      assert.equal(beeld.stand, id, 'het getekende paneel hoort de gevraagde stand te dragen');
      assert.ok(beeld.tekst > 0, 'stand "' + id + '" tekende een leeg paneel');
      assert.equal(beeld.actief.id, HOOFDSTANDEN.includes(id) ? id : 'meer',
        'de balk hoort de actieve hoofdstand te tonen');
    }

    /* En terug naar het overzicht: het wisselen zelf mag niets kapotmaken. */
    await openHoofdstand(page, 'overzicht');
    await wachtTot(page, () => location.hash === '#overzicht', null, { wat: 'het overzicht' });
    await wachtOpRust(page);

    /* De omleidingen. De querystring hoort VOOR de hash mee te reizen; andersom
       is hij een stuk van de hash en komt hij nergens aan (die fout stond in de
       veilig-omleidingen een commit lang). */
    for (const [oud, stand] of Object.entries(OUDE_PADEN)) {
      await page.goto(base + oud + '?ref=toets', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#standen button', { state: 'attached', timeout: 15000 });
      /* De omleiding zet pad EN hash; wachten tot de sprong klaar is in plaats
         van gokken hoe lang hij duurt. */
      await wachtOpRust(page);
      const u = new URL(page.url());
      assert.equal(u.pathname, '/apps/geld.html', oud + ' hoort om te leiden naar de wereld');
      assert.equal(u.hash, '#' + stand, oud + ' hoort naar zijn eigen stand te wijzen');
      assert.equal(u.searchParams.get('ref'), 'toets', 'de querystring hoort mee te reizen');
    }

    /* De browser logt ELKE mislukte fetch als consolefout, ook de twee die
       hier de bedoeling zijn: mecenaat en logboek zijn premium, en de server
       weigert een RTG-pas met een 403. Die weigering is het juiste gedrag (de
       stand toont hem), dus alleen die vorm wordt gefilterd; elke andere
       consolefout blijft een zakker. */
    const echteFouten = fouten.filter((f) =>
      !/favicon/i.test(f) && !/Failed to load resource.*403/.test(f));
    assert.deepEqual(echteFouten, [], 'RTG Geld hoort zonder consolefouten te draaien');
  } finally {
    if (browser) await browser.close().catch(() => {});
    /* WACHTEN TOT HET PROCES ECHT WEG IS, en dan pas wissen. Hier stond
       `child.kill()` met de rmSync er direct achter: het signaal is verstuurd,
       maar de server heeft de datamap dan nog vast en schrijft zijn sqlite nog
       dicht. Het wissen viel daarop om met ENOTEMPTY -- een zakker in de
       opruiming, niet in het onderwerp, en dus een die niets zegt over RTG
       Geld. stopHard() wacht op `exit`; dat is het teken (zie de kop bij
       stopHard in ./helper.js, waar dezelfde gok eerder is opgeruimd). */
    await stopHard(child);
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
