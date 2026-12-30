/* Een gegronde melding over een kind met de knoppen, op 390 breed: de balie beslist, de ouder leest
   het en maakt bezwaar; met het vinkje erbij komt er een taak in plaats van een bericht. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture'), { gezinAanAccount } = require('./gezinaccount');

test('bericht aan de ouder, of een taak voor een mens', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('kindmelding-e2e', { RTF_GEZIN_ACCOUNTPLICHT: '1' });
  let browser;
  try {
    const melder = await f.lid('Melder Scherm'), g = await gezinAanAccount(f.base, { kind: { naam: 'Noor', geboortedatum: '2013-04-04' } });
    const meld = reden => f.ok('/api/member/report', { key: 'rtf:' + g.code + ':' + g.kind.profiel.id, reden }, melder.token);
    await meld('Pest in de groep'); await meld('Bang voor thuis');
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, klaar: async () => { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
        assert.deepEqual(fouten, []); await ctx.close(); } };
    };
    const beeld = async (loc, naam) => process.env.RTG_BEELD && loc.screenshot({ path: process.env.RTG_BEELD + '/' + naam + '.png' });
    const berichten = async () => (await f.ok('/api/notifications', {}, g.ouder.token)).notifications.filter(n => n.title === 'Een melding over uw kind');
    const k = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', f.een);
    const vak = tekst => k.page.locator('.betaal-waarschuwing', { hasText: tekst });

    const thuis = vak('Bang voor thuis'); await thuis.waitFor();
    await thuis.getByRole('checkbox').check();
    await thuis.locator('input.veld').fill('Dit kan over een ouder gaan.');
    await beeld(thuis, 'kind-balie');
    await thuis.getByRole('button', { name: 'Gegrond', exact: true }).click();
    const taak = vak('De ouder weet nog van niets.'); await taak.waitFor();
    assert.equal((await berichten()).length, 0);
    await beeld(taak, 'kind-taak');
    await taak.locator('input.veld').fill('Eerst overleg met de hulpverlener.');
    await taak.getByRole('button', { name: 'Geen bericht', exact: true }).click();
    await taak.waitFor({ state: 'detached' });
    assert.equal((await berichten()).length, 0);

    const groep = vak('Pest in de groep');
    await groep.locator('input.veld').fill('Een vernederende tekst.');
    await groep.getByRole('button', { name: 'Gegrond', exact: true }).click();
    await groep.waitFor({ state: 'detached' });
    await k.klaar();

    const [m] = await berichten();
    const o = await open(m.link, 'rtg_member_token', g.ouder.token), blok = o.page.locator('[data-besluit^="gezin."]');
    await blok.getByText('Een vernederende tekst.').waitFor();
    assert.equal(await blok.getByRole('link', { name: 'Hulpwijzer openen' }).getAttribute('href'), '/apps/foundation/hulpwijzer.html');
    if (process.env.RTG_BEELD) await o.page.screenshot({ path: process.env.RTG_BEELD + '/kind-ouder.png' });
    await blok.locator('textarea').fill('Het ging over een pop, niet over een kind.');
    await blok.getByRole('button', { name: 'Bezwaar versturen' }).click();
    await blok.getByText('Een andere medewerker kijkt opnieuw. U krijgt bericht.').waitFor();
    await o.klaar();
    const t = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', f.twee), b = t.page.locator('.betaal-waarschuwing', { hasText: 'over een pop' });
    await b.locator('input.veld').fill('De ouder heeft gelijk.');
    await b.getByRole('button', { name: 'Intrekken', exact: true }).click();
    await b.waitFor({ state: 'detached' });
    await t.klaar();
    assert.equal((await berichten()).length, 2, 'het bericht en de uitslag');
    assert.ok((await f.ok('/api/notifications', {}, g.ouder.token)).notifications.some(n => /het besluit is ingetrokken/.test(n.body)));
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
