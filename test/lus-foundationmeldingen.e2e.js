/* De winkel en de buurtruil met de knoppen op 390 breed: het kantoor zet een artikel, de koper
   koopt en annuleert, en wie belangstelling had ziet hoe het afliep. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const rtflus = require('./lib/rtflus-fixture');

test('winkel en buurtruil via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await rtflus('meldingen-e2e');
  try {
    await f.o('gift/stand/zet', { ontvanger: { soort: 'wallet', code: 'RTF-WALLET' } });
    const k = await f.open(pw, '/apps/foundation/kantoor.html', 'rtg_office_token', f.land);
    await h.edgeBediening(k.page, 'Winkel');
    const W = k.page.locator('#winkelIn'), nieuw = W.locator('[data-artikel=""]');
    await nieuw.getByLabel('Artikel').fill('Katoenen tas');
    await nieuw.getByLabel('Prijs in euro').fill('12.5');
    await nieuw.getByLabel('Voorraad').fill('5');
    await nieuw.getByRole('button', { name: 'Toevoegen' }).click();
    await k.page.waitForFunction(() => document.querySelectorAll('#winkelIn [data-artikel]').length === 2);

    const koper = await f.lid('Koper');
    const w = await f.open(pw, '/apps/foundation/winkel.html', 'rtg_member_token', koper.token);
    for (let i = 1; i <= 2; i++) { // de tweede koop geeft de wallet dekking voor de terugbetaling
      await w.page.locator('[data-koop]').click();
      await w.page.waitForFunction(n => document.querySelectorAll('#mijnIn [data-weg]').length === n, i);
    }
    await k.page.reload(); await h.edgeBediening(k.page, 'Winkel');
    const o = W.locator('[data-order]').first();
    await o.getByRole('button', { name: 'Ligt klaar' }).click();
    await k.page.locator('#wkMeld .fout').waitFor();
    await o.getByLabel('Waar en wanneer ophalen?').fill('Dinsdag 10 uur, buurthuis.');
    await o.getByRole('button', { name: 'Ligt klaar' }).click();
    await W.getByText('ligt klaar', { exact: false }).first().waitFor();
    await k.klaar();
    await w.page.reload();
    const rij = w.page.locator('#mijnIn .sub', { hasText: 'Dinsdag 10 uur' });
    await rij.locator('[data-weg]').click();
    await w.page.locator('#mijnIn', { hasText: 'geannuleerd, geld terug' }).waitFor();
    await w.klaar();
    assert.equal((await f.berichten(koper, 'Je bestelling ligt klaar')).length, 1);

    const eig = await f.lid('Eigenaar');
    const id = (await f.o('ruil/plaats', { stad: f.stad, soort: 'geef', titel: 'Kinderfiets', idem: 'a' }, eig.token)).ruil.id;
    const r = await f.open(pw, '/apps/foundation/buurtruil.html', 'rtg_member_token', koper.token);
    await r.page.locator('[data-stad="' + f.stad + '"]').click();
    await r.page.locator('[data-int]').click();
    await r.page.getByRole('status').filter({ hasText: 'De eigenaar ziet dat je belangstelling hebt' }).waitFor();
    await f.o('ruil/sluit', { id, status: 'weg' }, eig.token);
    await r.page.locator('[data-tab="mijn"]').click();
    await r.page.locator('#lijst', { hasText: 'Dit is er niet meer.' }).waitFor();
    await r.page.locator('[data-geenint]').click();
    await r.page.locator('#lijst', { hasText: 'Je hebt hier nog niets staan.' }).waitFor();
    await r.klaar();
  } finally { await f.klaar(); }
});
