/* Podium en Theater op een telefoon van 390 breed, alles met de knoppen: het kantoor
   weigert en keurt goed, de maker plant, een lid koopt, de maker annuleert en het geld
   staat terug; een gast slaat een uitnodiging af; een eigen video verdwijnt.
   Draai los: node --test test/podium-lus.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('de hele kaartjeslus en de kanaalkeuring gaan via de schermen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('podium-e2e');
  let browser;
  try {
    const lid = async naam => { const l = await f.lid(naam); h.maakBetaaldRtgTestaccount(f.map, l.email);
      await h.keurLidGoed(f.base, l.token, l.codenaam, '1990-01-01'); return l; };
    const maker = await lid('Maker Scherm'), koper = await lid('Koper Scherm');
    for (const l of [maker, koper]) await f.ok('/api/pay/oplaad', { centen: 5000, idem: 'op-' + l.codenaam }, l.token);
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t);
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, klaar: async () => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
        assert.deepEqual(fouten, []); await ctx.close(); } };
    };
    const alsLid = (l, pad) => open(pad, 'rtg_member_token', l.token);
    const aanmelden = async (zone, naam, bio) => {
      const s = await alsLid(maker, '/apps/podium.html?zone=' + zone);
      await s.page.locator('#mNaam').fill(naam); await s.page.locator('#mBio').fill(bio);
      return s;
    };
    const besluit = async (naam, knop, reden) => {
      const k = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', f.een);
      const rij = k.page.locator('[data-kanaal]', { hasText: naam });
      await rij.waitFor();
      if (reden) await rij.locator('input').fill(reden);
      await rij.getByRole('button', { name: knop, exact: true }).click();
      await rij.waitFor({ state: 'detached' });
      await k.klaar();
    };

    let m = await aanmelden('evenement', 'Zomeravond', 'Live');
    await m.page.getByRole('button', { name: 'Kanaal aanmelden' }).click();
    await m.page.getByText('wacht op goedkeuring door RTG-kantoor').waitFor();
    await m.klaar();
    await besluit('Zomeravond', 'Weigeren', 'Vertel wat u uitzendt.');
    const n = (await f.ok('/api/notifications', {}, maker.token)).notifications.find(x => /Vertel wat u uitzendt/.test(x.body));
    m = await alsLid(maker, n.link);
    await m.page.getByText('Vertel wat u uitzendt.').waitFor();
    await m.page.locator('#mBio').fill('Een pianoconcert aan zee');
    await m.page.getByRole('button', { name: 'Kanaal aanmelden' }).click();
    await m.page.getByText('wacht op goedkeuring door RTG-kantoor').waitFor();
    await besluit('Zomeravond', 'Goedkeuren');

    await m.page.reload({ waitUntil: 'domcontentloaded' });
    await m.page.locator('#evTitel').fill('Piano bij zee');
    const d = new Date(Date.now() + 72 * 3600000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    await m.page.locator('#evStart').fill(d.toISOString().slice(0, 16));
    await m.page.locator('#evPrijs').fill('7,50');
    await m.page.getByRole('button', { name: 'Zet het evenement klaar' }).click();
    await m.page.getByRole('button', { name: 'Annuleer dit evenement' }).waitFor();

    const k = await alsLid(koper, '/apps/podium.html?zone=evenement');
    // de maker staat zelf annuleren niet toe; de koper leest dat voor hij koopt
    await k.page.locator('[data-annuleren]').getByText(/Zelf annuleren kan niet/).waitFor();
    await k.page.getByRole('button', { name: /Koop een kaartje/ }).click();
    await k.page.getByRole('heading', { name: 'Mijn kaartjes' }).waitFor();
    assert.equal(await k.page.locator('[data-weg]').count(), 0);
    // de maker maakt het ruimer: ook deze koper annuleert nu zelf, en koopt daarna opnieuw
    await m.page.reload({ waitUntil: 'domcontentloaded' });
    await m.page.locator('#evTerug').fill('24');
    await m.page.getByRole('button', { name: 'Bewaar deze regel' }).click();
    await m.page.getByText(/tot 24 uur voor het begin/).waitFor();
    await k.page.reload({ waitUntil: 'domcontentloaded' });
    await k.page.locator('[data-weg]').click();
    assert.equal((await f.ok('/api/pay/overzicht', {}, koper.token)).saldo, 4250, 'een tik annuleert nog niet');
    await k.page.locator('[data-weg]').click();
    await k.page.locator('#kaartjesBlok').getByText('Geld terug op uw saldo').waitFor();
    assert.equal((await f.ok('/api/pay/overzicht', {}, koper.token)).saldo, 5000);
    await k.page.locator('[data-annuleren]').getByText(/kan tot 24 uur voor het begin/).waitFor();
    await k.page.getByRole('button', { name: /Koop een kaartje/ }).click();
    await k.page.locator('[data-weg]').waitFor();
    assert.equal((await f.ok('/api/pay/overzicht', {}, koper.token)).saldo, 4250);

    await m.page.reload({ waitUntil: 'domcontentloaded' });
    await m.page.getByText('1 kaartje verkocht').waitFor();
    await m.page.getByRole('button', { name: 'Annuleer dit evenement' }).click();
    assert.equal((await f.ok('/api/pay/overzicht', {}, koper.token)).saldo, 4250, 'de eerste tik doet nog niets');
    await m.page.getByRole('button', { name: 'Ja, annuleer en geef het geld terug' }).click();
    await m.page.getByText('1 koper heeft het geld terug.').waitFor();
    await k.page.reload({ waitUntil: 'domcontentloaded' });
    await k.page.locator('#kaartjesBlok').getByText('Geld terug op uw saldo').first().waitFor();
    assert.equal((await f.ok('/api/pay/overzicht', {}, koper.token)).saldo, 5000);
    await k.klaar(); await m.klaar();

    const gastheer = await lid('Gastheer Scherm');
    const kanaal = (await f.ok('/api/podium/kanaal/aanmeld', { naam: 'Kleine kring', bio: 'Besloten', zone: 'besloten' }, gastheer.token)).kanaal;
    await f.ok('/api/office/podium/beslis', { id: kanaal.id, besluit: 'goedgekeurd' }, f.een);
    const g = await alsLid(gastheer, '/apps/podium.html?zone=besloten');
    await g.page.locator('#gastNaam').fill(koper.codenaam);
    await g.page.getByRole('button', { name: 'Nodig uit' }).click();
    await g.page.locator('[data-gast]').waitFor();
    await g.klaar();
    const q = await alsLid(koper, '/apps/podium.html?zone=besloten');
    await q.page.getByRole('button', { name: /Sla de uitnodiging voor Kleine kring af/ }).click();
    await q.page.locator('button', { hasText: 'Ja, sla af' }).click();
    await q.page.getByText('Kleine kring').first().waitFor({ state: 'detached' });
    await q.klaar();

    await f.ok('/api/theater/kanaal/aanmeld', { naam: 'Filmkelder', bio: 'Eigen werk' }, maker.token);
    await besluit('Filmkelder', 'Goedkeuren');
    await f.ok('/api/theater/video/maak', { titel: 'Eerste proef' }, maker.token);
    const t = await alsLid(maker, '/apps/theater.html');
    await t.page.getByRole('button', { name: 'Verwijder Eerste proef' }).click();
    await t.page.getByRole('button', { name: 'Ja, verwijder voorgoed' }).click();
    await t.page.getByText('Eerste proef', { exact: true }).waitFor({ state: 'detached' });
    await t.klaar();
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
