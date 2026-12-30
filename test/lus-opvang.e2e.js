/* Opvang met de knoppen op 390 breed: het kantoor vraagt aan, de aanbieder zegt toe. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const rtflus = require('./lib/rtflus-fixture');

test('van zaak tot afronden via de knoppen van kantoor en aanbieder', { skip: h.geenBrowser(pw) }, async () => {
  const f = await rtflus('opvang-e2e', { vlaggen: ['individual_cases'] });
  try {
    const p = (await f.o('partner/maak', { stad: f.stad, naam: 'Veilige Nacht' })).partner;
    await f.o('partner/document', { id: p.id, soort: 'overeenkomst', naam: 'Samenwerking' });
    await f.o('partner/status', { id: p.id, status: 'actief' });
    const m = await f.lid('Medewerker Opvang');
    const k = await f.open(pw, '/apps/foundation/os.html', 'rtg_office_token', f.coord.kantoor);
    await k.page.locator('[data-stad="' + f.stad + '"]').click();
    const tab = () => k.page.locator('[data-tab="opvang"]').click();
    const T = k.page.locator('#tabIn');
    await tab();
    await T.getByLabel('Partner die opvang biedt').selectOption({ label: 'Veilige Nacht' });
    await T.getByRole('button', { name: 'Opvang toestaan' }).click();
    await T.locator('.oPartner').selectOption({ label: 'Veilige Nacht' });
    await T.getByLabel('Naam van de plek').fill('Nachtopvang Centrum');
    await T.locator('.oSoort').selectOption('nachtopvang');
    await T.getByRole('button', { name: 'Toevoegen' }).click();
    await T.locator('.lijnrij', { hasText: 'Nachtopvang Centrum' }).waitFor();
    await T.locator('.oWat').fill('Zoekt een plek voor vannacht.');
    await T.getByRole('button', { name: 'Zaak openen' }).click();
    await T.locator('.oVeilig').selectOption('ja');
    await T.locator('.oMee').selectOption('nee');
    await T.getByRole('button', { name: 'Vastleggen' }).click();
    await T.locator('.oOntvanger').selectOption({ label: 'Veilige Nacht' });
    await T.locator('.oJa').fill('Mag weten dat ik een plek zoek.');
    await T.getByRole('button', { name: 'Toestemming vastleggen' }).click();
    await T.locator('.oWaar').selectOption({ label: 'Nachtopvang Centrum' });
    await T.locator('.oGeld').selectOption('niet_vereist');
    await T.getByRole('button', { name: 'Plek aanvragen' }).click();
    await T.getByText('wacht op de aanbieder').waitFor();

    const a = await f.open(pw, '/apps/foundation/os-portaal.html', 'rtg_member_token', m.token);
    await a.page.locator('#code').fill(p.code);
    await a.page.locator('#open').click();
    await a.page.getByLabel('Vrije plekken').fill('1');
    await a.page.getByRole('button', { name: 'Bijwerken' }).click();
    await a.page.getByText(/1 vrij tot/).waitFor();
    await a.page.getByRole('button', { name: 'Plek toezeggen' }).click();
    await a.page.getByRole('button', { name: 'Aangekomen' }).click();
    await a.page.locator('.pil', { hasText: 'aangekomen' }).waitFor();
    await a.klaar();

    await tab();
    await T.locator('.oUitkomst').fill('Heeft een eigen kamer gevonden.');
    await T.getByRole('button', { name: 'Afronden' }).click();
    await T.locator('.pil', { hasText: 'afgerond' }).waitFor();
    await T.locator('.oEind').fill('Woont nu zelfstandig.');
    await T.locator('.oDagen').fill('30');
    await T.locator('.oWaarom').fill('Voor vragen achteraf.');
    await T.getByRole('button', { name: 'Zaak sluiten' }).click();
    await T.getByText('Er staat nu niemand open.').waitFor();
    await k.klaar();
    assert.equal((await f.berichten(f.coord, 'Opvangplek toegezegd')).length, 1);
  } finally { await f.klaar(); }
});
