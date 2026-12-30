/* Vrijwilliger van 16 of 17 met de knoppen, op 390 breed: aanmelden, de ouder geeft toestemming,
   het kantoor markeert licht werk, en de ouder trekt in. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const rtflus = require('./lib/rtflus-fixture'), { gezinAanAccount } = require('./gezinaccount');
const JARIG = (() => { const d = new Date(Date.now() - 40 * 86400000); return (d.getUTCFullYear() - 16) + d.toISOString().slice(4, 10); })();

test('jongere, ouder en kantoor komen er met de knoppen uit', { skip: h.geenBrowser(pw) }, async () => {
  const f = await rtflus('jong-e2e', { rol: 'projectleider', vlaggen: ['volunteer_management', 'events'], env: { OFFICE_CODE: 'RTG-OFFICE', RTG_DEMO: '1', RTF_GEZIN_ACCOUNTPLICHT: '1' } });
  try {
    const gezin = await gezinAanAccount(f.srv.base, { kind: { naam: 'Noor', geboortedatum: JARIG } });
    const noor = await f.lid('Noor Echtenaam', { geboren: JARIG });
    const v = await f.open(pw, '/apps/foundation/os-vrijwilliger.html', 'rtg_member_token', noor.token);
    await v.page.getByLabel('Uw stad').selectOption({ label: 'Zwolle' });
    await v.page.getByLabel('Wat wilt u doen?').fill('Helpen bij de buurtmaaltijd.');
    await v.page.locator('#wDoe').click();
    await v.page.getByText('dan vraagt RTG uw ouder').waitFor();
    await v.page.getByLabel('Uw voornaam in het gezin').fill('Noor');
    await v.page.getByLabel('Gezinscode of codenaam van uw ouder').fill(gezin.code);
    await v.page.locator('#wDoe').click();
    await v.page.getByText('wacht op uw ouder').waitFor();
    await v.klaar();

    const o = await f.open(pw, '/apps/foundation/index.html#mijn-gezin', 'rtg_member_token', gezin.ouder.token);
    const vak = o.page.locator('#aVrijw');
    await vak.getByText('Noor wil vrijwilliger worden bij RTF Zwolle').waitFor();
    if (process.env.RTG_BEELD) await o.page.screenshot({ path: process.env.RTG_BEELD + '/jong-ouder.png' });
    await vak.getByRole('button', { name: 'Toestemming geven' }).click();
    await vak.getByText('is met uw toestemming vrijwilliger').waitFor();

    await f.o('activiteit/maak', { stad: f.stad, naam: 'Buurtmaaltijd', soort: 'buurtmaaltijd', tijd: '17:00', capaciteit: 10 }, f.coord.kantoor);
    const k = await f.open(pw, '/apps/foundation/os.html', 'rtg_office_token', f.coord.kantoor);
    await k.page.locator('[data-stad="' + f.stad + '"]').click();
    const tab = naam => k.page.getByRole('button', { name: naam, exact: true }).or(k.page.getByRole('tab', { name: naam, exact: true })).first().click();
    await tab('Vrijwilligers');
    const rij = k.page.locator('#tabIn .lijnrij', { hasText: noor.codenaam });
    await rij.getByText('16 of 17: alleen licht werk').waitFor();
    await rij.getByRole('button', { name: 'Aannemen' }).click();
    await rij.locator('.vStatus').waitFor();
    await tab('Activiteiten');
    await k.page.getByRole('button', { name: 'Geschikt vanaf 16' }).click();
    await k.page.getByRole('button', { name: 'Ja, dit is licht werk' }).click();
    await k.page.locator('#tabIn').getByText('geschikt vanaf 16', { exact: true }).waitFor();
    if (process.env.RTG_BEELD) await k.page.locator('[data-niet16]').scrollIntoViewIfNeeded().then(() => k.page.screenshot({ path: process.env.RTG_BEELD + '/jong-kantoor.png' }));
    await k.page.locator('.aBegeleiders').selectOption({ index: 0 });
    await k.page.locator('[data-begeleiders]').click();
    await k.page.getByText('1 begeleiders', { exact: false }).waitFor();
    await k.klaar();

    await vak.getByRole('button', { name: 'Toestemming intrekken' }).click();
    await vak.getByRole('button', { name: 'Ja, intrekken' }).click();
    await vak.waitFor({ state: 'hidden' });
    assert.equal((await f.berichten(noor, 'Uw ouder trok de toestemming in')).length, 1);
    await o.klaar();
  } finally { await f.klaar(); }
});

test('het kantoor schrijft in, bevestigt 18 of ouder en zet iemand op een project, met de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await rtflus('koppel-e2e', { rol: 'projectleider', vlaggen: ['volunteer_management', 'food_distribution'] });
  try {
    await f.o('project/maak', { stad: f.stad, naam: 'Voedselronde', soort: 'voedsel', capaciteit: 10, budget: 0 }, f.coord.kantoor);
    const k = await f.open(pw, '/apps/foundation/os.html', 'rtg_office_token', f.coord.kantoor), p = k.page, inh = p.locator('#tabIn');
    await p.locator('[data-stad="' + f.stad + '"]').click();
    const tab = naam => p.getByRole('button', { name: naam, exact: true }).or(p.getByRole('tab', { name: naam, exact: true })).first().click();
    await tab('Vrijwilligers');
    await p.locator('#vNaam').fill('Saskia V.');
    await p.locator('#vMaak').click();
    await inh.getByText('18+ nog bevestigen', { exact: true }).waitFor();
    const v = (await f.o('vrijwilligers', { stad: f.stad }, f.coord.kantoor)).vrijwilligers[0];
    await f.o('vrijwilliger/zet', { id: v.id, status: 'actief', gedragscode: true, vogGeldigTot: '2030-01-01' }, f.coord.kantoor);
    await tab('Projecten');
    await p.locator('.pVrijwilliger').selectOption(v.id);
    await p.getByRole('button', { name: 'Koppelen', exact: true }).click();
    await p.getByText('nog niet bevestigd dat deze vrijwilliger 18 of ouder is').waitFor();
    await tab('Vrijwilligers');
    if (process.env.RTG_BEELD) await inh.getByText('18+ nog bevestigen', { exact: true }).scrollIntoViewIfNeeded().then(() => p.screenshot({ path: process.env.RTG_BEELD + '/bevestig.png' }));
    await p.getByRole('button', { name: 'Bevestigen: 18 of ouder' }).click();
    await inh.getByText('18+ nog bevestigen', { exact: true }).waitFor({ state: 'detached' });
    await tab('Projecten');
    await p.locator('.pVrijwilliger').selectOption(v.id);
    await p.getByRole('button', { name: 'Koppelen', exact: true }).click();
    await p.getByRole('button', { name: 'Eraf halen' }).waitFor();
    if (process.env.RTG_BEELD) await p.getByRole('button', { name: 'Eraf halen' }).scrollIntoViewIfNeeded().then(() => p.screenshot({ path: process.env.RTG_BEELD + '/koppel.png' }));
    await p.getByRole('button', { name: 'Eraf halen' }).click();
    await p.locator('.pVrijwilliger').waitFor();
    await k.klaar();
  } finally { await f.klaar(); }
});
