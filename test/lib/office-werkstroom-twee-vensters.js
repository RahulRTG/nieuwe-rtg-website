'use strict';
const assert = require('node:assert/strict');

// Twee echte editorvensters van dezelfde eigenaar. Geen API-mutatie of
// nagebootst goedkeuringsantwoord: ook het concurrerende bewaren is UI.
module.exports = async ({ page, base, api, token }) => {
  const id = await page.getAttribute('#docTabs .office-tab[data-actief="1"]', 'data-tab');
  const oud = await page.locator('#tekst').innerHTML();
  await page.locator('#tekst').focus();
  const tweede = await page.context().newPage();
  const open = async p => {
    await p.goto(base + '/apps/office.html', { waitUntil: 'domcontentloaded' });
    await p.click('[data-rtd-diep="lijst"]');
    await p.click('[data-open="' + id + '"]');
    await p.waitForSelector('#tekst');
  };
  try {
    await open(tweede);
    const bewaar = tweede.waitForResponse(r => r.url().endsWith('/api/kantoorpakket/bewaar'));
    await tweede.evaluate(() => {
      const el = document.getElementById('tekst');
      el.innerHTML = '<h1>Nieuwe beoordeling</h1><p>Gewijzigd in het tweede venster.</p>';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.equal((await bewaar).status(), 200);
    await tweede.waitForFunction(() => document.getElementById('faseBadge').dataset.fase === 'concept');
    await tweede.click('#faseHoofd');
    await tweede.waitForFunction(() => document.getElementById('faseBadge').dataset.fase === 'beoordeling');
    assert.equal(await page.locator('#tekst').innerHTML(), oud, 'eerste venster toont nog de oude inhoud');

    const geweigerd = page.waitForResponse(r => r.url().endsWith('/api/kantoorpakket/fase'));
    page.once('dialog', d => d.accept());
    await page.click('#faseHoofd');
    const nee = await geweigerd;
    assert.equal(nee.status(), 409);
    assert.equal((await nee.json()).code, 'VERSIECONFLICT');
    const werkelijk = await api(base, '/api/kantoorpakket/open', { id }, token);
    assert.equal(werkelijk.werkstroom.fase, 'beoordeling');
    assert.equal(werkelijk.werkstroom.audit.some(a => a.actie === 'goedgekeurd'), false);

    // Alleen metadata ophalen mag het oude editorbeeld niet autoriseren.
    const gelezen = page.waitForResponse(r => r.url().endsWith('/api/kantoorpakket/open'));
    await page.click('#faseBadge');
    await gelezen;
    assert.equal(await page.locator('#tekst').innerHTML(), oud);
    const nogmaals = page.waitForResponse(r => r.url().endsWith('/api/kantoorpakket/fase'));
    page.once('dialog', d => d.accept());
    await page.click('#faseHoofd');
    assert.equal((await nogmaals).status(), 409);

    await open(page);
    assert.match(await page.locator('#tekst').textContent(), /Gewijzigd in het tweede venster/);
    await page.locator('#faseBadge').focus();
    const volgende = tweede.waitForResponse(r => r.url().endsWith('/api/kantoorpakket/bewaar'));
    await tweede.evaluate(() => {
      const el = document.getElementById('tekst');
      el.innerHTML = '<h1>Automatisch ververst</h1><p>Volledig nieuwe inhoud uit het tweede venster.</p>';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.equal((await volgende).status(), 200);
    await tweede.waitForFunction(() => document.getElementById('faseBadge').dataset.fase === 'concept');
    await tweede.click('#faseHoofd');
    await tweede.waitForFunction(() => document.getElementById('faseBadge').dataset.fase === 'beoordeling');
    await page.waitForFunction(() => document.getElementById('tekst').textContent.includes('Automatisch ververst') &&
      document.getElementById('faseBadge').dataset.fase === 'beoordeling');
    // De aanroepende proef keurt hierna via de echte knop goed. Daarmee is
    // ook bewezen dat een volledige zichtbare verversing zijn token bijwerkt.
  } finally { await tweede.close(); }
};
