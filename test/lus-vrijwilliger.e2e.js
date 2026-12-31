/* Vrijwilliger worden met de knoppen, op 390 breed: aanmelden, aannemen op kantoor, stoppen. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const rtflus = require('./lib/rtflus-fixture');

test('aanmelden, aannemen, uren niet overnemen en stoppen gaan via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await rtflus('vrijw', { vlaggen: ['volunteer_management'] });
  try {
    const l = await f.lid('Echte Naam');
    const v = await f.open(pw, '/apps/foundation/os-vrijwilliger.html', 'rtg_member_token', l.token);
    await v.page.getByLabel('Uw stad').selectOption({ label: 'Zwolle' });
    await v.page.getByLabel('Wat wilt u doen?').fill('Helpen bij de huiswerkklas op zaterdag.');
    await v.page.locator('#wDoe').click();
    await v.page.getByText('wacht op een medewerker').waitFor();

    const k = await f.open(pw, '/apps/foundation/os.html', 'rtg_office_token', f.coord.kantoor);
    await k.page.locator('[data-stad="' + f.stad + '"]').click();
    const tab = () => k.page.getByRole('button', { name: 'Vrijwilligers', exact: true }).or(k.page.getByRole('tab', { name: 'Vrijwilligers', exact: true })).first().click();
    await tab();
    const rij = k.page.locator('#tabIn .lijnrij', { hasText: l.codenaam });
    await rij.getByText('Helpen bij de huiswerkklas').waitFor();
    assert.ok(!(await k.page.locator('#tabIn').textContent()).includes('Echte'));
    await rij.getByRole('button', { name: 'Afwijzen' }).click();
    await k.page.getByText('De aanmelder leest dit.').waitFor();
    await rij.getByRole('button', { name: 'Aannemen' }).click();
    await rij.locator('.vStatus').waitFor();

    await v.page.reload();
    await v.page.getByRole('button', { name: 'Openen', exact: true }).first().click();
    await v.page.locator('#uUren').fill('3');
    await v.page.locator('#uMeld').click();
    await v.page.getByText('Uw coördinator bevestigt de uren').waitFor();
    await tab();
    await rij.getByLabel('Reden bij niet overnemen').fill('Die dag was er geen dienst.');
    await rij.getByRole('button', { name: 'Niet overnemen' }).click();
    await rij.locator('[data-vweiger]').waitFor({ state: 'detached' });

    await v.page.reload();
    await v.page.getByRole('button', { name: 'Openen', exact: true }).first().click();
    await v.page.getByText('Die dag was er geen dienst.').waitFor();
    await v.page.getByRole('button', { name: 'Stoppen als vrijwilliger' }).click();
    await v.page.getByRole('button', { name: 'Ja, stoppen' }).click();
    await v.page.getByText('U bent gestopt').waitFor();
    assert.equal((await f.berichten(f.coord, 'Een vrijwilliger stopt')).length, 1);
    await v.klaar(); await k.klaar();
  } finally { await f.klaar(); }
});
