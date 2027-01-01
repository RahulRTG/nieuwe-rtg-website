/* Bestaande DS-contracten die geen persoonlijke app-Edge mogen beloven.
   Dit blijft een audit: geen route wordt overgeslagen. De browserproeven
   meten daarnaast privacy, echte domeinhandelingen en de ingevulde export. */
'use strict';
function soort(route) {
  return ({ '/apps/foundation/onveilig.html':'hulpruimte', '/apps/foundation/wegwijzer.html':'hulpruimte',
    '/apps/spelscherm.html':'projectie', '/ds/atelier.html':'atelier',
    '/ds/sjablonen/lab-dossier.html':'exportsjabloon' })[route] || null;
}
async function controleer(page, row, errors) {
  const variant = soort(row.route);
  if (!variant) throw new Error('Geen verklaard DS-variantcontract.');
  await page.evaluate(() => document.fonts.ready);
  if (variant === 'hulpruimte') await page.locator('#rtg-uitstap').waitFor();
  if (variant === 'projectie') await page.locator('[aria-label="Uitleg over het speelscherm"]').waitFor();
  if (variant === 'atelier') await page.locator('#voorbeeld [data-paneel]:not([hidden])').waitFor();
  await page.waitForFunction(() => [...document.images].filter(i => i.loading !== 'lazy' || i.getClientRects().length)
    .every(i => i.complete), null, { timeout:12000 });
  const inline = [require('../../server/middleware/csp').STIJLSTEMPEL,
    ...['0','1'].map(RTG_AI_UIT => require('../../server/middleware/ai-browser-beleid')
      .scriptInhoud({RTG_AI_UIT}))];
  row.state = await page.evaluate(({variant, inline}) => {
    const shown = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const hit = selector => {
      const e = document.querySelector(selector); if (!shown(e) || e.disabled) return false;
      const r = e.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth+1 &&
        r.top >= 0 && r.bottom <= innerHeight+1 && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    };
    const count = s => document.querySelectorAll(s).length;
    const state = { variant, systeem:getComputedStyle(document.documentElement).getPropertyValue('--ds-schermhoogte').trim(),
      overflow:document.documentElement.scrollWidth > innerWidth+1,
      kapotteBeelden:[...document.images].filter(i=>shown(i)&&i.complete&&!i.naturalWidth).length,
      legacy:count('.rtg-adaptive-bar,.rtg-edge-chrome'),
      persoonlijkeBediening:count('.ds-edge__mond,.wd-widget,[data-ds-edge="rahul"]') };
    if (variant === 'hulpruimte') Object.assign(state, {
      neutral:document.body.classList.contains('ds-hulpruimte') && document.title === 'Wegwijzer',
      exit:hit('#rtg-uitstap'), edges:count('.ds-edge,.ds-edge__balk,.wd-favorites,.wd-people'), heading:shown(document.querySelector('h1')) });
    if (variant === 'projectie') Object.assign(state, {
      ready:document.body.hasAttribute('data-rtg-projectie') && document.body.dataset.rtgDesktopState === 'ready',
      help:hit('[aria-label="Uitleg over het speelscherm"]'), edges:count('.ds-edge__balk'),
      content:shown(document.querySelector('main')) });
    if (variant === 'atelier') Object.assign(state, {
      review:document.body.classList.contains('ds-atelier'), panels:count('#voorbeeld [data-paneel]'),
      current:[...document.querySelectorAll('#voorbeeld [data-paneel]')].filter(shown).length,
      formats:document.querySelector('#formaat')?.options.length,
      modes:document.querySelector('#weergave')?.options.length,
      notice:document.querySelector('#atelierStatus')?.textContent.includes('fictief') });
    if (variant === 'exportsjabloon') Object.assign(state, {
      template:document.body.classList.contains('ds-labdossier'),
      placeholder:[...document.body.childNodes].filter(n=>n.nodeType===Node.COMMENT_NODE && n.data.trim()==='DOSSIER').length,
      elements:document.body.children.length,
      help:count('#dossierStart') === 1 && count('#dossierStart h1') === 1 && count('#dossierStart a[href="/apps/lab.html"]') === 1,
      scripts:[...document.scripts].filter(e => e.hasAttribute('src')
        ? !['/shared/foutmelder.js','/shared/hand.js','/shared/sprong.js'].includes(e.getAttribute('src'))
        : !inline.includes(e.textContent)).length,
      styles:count('style,[style]') });
    return state;
  }, {variant, inline});
  const s = row.state, fail = row.failures = [];
  if (row.http !== 200) fail.push('http-'+row.http);
  if (!s.systeem) fail.push('design-system-not-loaded');
  if (s.overflow) fail.push('horizontal-overflow');
  if (s.kapotteBeelden) fail.push('broken-image');
  if (s.legacy) fail.push('legacy-shell-on-ds-screen');
  if (errors.length) fail.push('page-error');
  if (variant === 'hulpruimte') {
    if (!s.neutral || !s.heading) fail.push('invalid-neutral-help-page');
    if (!s.exit) fail.push('unreachable-emergency-exit');
    if (s.edges || s.persoonlijkeBediening) fail.push('personal-chrome-on-neutral-help');
  }
  if (variant === 'projectie') {
    if (!s.ready || !s.content || s.edges !== 1) fail.push('invalid-public-projection');
    if (s.persoonlijkeBediening) fail.push('personal-chrome-on-shared-projection');
    if (!s.help) fail.push('unreachable-projection-help');
    else {
      const button = page.locator('[aria-label="Uitleg over het speelscherm"]');
      await button.click();
      if (!await page.locator('#projectieHulp').isVisible()) fail.push('projection-help-not-opened');
      await page.keyboard.press('Escape');
      if (await page.locator('#projectieHulp').isVisible() || !await button.evaluate(e=>e===document.activeElement))
        fail.push('projection-help-not-dismissed');
    }
  }
  if (variant === 'atelier' && (!s.review || s.panels !== 9 || s.current !== 1 || s.formats !== 3 || s.modes !== 3 || !s.notice))
    fail.push('invalid-local-design-review');
  if (variant === 'exportsjabloon' && (!s.template || s.placeholder !== 1 || s.elements !== 1 || !s.help || s.scripts || s.styles || s.persoonlijkeBediening))
    fail.push('invalid-dossier-export-template');
}
module.exports = { soort, controleer };
