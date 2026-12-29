'use strict';
/* De Edge rust op de lippen (EDGE.md par. 15). Wie in een proef een knop van
   de balk nodig heeft, doet wat een lid doet: eerst een tik op de lippen. */
async function edgeUit(page) {
  await page.waitForSelector('.ds-edge[data-ds-edge-stand]', { state: 'attached' });
  const balk = page.locator('.ds-edge__balk');
  if (!await balk.isVisible()) await page.locator('.ds-edge__mond').click();
  await balk.waitFor({ state: 'visible' });
}
module.exports = { edgeUit };
