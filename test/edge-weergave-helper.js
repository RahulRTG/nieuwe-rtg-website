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
async function openSysteemMenu(page) {
  const ingang = page.locator('.ds-edge__ontvouw');
  if (await ingang.isVisible()) await ingang.click();
  await openEdgeMenu(page);
  await page.getByRole('button', { name: 'Meer mogelijkheden', exact: true }).click();
  await page.locator('#dsEdgeBlad:not([hidden])').waitFor();
}
async function sluitEdge(page) {
  const sluit = page.getByRole('button', { name: 'Klap de Edge in', exact: true });
  if (await sluit.isVisible()) await sluit.click();
}
module.exports = { openEdgeMenu, edgeKeuze, openSysteemMenu, sluitEdge };
