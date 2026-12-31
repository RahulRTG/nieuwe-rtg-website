/* 18 en de ouder werkt niet mee, met de knoppen op 390 breed: de jongere vraagt het in Mijn
   gezin, de Ledenbalie geeft vrij, en de jongere kiest zelf wat meegaat. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const { gezinAanAccount } = require('./gezinaccount');
const lusFixture = require('./lib/lus-fixture');

const jarig = j => { const d = new Date(Date.now() + 4 * 86400000); return (d.getUTCFullYear() - j) + d.toISOString().slice(4, 10); };
test('hulp vragen, vrijgeven en overstappen gaan via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('achttienhulp-e2e', { RTF_GEZIN_ACCOUNTPLICHT: '1' });
  let browser;
  try {
    const g = await gezinAanAccount(f.base, { kind: { naam: 'Noor', geboortedatum: jarig(18) } });
    await f.herstart({ RTG_KLOK: '+5d' });
    const r = await f.ok('/api/auth/register', { name: 'Noor Jansen', email: 'noor18@voorbeeld.nl', password: 'geheim12345', geboortedatum: jarig(18), tier: 'guest' });
    await h.keurLidGoed(f.base, r.token, r.state.user.codename, jarig(18));
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t);
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, klaar: async () => { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
        assert.deepEqual(fouten, []); await ctx.close(); } };
    };
    const mijn = () => open('/apps/foundation/index.html#mijn-gezin', 'rtg_member_token', r.token);
    const j = await mijn();
    await j.page.getByText('Ik ben 18 en mijn ouder werkt niet mee').click();
    await j.page.locator('#aHNaam').fill('Noor');
    await j.page.locator('#aHKenmerk').fill('ZZZZZZ');
    await j.page.locator('#aHDoe').click();
    // een verkeerde code geeft hetzelfde antwoord als een goede; verbeteren kan
    await j.page.getByText('Uw vraag staat bij RTG.', { exact: false }).waitFor();
    await j.page.locator('#aHNaam').fill('Noor');
    await j.page.locator('#aHKenmerk').fill(g.code);
    if (process.env.RTG_BEELD) await j.page.screenshot({ path: process.env.RTG_BEELD + '/hulp-jong.png' });
    await j.page.locator('#aHDoe').click();
    await h.wachtOpWaarde(() => j.page.evaluate(() => document.querySelector('#aHKenmerk').value === ''), { ms: 10000, wat: 'de verbeterde vraag' });
    assert.equal(await j.page.locator('#aHDoe').innerText(), 'Gegevens verbeteren');
    await j.klaar();

    const k = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', f.een), rij = k.page.locator('[data-ingangrij]');
    await rij.getByText('De geboortedatum van het document hoort bij het profiel.', { exact: false }).waitFor();
    assert.ok(!/\bNoor\b/.test(await rij.innerText()));
    await rij.getByLabel('Reden van uw besluit').fill('Document en geboortedatum kloppen.');
    if (process.env.RTG_BEELD) await rij.screenshot({ path: process.env.RTG_BEELD + '/hulp-balie.png' });
    await rij.getByRole('button', { name: 'Vrijgeven' }).click();
    await rij.waitFor({ state: 'detached' });
    await k.klaar();

    const z = await mijn();
    await z.page.getByRole('button', { name: 'Mijn eigen ingang openen' }).click();
    await z.page.getByText('U bent 18, Noor.').waitFor();
    await z.page.locator('#aIDoe').click();
    const naam = await h.wachtOpWaarde(() => z.page.evaluate(() => { const x = window.Sessie && window.Sessie.huidig();
      return x && x.profiel.naam; }).catch(() => null), { ms: 20000, wat: 'de eigen sessie' });
    assert.equal(naam, 'Noor');
    await z.page.waitForLoadState('load');
    await z.klaar();
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
