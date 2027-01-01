/* Browser coverage of every actual app entry, not a hand-picked route list.
   RTG_DESKTOP_ROUTES can narrow a repair run; the report states that scope. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties } = require('../test/helper');
const identity = require('../public/shared/rtg-world-identity');
function arg(name) { const i = process.argv.indexOf('--'+name); return i >= 0 ? process.argv[i+1] : ''; }
if (arg('browser')) process.env.RTG_BROWSER_PATH = arg('browser');
const root = path.join(__dirname, '..');
const out = path.resolve(arg('output') || process.env.RTG_DESKTOP_OUTPUT || path.join(root, 'artifacts/desktop-standard'));
const files = fs.readdirSync(path.join(root, 'public/apps'), { recursive: true }).filter(f => f.endsWith('.html')).sort();
const site = arg('site');
const all = site ? fs.readdirSync(site,{recursive:true}).filter(f=>f.endsWith('.html')&&!f.startsWith('public/')).sort().map(f=>'/'+f.replace(/index\.html$/,'')) : require('./editorial-coverage').discover().rows.filter(r=>r.type==='SCREEN'&&(r.source==='index.html'||r.source.startsWith('public/'))).map(r=>r.route);
const selected = arg('routes') || process.env.RTG_DESKTOP_ROUTES;
const routes = selected ? selected.split(',') : all;
const shots = new Set(['/apps/rtg.html', '/apps/wereld.html', '/apps/kantoor.html', '/apps/reizen.html', '/apps/foundation/os-publiek.html', '/apps/agenda.html', '/apps/camera.html', '/apps/office.html', '/apps/foundation/agenda.html', '/apps/app.html', '/']);
const results = [], width = Number(arg('width') || 1440), mobile = width < 1000;
async function main() {
  const pw = laadPlaywright();
  if (!pw) throw new Error('A real browser is required; this audit cannot be skipped.');
  fs.mkdirSync(out, { recursive: true });
  const srv = site ? await require('./lib/desktop-static')(site) : await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DEMO: '0' } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    // Playwright's worker-blocking injection reads navigator.serviceWorker in
    // every frame. That property is forbidden in an opaque app-store sandbox.
    // Use a fresh ordinary context; never inject RTG preferences into a cell.
    const ctx = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { if (window.top !== window) return; localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
    let next = 0;
    await Promise.all(Array.from({ length: 3 }, async () => {
      const page = await ctx.newPage();
      while (next < routes.length) {
        const route = routes[next++], errors = [];
        const onError = e => errors.push(e.message);
        page.on('pageerror', onError);
        const row = { route };
        try {
          const started = Date.now();
          const response = await page.goto(srv.base + route, { waitUntil: 'domcontentloaded', timeout: 25000 });
          row.http = response.status();
          /* Een route kan na DOMContentLoaded nog een langlevend beeld of
             providerverzoek hebben. Dat mag de productschil niet onmeetbaar
             maken; de concrete DOM-, beeld- en stabiliteitscontroles hieronder
             bewijzen afzonderlijk dat het scherm bruikbaar klaarstaat. */
          await page.waitForLoadState('load', { timeout: 12000 }).catch(() => {});
          await page.waitForSelector('body[data-rtg-desktop-state="ready"],body[data-public-platform],body[data-rtg-projectie],body.ds-scherm,html[data-ds] body', { timeout: 12000 });
          row.ds = await page.evaluate(() => document.documentElement.hasAttribute('data-ds'));
          if (route.startsWith('/apps/') && !row.ds) await page.waitForFunction(() =>
            document.body.dataset.rtgEditorialV4 === 'true' || document.body.hasAttribute('data-rtg-projectie'), null, { timeout:12000 });
          row.contentReadyMs = Date.now() - started;
          row.access = await page.evaluate(() => [...document.querySelectorAll('[data-rtg-access],.ds-foundation-toegang,.wd-access')].some(e =>
            e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'));
          row.public = await page.evaluate(() => !!document.body.dataset.publicPlatform);
          row.projection = await page.evaluate(() => document.body.hasAttribute('data-rtg-projectie'));
          if (route === '/apps/reisuitnodiging.html') {
            await require('./lib/desktop-guest')(page, row, errors);
          } else if (route === '/ds/sjablonen/lab-dossier.html') {
            // Dit lege bronbestand wordt door de dossierbouwer ingevuld; geen app-ingang.
            row.kind = 'render-template';
            row.state = await page.evaluate(() => ({empty:!document.body.textContent.trim(),ds:!!getComputedStyle(document.documentElement).getPropertyValue('--ds-schermhoogte').trim()}));
            row.failures = row.http===200&&row.state.empty&&row.state.ds?[]:['invalid-render-template'];
          } else if (row.ds) {
            await require('./lib/desktop-ds')(page, row, errors);
          } else if (row.projection) {
            // A shared-room projection is deliberately not a personal app
            // surface: no account chrome, no Adaptive Edge and no personal
            // context may leak onto the television. It still has to load the
            // RTG editorial system, stay within the viewport and expose its
            // native controls.
            await page.evaluate(() => document.fonts.ready);
            row.state = await page.evaluate(() => {
              const b = document.body, css = getComputedStyle(b);
              const main = document.querySelector('main');
              const r = main && main.getBoundingClientRect();
              return {
                layout:b.dataset.rtgLayout,
                editorialVersion:css.getPropertyValue('--rtg-editorial-version').trim(),
                edges:[...document.querySelectorAll('.rtg-adaptive-bar')].filter(e => e.getClientRects().length).length,
                content:r ? {x:r.x,y:r.y,w:r.width,h:r.height} : null,
                overflow:document.documentElement.scrollWidth > innerWidth + 1
              };
            });
            row.failures = [];
            if (row.http !== 200) row.failures.push('http-'+row.http);
            if (row.state.editorialVersion !== '20261016') row.failures.push('editorial-system-not-loaded');
            if (row.state.layout !== 'standard') row.failures.push('legacy-layout');
            if (row.state.edges) row.failures.push('personal-edge-on-shared-projection');
            if (!row.state.content || row.state.content.w < 300 || row.state.content.h < 300) row.failures.push('missing-projection-content');
            if (row.state.overflow) row.failures.push('horizontal-overflow');
          } else {
          if (!row.access && !row.public) await page.waitForSelector('.rtg-adaptive-bar', { timeout: 12000 });
          row.edgeReadyMs = Date.now() - started;
          // Verify media the screen actually promises. A public pass uses a
          // gradient and Explore is a product index; neither invents a photo.
          row.media = row.access ? { kind:'access-portal', required:false,
            reason:'Account access is intentionally image-free and owns the viewport before authentication.' } : await page.evaluate(() => {
            if (!document.body.dataset.publicPlatform) return { kind:'native-world-media', selector:'.wp-atmosphere img,.wp-photo>img', required:true };
            if (document.querySelector('.pp-feature')) return { kind:'public-story-photo', selector:'.pp-feature-photo', required:true };
            if (document.querySelector('.pp-detail-shell')) {
              const hero = document.querySelector('.world-hero');
              const image = getComputedStyle(document.body).getPropertyValue('--world-image').trim();
              if (hero && /^url\(/.test(image)) return { kind:'public-world-photo', selector:'.world-hero .wp-photo>img', required:true };
              return { kind:hero ? 'public-pass-gradient' : 'public-product-index', required:false,
                reason:hero ? 'The source hero declares a gradient, not a photo.' : 'The source contains a product index, not a photographic hero.' };
            }
            return { kind:'unknown-public-surface', selector:'.pp-feature-photo', required:true };
          });
          if (row.media.required) await page.waitForFunction(selector => {
            const photos = [...document.querySelectorAll(selector)];
            return photos.length > 0 && photos.every(img => img.complete && img.naturalWidth > 0);
          }, row.media.selector, { timeout:12000 });
          // Edge can append styles after DOMContentLoaded; wait for the shared
          // desktop stylesheet to finish applying before measuring its grid.
          if (!row.access && !row.public) await page.waitForFunction(() => {
            const body = document.body;
            if (body.dataset.rtgShell === 'mobile') return true;
            if (body.dataset.rtgEditorialV4 === 'true') {
              const chrome = body.dataset.rtgV4Kind === 'canvas'
                ? document.querySelector('[data-rtg-v4-canvas-toolbar="true"],.rtg-v4-header')
                : document.querySelector('.rtg-v4-header');
              return getComputedStyle(body).getPropertyValue('--rtg-editorial-version').trim() === '20261016' &&
                !!chrome && !!document.querySelector('.rtg-adaptive-bar');
            }
            const cinematic = body.dataset.rtgCinematic === 'true';
            const edgeHidden = /^(compact|focus)$/.test(body.getAttribute('data-rtg-edge-2-state') || '');
            /* In compact en focus geeft de schil de bovenrand terug, ook in de
               cinematische kamer (rtg-warm-details.css; test/rtg-edge-2.e2e.js eist
               dat). Alleen met een zichtbare kop staat er 88/82 of 64. */
            const expected = edgeHidden ? '0px' : cinematic ? (innerWidth < 1000 ? '82px' : '88px') : '64px';
            return getComputedStyle(body).paddingTop === expected;
          }, null, { timeout: 6000 });
          await page.evaluate(() => document.fonts.ready);
          // Een doorverwijzing of later geladen stylesheet kan alle losse
          // gereed-signalen tussendoor vervangen. Meet één stabiel document;
          // de geometrie-eisen hieronder blijven onverminderd van kracht.
          await page.waitForFunction(() => {
            const b = document.body, shell = document.querySelector('.wd-shell');
            if (!b || !shell || document.readyState === 'loading') return false;
            const r = shell.getBoundingClientRect();
            const beeld = JSON.stringify([location.href, b.dataset.rtgDesktopState,
              b.getAttribute('data-rtg-edge-2-state'), document.querySelectorAll('.rtg-adaptive-bar').length,
              getComputedStyle(b).paddingTop, r.x, r.y, r.width, r.height]);
            const vorige = window.__rtgAuditStabiel;
            if (!vorige || vorige.beeld !== beeld) { window.__rtgAuditStabiel = { beeld, sinds: performance.now() }; return false; }
            return performance.now() - vorige.sinds >= 300;
          }, null, { timeout: 12000 });
          if (mobile) await page.waitForFunction(() => {
            const visible = selector => [...document.querySelectorAll(selector)].some(e =>
              e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
            if (visible('[data-rtg-access]')) return true;
            if (document.body.dataset.publicPlatform) return visible('.wd-home:not([hidden]) main,.wd-home:not([hidden])>*,.wd-focus:not([hidden])');
            return visible('.wd-home:not([hidden]) main,.wd-home:not([hidden])>*,.wd-access,.wd-focus:not([hidden])');
          }, null, { timeout: 6000 });
          row.state = await page.evaluate(() => {
            const b = document.body, css = getComputedStyle(b);
            const rect = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,scroll: getComputedStyle(e).overflowY }; };
            const visible = s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
            const heading = [...document.querySelectorAll('#platform-story-title,.wd-home h1,.wd-access h1,h1')]
              .find(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
            const shown = e => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none');
            return { url: location.pathname, world:b.dataset.rtgWorld, worldHome:b.dataset.worldHome || '', palette:b.dataset.rtgPalette, desktop:b.dataset.rtgDesktop, shellMode:b.dataset.rtgShell, layout:b.dataset.rtgLayout, public:b.dataset.publicPlatform,
              editorialV4:b.dataset.rtgEditorialV4 === 'true', v4Kind:b.dataset.rtgV4Kind || '',
              publicBeleving:b.matches('.ds-beleving[data-ds-beleving="publiek"]') ||
                !!document.querySelector('.wd-shell.ds-beleving[data-ds-beleving="publiek"]'),
              cinematic:b.dataset.rtgCinematic === 'true', viewport:innerWidth,
              access:[...document.querySelectorAll('[data-rtg-access],.ds-foundation-toegang,.wd-access')].some(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'),
              accessDialog:visible('.ds-foundation-toegang,.wd-access'),
              mobileDecoration:visible('.wd-shell>.wd-greeting,.wd-shell>.wp-tabs,.wd-shell>.wd-people,.wd-shell>.wd-favorites,.wd-shell>.wd-library,.wd-home>.wp-scene,.wp-domain'),
              nativeContent:visible('.wd-home:not([hidden]) main,.wd-home:not([hidden])>*,.wd-access,.wd-focus:not([hidden])'),
              publicDecoration:visible('.wd-shell>.wd-greeting,.wd-shell>.wp-tabs,.wp-edit-images'),
              publicHeader:rect('.pp-header'), v4Header:rect('body>.rtg-v4-header,[data-rtg-v4-canvas-toolbar="true"]'),
              v4HeaderActionRow:!!document.querySelector('.rtg-v4-header-actions>[data-rtg-v4-header-action]'),
              canvasToolbar:visible('[data-rtg-v4-canvas-toolbar="true"]'),
              /* A ritkop is the Travel arrival hero: it carries the page's
                 editorial content and is deliberately kept by the V4 shell.
                 Counting it as a second shell header made the audit reject the
                 one-screen composition it is meant to protect. */
              visibleLegacyHeaders:[...document.querySelectorAll('body>header:not(.rtg-v4-header):not([data-rtg-v4-canvas-toolbar]):not(.ritkop):not([data-rtg-v4-content-header]),.wd-page>header:not(.rtg-v4-header):not([data-rtg-v4-canvas-toolbar]):not(.ritkop):not([data-rtg-v4-content-header]),.rtg-edge-top,.rtg-edge-side,.rtg-edge-bottom')].filter(shown).length,
              accessRect:rect('[data-rtg-access],.ds-foundation-toegang,.wd-access'),
              background:css.backgroundColor, editorialVersion:css.getPropertyValue('--rtg-editorial-version').trim(), headingFont:heading&&getComputedStyle(heading).fontFamily, edgeState:b.getAttribute('data-rtg-edge-2-state'), padding:css.padding, pageScroll:scrollY, scheme:css.colorScheme, shells:document.querySelectorAll('.wd-shell').length,
              edges:visible('.ds-foundation-toegang,.wd-access') ? 1 : (b.dataset.publicPlatform ? Number(visible('.pp-header')) :
                [...document.querySelectorAll('.rtg-adaptive-bar')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').length),
              paletteRegions:['.rtg-adaptive-bar','.wk-shell','.hq-shell','.pn-shell','.reisapp'].flatMap(selector => {
                const el = document.querySelector(selector); if (!el || !el.getBoundingClientRect().height) return [];
                return [{selector,background:getComputedStyle(el).backgroundColor,material:getComputedStyle(el).getPropertyValue('--edge-bar-bg').trim()}];
              }),
              shell:rect('.wd-shell'), content:rect(b.dataset.rtgDesktopAccess === 'locked' ? '.wd-access' : document.querySelector('.wd-focus:not([hidden])') ? '.wd-focus:not([hidden])' : '.wd-home'), left:rect('.wd-people'), right:rect('.wd-favorites'), library:rect('.wd-library'),
              overflow:document.documentElement.scrollWidth > innerWidth + 1,
              offenders:Array.from(document.querySelectorAll('body *')).filter(e => { const r=e.getBoundingClientRect(); return r.width && (r.right > innerWidth+2 || r.x < -2) && getComputedStyle(e).position !== 'fixed'; }).slice(0,8).map(e => e.tagName+'#'+e.id+'.'+e.className)
            };
          });
          const s = row.state;
          row.clippedContent = await page.evaluate(require('./lib/desktop-content'));
          row.failures = [];
          if (row.clippedContent.length) row.failures.push('clipped-app-content');
          if (row.http !== 200 && route !== '/site/404.html') row.failures.push('http-'+row.http);
          /* Een wereldstart op desktop begint ONDER de vaste kop (72) met zijn
             eigen marge (24). Hier stond 24: dat legde vast dat de inhoud onder
             de kop doorliep, zodat het logo over "Uw mensen" lag (18 oktober 2026). */
          const v4Top = s.worldHome && !mobile ? 96 : s.v4Kind === 'cover' ? 0 : (mobile ? 58 : 72);
          /* De publieke Beleving heeft twee bewust verschillende composities.
             De voordeur is een gecentreerde, redactionele index met 48px lucht
             (12px op mobiel); een verhaalpagina laat zijn foto direct onder de
             vaste kop doorlopen. Dit is geen oude wereldhome met drie rails. */
          const belevingTop = s.public === 'detail' ? 64 : (mobile ? 76 : 112);
          const expectedTop = s.access ? 0 : s.editorialV4 ? v4Top : s.public ? (s.publicBeleving ? belevingTop : (mobile ? 76 : 88)) :
            s.cinematic ? (/^(compact|focus)$/.test(s.edgeState || '') ? 0 : (mobile ? 82 : 88)) :
            (mobile ? 136 : 88) - (/^(compact|focus)$/.test(s.edgeState || '') ? 64 : 0);
          if (!s.access && s.v4Kind !== 'canvas' && (!mobile || s.public) && Math.abs(s.shell?.y+s.pageScroll-expectedTop) > 2) row.failures.push('nonstandard-top-inset');
          if (s.editorialV4 && !s.access) {
            /* De ene V4-kop heeft op de telefoon twee vastgelegde hoogtes: 58px,
               of 120px wanneer een route een gedeclareerde kopactie draagt
               (data-rtg-v4-header-action, bv. de zoekbalk van Command). Die
               tweede rij houdt de actie bereikbaar; rtg-editorial-v4.css en
               test/rtg-editorial-v4.test.js leggen hem vast. */
            const expectedHeader = mobile ? (s.v4HeaderActionRow ? 120 : 58) : 72;
            if (s.v4Kind === 'canvas') {
              if (!s.v4Header || s.v4Header.h < 44) row.failures.push('nonstandard-v4-canvas-toolbar');
            } else if (!s.v4Header || Math.abs(s.v4Header.h-expectedHeader) > 2 || Math.abs(s.v4Header.y) > 2) row.failures.push('nonstandard-v4-header');
            if (s.visibleLegacyHeaders) row.failures.push('visible-legacy-header');
          }
          if (s.access && (!s.accessRect || (s.accessDialog
            ? s.accessRect.w < 300 || s.accessRect.h < 180 || s.accessRect.x < 0 || s.accessRect.right > s.viewport + 1
            : s.accessRect.y > 64 || s.accessRect.w < 300 || s.accessRect.h < 600))) row.failures.push('access-portal-not-viewport');
          if (mobile && !s.public) {
            if (s.shellMode !== 'mobile' || s.desktop) row.failures.push('desktop-shell-on-mobile');
            /* Cinematic v2 intentionally promotes the native world scene to
               the mobile lead. The old audit called that real product content
               "desktop decoration" and would force the app back to a blank
               list. Non-cinematic screens keep the original prohibition. */
            if (s.mobileDecoration && !s.cinematic && !s.editorialV4) row.failures.push('stacked-mobile-shell');
            if (!s.nativeContent) row.failures.push('missing-mobile-content');
          }
          if (mobile && s.public) {
            if (s.publicDecoration) row.failures.push('stacked-public-mobile-shell');
            if (!s.nativeContent || !s.content || s.content.w < 250 || s.content.h < 60) row.failures.push('missing-public-content');
            if (!s.publicHeader || Math.abs(s.publicHeader.h-64) > 2) row.failures.push('nonstandard-public-header');
            if (!s.headingFont || !s.headingFont.includes('Bodoni')) row.failures.push('public-editorial-heading-missing');
          }
          /* Edge is also the single, usable pre-auth entry now. There may be
             one frame and one Edge, never a hidden second navigation. */
          if (s.shells !== 1 || s.edges !== 1) row.failures.push('duplicate-or-missing-frame');
          if (s.overflow) row.failures.push('horizontal-overflow');
          if (!s.content || !s.shell) row.failures.push('missing-content-frame');
          else if (s.editorialV4 && !s.access) {
            if (!mobile && (s.shell.w < s.viewport-162 || Math.abs(s.shell.x-(s.viewport-s.shell.w)/2) > 2)) row.failures.push('nonstandard-v4-frame');
            /* Wereldhomes gebruiken de drie rails als echte, bestuurbare
               werkruimte. Op alle zelfstandige routes zijn dezelfde oude
               kolommen verboden en worden ze door Editorial V4 verborgen. */
            if (!s.worldHome && ((s.left && s.left.w > 1) || (s.right && s.right.w > 1) || (s.library && s.library.w > 1))) row.failures.push('visible-legacy-column');
            if (s.content.x < s.shell.x-1 || s.content.right > s.shell.right+1) row.failures.push('content-outside-v4-frame');
          } else if (!s.access && !mobile && s.publicBeleving) {
            /* Publieke fotografie is een pagina en geen dashboard. Bewaak de
               nieuwe geometrie even streng: verhalen zijn werkelijk full-bleed,
               de voordeur is maximaal 1280px en exact gecentreerd, en geen
               verborgen legacyrail mag opnieuw ruimte innemen. */
            const detail = s.public === 'detail';
            const expectedWidth = Math.min(1280, s.viewport - 80);
            const expectedX = (s.viewport - expectedWidth) / 2;
            if (detail ? (Math.abs(s.shell.x) > 2 || Math.abs(s.shell.w-s.viewport) > 2)
              : (Math.abs(s.shell.x-expectedX) > 2 || Math.abs(s.shell.w-expectedWidth) > 2)) row.failures.push('nonstandard-public-beleving-frame');
            if ((s.left && s.left.w > 1) || (s.right && s.right.w > 1)) row.failures.push('visible-public-legacy-column');
            if (s.content.x < s.shell.x-1 || s.content.right > s.shell.right+1) row.failures.push('public-content-outside-frame');
          } else if (!s.access && !mobile && (!s.left || !s.right || s.left.w < 100 || s.right.w < 100)) row.failures.push('missing-column');
          else if (!s.access && !mobile) {
            if (s.cinematic) {
              const fullBleed = Math.abs(s.shell.x) <= 2 && Math.abs(s.shell.w-s.viewport) <= 2;
              if (!fullBleed || s.left.w < 210 || s.right.w < 250) row.failures.push('nonstandard-geometry');
            } else if (Math.abs(s.shell.x-24) > 2 || Math.abs(s.left.w-216) > 2 || Math.abs(s.right.w-280) > 2) row.failures.push('nonstandard-geometry');
            if (s.content.x < s.left.right || s.content.right > s.right.x + 1) row.failures.push('overlapping-columns');
            if (s.content.scroll === 'auto' || s.left.scroll === 'auto' || s.right.scroll === 'auto') row.failures.push('nested-page-scroll');
            if (s.library && Math.max(s.content.bottom,s.right.bottom) > s.library.y+1) row.failures.push('library-overlap');
          }
          const palettes = {living:'rgb(16, 13, 10)',work:'rgb(16, 24, 23)',travel:'rgb(25, 13, 18)',foundation:'rgb(16, 35, 30)'};
          if(s.editorialVersion !== (s.editorialV4 ? '20261016' : '20261001'))row.failures.push('editorial-system-not-loaded');
          if(s.layout !== 'standard')row.failures.push('legacy-layout');
          /* De ivoren kamer draagt per wereld een zweem van haar signatuur (besluit
             van de eigenaar, public/shared/rtg-cinematic-system.css). Die tint volgt
             het PALET, met de wereld als terugval -- precies zoals de CSS kiest. */
          const cinematicCanvas = {living:'rgb(237, 232, 223)',work:'rgb(233, 232, 225)',travel:'rgb(237, 229, 224)',foundation:'rgb(233, 232, 225)'};
          const v4Canvas = /^(cover|canvas)$/.test(s.v4Kind) ? 'rgb(12, 12, 11)' : 'rgb(244, 239, 231)';
          if (!s.access && s.background !== (s.editorialV4 ? v4Canvas : s.public ? 'rgb(16, 14, 12)' : s.cinematic ? cinematicCanvas[s.palette || s.world] : palettes[s.world])) row.failures.push('nonstandard-world-palette');
          const cards = {living:'#201912',work:'#192422',travel:'#29171d',foundation:'#19372d'};
          if (!s.public && !s.access) for (const region of s.paletteRegions) {
            /* Product-native workspaces may remain dark islands; the shared
               app canvas, header and Edge are the cross-product contract. */
            if (s.cinematic && region.selector !== '.rtg-adaptive-bar') continue;
            /* V4 deliberately turns the WorkOS command shell into the same
               ivory page as its editorial frame. The other native product
               workspaces keep their world material; the Edge stays glass. */
            const expected = s.editorialV4 && region.selector === '.rtg-adaptive-bar'
              ? 'rgba(10,10,9,.9)'
              : s.editorialV4 && region.selector === '.wk-shell' ? v4Canvas
                : s.editorialV4 && s.v4Kind !== 'cover' && s.v4Kind !== 'canvas' ? v4Canvas
                : s.cinematic ? '#11100e' : region.selector === '.rtg-adaptive-bar' ? cards[s.world] : palettes[s.world];
            if ((region.selector === '.rtg-adaptive-bar' ? region.material : region.background) !== expected) row.failures.push('nonstandard-inner-palette:'+region.selector);
          }
          }
        } catch (e) { row.failures = [e.message.split('\n')[0]]; }
        row.errors = errors;
        if (errors.length && !row.failures.includes('page-error') && !row.failures.includes('guest-page-error')) row.failures.push('page-error');
        if (shots.has(route) || row.failures.length) {
          const name = route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
          try { await page.screenshot({ path:path.join(out,name+'.png'), fullPage:false, timeout:5000 }); } catch (_) {}
          try { fs.writeFileSync(path.join(out,name+'.html'), await page.content()); } catch (_) {}
        }
        results.push(row); page.off('pageerror', onError);
        fs.writeFileSync(path.join(out,'report.json'), JSON.stringify({ viewport:width, total:all.length, scope:routes.length, checked:results.length, results },null,2));
        console.log((row.failures.length ? 'FAIL ' : 'PASS ') + route + (row.failures.length ? ' '+row.failures.join(', ') : ''));
      }
      await page.close();
    }));
    await ctx.close();
  } finally { if (browser) await browser.close(); if(srv.close)await srv.close();else await stop(srv.child); }
  const failed = results.filter(r => r.failures.length);
  console.log(`${results.length} checked; ${failed.length} failed. ${out}/report.json`);
  process.exitCode = failed.length ? 1 : 0;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
