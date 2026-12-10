'use strict';
// De actuele formulieren achter de zichtbare vier wereldvoorbeelden.
const cases = {
  living: { scenario: 'dinner', field: 'menu', value: 'vegetarian', expected: /Vegetarisch/i, permission: 'calendar' },
  travel: { scenario: 'travel', field: 'departure', value: 'late', expected: /Vertrek na de werkdag/i, permission: 'work' },
  work: { scenario: 'work', field: 'replacement', value: 'B', expected: /Collega B/i, permission: 'roster' },
  foundation: { scenario: 'family', field: 'time', value: 'late', expected: /Vrijdag 18:00/i, permission: 'work' }
};
async function open(page, world) {
  const c = cases[world], demo = page.locator('[data-story-demo="' + c.scenario + '"]');
  await demo.locator('.ds-travel-stage').waitFor({ state: 'visible' });
  const details = demo.locator('.ds-travel-stage__details');
  if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  const form = details.locator('.ds-reisproef__body > form');
  await form.waitFor({ state: 'visible' });
  return { ...c, demo, details, form, select: form.locator('select[name="' + c.field + '"]'),
    permission: form.locator('select[name="' + c.permission + '"]'), plan: demo.locator('.ds-reisproef__plan') };
}
module.exports = { cases, open };
