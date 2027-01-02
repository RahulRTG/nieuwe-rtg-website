/* De meldknop op de schermen zelf: een ander lid ziet hem, de maker niet, en een tik met een
   reden staat in de wachtrij van de Ledenbalie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakBetaaldRtgTestaccount, laadPlaywright, browserOpties } = require('./helper');
const lusFixture = require('./lib/lus-fixture');
const pw = laadPlaywright();

test('melden vanuit het prikbord en de Zaal', { skip: !pw && 'geen browser' }, async () => {
  const f = await lusFixture('inhoudmelding-scherm'), browser = await pw.chromium.launch(browserOpties(pw));
  try {
    const maker = await f.lid('De Maker'), melder = await f.lid('De Melder');
    for (const l of [maker, melder]) maakBetaaldRtgTestaccount(f.map, l.email);
    const groep = (await f.ok('/api/genootschap/richt-op', { naam: 'De Zeilers', soort: 'openbaar' }, maker.token)).groep.id;
    await f.ok('/api/genootschap/binnen', { groep }, melder.token);
    await f.ok('/api/genootschap/prik', { groep, tekst: 'Zaterdag varen we uit.' }, maker.token);
    const stuk = (await f.ok('/api/muziek/maak', { naam: 'Nachttrein' }, maker.token)).track.id;
    await f.ok('/api/muziek/bewaar', { id: stuk, klaar: true }, maker.token);
    await f.ok('/api/muziek/uitgeven', { id: stuk }, maker.token);

    async function open(wie, pad) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(t => localStorage.setItem('rtg_member_token', t), wie.token);
      const page = await ctx.newPage(), fouten = []; page.setDefaultTimeout(8000);
      page.on('pageerror', e => fouten.push(e.message));
      page.on('dialog', d => d.accept('Gestolen werk'));
      await page.goto(f.base + pad);
      return { page, fouten, dicht: () => ctx.close() };
    }
    const wachtrij = async () => (await f.ok('/api/office/moderatie', {}, f.een)).wachtrij.map(x => x.soort).sort();

    for (const [wie, knoppen] of [[maker, 0], [melder, 1]]) {
      const s = await open(wie, '/apps/genootschap.html');
      await s.page.locator('[data-open]').first().click();
      await s.page.getByText('Zaterdag varen we uit.').waitFor();
      assert.equal(await s.page.locator('[data-prikmeld]').count(), knoppen);
      if (knoppen) { await s.page.locator('[data-prikmeld]').click(); await s.page.locator('#kringMeldingTekst').getByText('Gemeld bij RTG').waitFor(); }
      assert.deepEqual(s.fouten, []); await s.dicht();

      const z = await open(wie, '/apps/zaal.html');
      await z.page.getByRole('heading', { name: 'Nachttrein' }).waitFor();
      const knop = z.page.locator('.kaart', { hasText: 'Nachttrein' }).getByRole('button', { name: 'Meld', exact: true });
      assert.equal(await knop.count(), knoppen);
      if (knoppen) { await knop.click(); await z.page.locator('#melding').getByText('Gemeld bij RTG').waitFor(); }
      assert.deepEqual(z.fouten, []); await z.dicht();
    }
    assert.deepEqual(await wachtrij(), ['prikbord', 'uitgave']);
  } finally { await browser.close(); await f.klaar(); }
});
