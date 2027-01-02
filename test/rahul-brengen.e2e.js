/* RAHUL BRENGT EEN LID NAAR DE ACTIE, in een echte browser: vanaf een ander
   scherm, met alleen een zin, tot de focus op de juiste knop staat. Er gaat
   onderweg geen schrijfopdracht weg.
   Draai los: node --test test/rahul-brengen.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, edgeRahul } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);

test('een lid zegt waar het heen wil en staat bij de juiste knop', { skip }, async () => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  const browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  try {
    const lid = await fetch(srv.base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'rtg' }) }).then(r => r.json());
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid.token);
    const page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(20000);
    await page.goto(srv.base + '/apps/arrival.html', { waitUntil: 'domcontentloaded' });
    const vraag = async q => { const veld = page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }); await veld.fill(q); await veld.press('Enter'); };
    /* Aankomst heeft geen Rahul-tab: de vraag loopt door de Edge zelf. */
    await page.waitForFunction(() => window.RTGRahulBrengen && window.RTGDs && window.RTGDs.edge && !(window.RTGMetgezel && window.RTGMetgezel.rahul));
    await edgeRahul(page);
    await vraag('Hoe werkt zet tegoed klaar?');
    await page.getByRole('button', { name: 'Breng me naar Zet tegoed klaar · RTG Pay' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/apps/arrival.html');
    await page.goto(srv.base + '/apps/arrival.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.RTGRahulBrengen && window.RTGDs && window.RTGDs.edge);
    await edgeRahul(page);
    /* Een opdracht: meteen erheen. */
    const geschreven = [];
    page.on('request', r => { const p = new URL(r.url()).pathname; if (r.method() === 'POST' && /tegoed\/|ai$|stuur|fluister/.test(p)) geschreven.push(p); });
    await vraag('Breng me naar tegoed klaarzetten');
    await page.waitForURL('**/apps/pay.html');
    await page.waitForFunction(() => document.activeElement && document.activeElement.tagName === 'BUTTON' && /^zet tegoed klaar$/i.test(document.activeElement.textContent.trim()));
    await page.getByRole('status').filter({ hasText: 'U staat bij: Zet tegoed klaar. De handeling zelf doet u.' }).waitFor();
    /* Hetzelfde vanuit de Edge zelf: zoeken in "Hele app" vindt ook de handeling. */
    await page.goto(srv.base + '/apps/arrival.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.RTGRahulBrengen && window.RTGDs && window.RTGDs.edgeApp && window.RTGDs.edgeScherm && document.querySelector('.ds-edge__mond'));
    await page.evaluate(() => window.RTGDs.edgeApp.zoek(''));
    const zoek = page.getByRole('searchbox', { name: 'Zoek een functie' });
    await zoek.fill('tegoed klaar');
    await page.locator('[data-ds-functie="pay.gZet"]').click();
    await page.waitForURL('**/apps/pay.html');
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'gZet');
    /* Een link met de vaste naam doet hetzelfde. */
    await page.goto(srv.base + '/apps/arrival.html', { waitUntil: 'domcontentloaded' });
    await page.goto(srv.base + '/apps/pay.html#doe=pay.gZet', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'gZet');
    assert.deepEqual(geschreven, [], 'hij drukt niet op de knop en vraagt het geen model');
    assert.deepEqual(fouten, []);
  } finally { await browser.close(); stop(srv.child); }
});

test('een scherm dat nog laadt, maakt de pogingen van Rahul niet op', { skip }, async () => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  const browser = await pw.chromium.launch(browserOpties(pw));
  try {
    const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(6000);
    await page.route('**/apps/arrival.html', r => r.fulfill({ contentType: 'text/html', body:
      '<body><div id="slot" style="display:none"><div id="deel" class="rtgdeel-weg" style="display:none"><button id="gDoel">Doel</button></div></div><script src="/shared/rahul-tab/brengen.js"></script></body>' }));
    await page.goto(srv.base + '/apps/arrival.html');
    await page.evaluate(async () => {
      const deel = document.getElementById('deel'), dicht = aan => { deel.classList.toggle('rtgdeel-weg', aan); deel.style.display = aan ? 'none' : ''; };
      window.sluit = () => dicht(true);
      window.RTGDeel = { toon() {} };                      // het menu is er nog niet
      window.RTGRahulBrengen.handeling(window, { id: 'arrival.gDoel', label: 'Doel', url: '/apps/arrival.html' });
      for (let i = 0; i < 10; i++) { document.body.classList.toggle('bezig'); await new Promise(r => setTimeout(r)); }
      window.RTGDeel = { toon: () => dicht(false) };
      document.getElementById('slot').style.display = '';  // nu staat het scherm er
    });
    await page.locator('#gDoel:focus').waitFor();
    await page.evaluate(() => window.sluit());             // het scherm kiest alsnog zijn begindeel
    await page.locator('#gDoel:focus').waitFor();
    /* Een scherm dat het deel blijft dichtdoen, wint: na drie echte pogingen houdt Rahul op. */
    for (let i = 0; i < 3; i++) await page.evaluate(() => new Promise(r => { window.sluit(); setTimeout(r, 50); }));
    assert.equal(await page.locator('#gDoel').isVisible(), false);
  } finally { await browser.close(); await stop(srv.child); }
});
