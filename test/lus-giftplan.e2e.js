/* De meerjarige gift met de knoppen op 390 breed: de gever stelt voor, het kantoor legt vast. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const { edgeBediening } = h;
const rtflus = require('./lib/rtflus-fixture');

test('voorstellen, vastleggen en weigeren via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await rtflus('giftplan-e2e');
  try {
    await f.o('gift/stand/zet', { ontvanger: { soort: 'wallet', code: 'RTF-WALLET' }, vormen: ['periodiek'], anbi: 'aangevraagd' });
    await f.o('gift/stand/zet', { stand: 'open' });
    const gever = await f.lid('Gever Een');
    const g = await f.open(pw, '/apps/foundation/geven.html', 'rtg_member_token', gever.token);
    for (const euro of ['100', '250']) {
      await g.page.locator('#planEuro').fill(euro);
      await g.page.locator('#planJaren').fill('5').catch(() => g.page.locator('#planJaren').selectOption('5'));
      await g.page.locator('#planVoorstel').click();
      await g.page.locator('#planLijst .gevolg', { hasText: euro + ',00' }).waitFor();
    }
    const k = await f.open(pw, '/apps/foundation/kantoor.html', 'rtg_office_token', f.land);
    await edgeBediening(k.page, 'Giften');
    const rij = euro => k.page.locator('#giftplanIn [data-plan]', { hasText: euro + ',00' });
    await rij('100').getByRole('button', { name: 'Vastleggen', exact: true }).click();
    await k.page.locator('#gpMeld .fout', { hasText: 'kenmerk' }).waitFor();
    await rij('100').getByLabel('Kenmerk van de overeenkomst').fill('RTF-2026-1');
    await rij('100').getByLabel('Loopt tot').fill((new Date().getUTCFullYear() + 5) + '-12-31');
    await rij('100').getByRole('button', { name: 'Vastleggen', exact: true }).click();
    await rij('100').getByText('RTF-2026-1').waitFor();
    await rij('250').getByLabel('Reden voor de gever').fill('We konden je niet bereiken.');
    await rij('250').getByRole('button', { name: 'Niet vastleggen' }).click();
    await rij('250').getByText('niet bereiken').waitFor();
    await k.klaar();
    await g.page.reload();
    await g.page.locator('#planLijst', { hasText: 'RTF-2026-1' }).waitFor();
    await g.page.locator('#planLijst', { hasText: 'We konden je niet bereiken.' }).waitFor();
    await g.klaar();
    assert.equal((await f.berichten(gever, 'Je overeenkomst is vastgelegd')).length, 1);
  } finally { await f.klaar(); }
});
