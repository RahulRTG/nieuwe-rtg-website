'use strict';
async function openEdgeMenu(page) {
  const menu = page.locator('.ds-edgewerk__menu');
  if (await menu.getAttribute('open') === null) await page.getByLabel('Edge menu', { exact: true }).click();
}
async function edgeKeuze(page, naam, waarde) {
  await openEdgeMenu(page);
  await page.getByLabel(naam, { exact: true }).selectOption(waarde);
  const menu = page.locator('.ds-edgewerk__menu');
  if (await menu.getAttribute('open') !== null) await page.getByLabel('Edge menu', { exact: true }).click();
}
module.exports = { openEdgeMenu, edgeKeuze };
