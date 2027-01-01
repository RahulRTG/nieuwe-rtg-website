/* De gedeclareerde sociale contextactie blijft gedeclareerd en respecteert verhinderingen in de centrale DS Edge. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopHard, maakBetaaldRtgTestaccount, edgeActies, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();
const {openActie}=require('./lib/persoonlijk-ds');
const {alleenDs}=require('./lib/ds-toets');

async function lid(base, dir) {
  const u = Date.now().toString(36);
  const r = await fetch(base + '/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Sociaal Proef', email: 'sociaaledge' + u + '@voorbeeld.test',
      password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })
  }).then((x) => x.json());
  assert.ok(r.token, 'registratie hoort een token te geven');
  maakBetaaldRtgTestaccount(dir, 'sociaaledge' + u + '@voorbeeld.test');
  return r.token;
}

test('sociaal: context uit RTGAdaptief blijft gedeclareerd, enkelvoudig en blokkeerbaar in DS Edge',
  { skip: geenBrowser(pw), timeout:90000 }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sociaaledge-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  const browser = await pw.chromium.launch(browserOpties(pw));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    serviceWorkers: 'block', locale: 'nl-NL' });
  const page = await ctx.newPage();
  const fouten = [];
  letOpFouten(page, fouten);
  const klaar = () => page.waitForFunction(() => window.RTGAdaptief && window.RTGDs?.edge);
  const blad = async () => { if(await page.locator('.ds-edge__ontvouw').isVisible()) await page.locator('.ds-edge__ontvouw').click(); await edgeActies(page); };
  try {
    const token = await lid(srv.base, dataDir);
    await page.addInitScript((t) => {
      localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, token);

    // 1) Het scherm publiceert zelf, en een tik gaat langs het actieregister.
    await page.goto(srv.base + '/apps/sociaal.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await klaar();
    const c = await page.evaluate(() => RTGAdaptief.context());
    assert.ok(c.bron, 'het scherm zegt wie het is');
    assert.ok(c.titel, 'het scherm zegt hoe het heet');
    assert.deepEqual(c.acties, ['sociaal.context'], 'de context noemt de gedeclareerde handeling');
    const cap = await page.evaluate(() => {
      const x = RTGAdaptief.capability('sociaal.context');
      return x && { naam: x.naam, gewicht: x.gewicht, effect: x.effect, herstel: x.herstel || null, vormen: x.vormen };
    });
    assert.deepEqual(cap, { naam: 'Sociale context bekijken', gewicht: 'licht', effect: 'lokaal', herstel: null,
      vormen: { telefoon: ['paneel'], tablet: ['paneel'], bureau: ['paneel'], stem: [] } },
      'een declaratie, en er wordt geen herstel verzonnen');
    await page.evaluate(() => {
      window.gewogen = [];
      const echt = RTGAdaptief.doe;
      RTGAdaptief.doe = function (id) { window.gewogen.push(id); return echt.apply(this, arguments); };
    });
    await blad();
    assert.equal(await page.locator('#dsEdgeBlad').getByRole('button',{name:'Sociale context bekijken',exact:true}).count(),1);
    await page.locator('#dsEdgeBlad').getByRole('button',{name:'Sociale context bekijken',exact:true}).click();
    await page.waitForFunction(() => document.body.classList.contains('rtg-intel-open'), null, { timeout: 10000 });
    assert.deepEqual(await page.evaluate(() => window.gewogen), ['sociaal.context'],
      'een tik gaat precies een keer door het bestaande actieregister');
    await page.keyboard.press('Escape');

    // 2) Een verhindering in de context komt met haar reden door.
    const verhinderd = await page.evaluate(() => {
      const c0 = RTGAdaptief.context();
      RTGAdaptief.context({ bron: c0.bron, titel: c0.titel, acties: c0.acties,
        staat: { 'sociaal.context': { verhinderd: { reden: 'Proef: het deck is hier dicht.', bron: 'toestand' } } } });
      const it = RTGAdaptief.voorNu().find((x) => x.id === 'sociaal.context');
      RTGAdaptief.context({ bron: c0.bron, titel: c0.titel, acties: c0.acties });
      return it && it.verhinderd ? it.verhinderd.reden : null;
    });
    assert.equal(verhinderd, 'Proef: het deck is hier dicht.',
      'de grammatica laadt voor het register, anders valt de verhindering stil weg');

    // Een blokkade mag niet via een gekopieerde bronknop worden omzeild.
    await page.evaluate(() => { const c=RTGAdaptief.context(); RTGAdaptief.context({bron:c.bron,titel:c.titel,acties:c.acties,staat:{'sociaal.context':{verhinderd:{reden:'Tijdelijk gesloten',bron:'toestand'}}}}); });
    await blad();
    assert.equal(await page.locator('#dsEdgeBlad').getByRole('button',{name:'Sociale context bekijken',exact:true}).count(),0);
    await page.keyboard.press('Escape');
    await page.reload({waitUntil:'domcontentloaded'});await klaar();
    await openActie(page,'Sociale context bekijken');
    await page.locator('dialog.rtg-intel-scrim[open]').waitFor();
    await page.keyboard.press('Escape');await alleenDs(page);

    assert.deepEqual(fouten, [], 'geen JS-fouten');
  } finally {
    await ctx.close();
    await browser.close();
    await stopHard(srv.child);
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) {}
  }
});
