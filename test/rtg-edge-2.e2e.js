/* DE ENE RAND ROND DE ACHT EERSTE VANDAAG-SCHERMEN.

   Deze proef telt niet alleen dat Edge bestaat. Hij bewijst in een echte
   browser dat er per scherm precies een top-, zij- en onderrand is, dat de
   oude schermbalken alleen nog als context IN die ene rand leven, en dat een
   ingebed scherm niet stiekem een tweede Edge meebrengt.

   De routes zijn bewust een tabel. Een negende migratie hoort één rij toe te
   voegen en niet een negende, net iets andere kopie van dezelfde proef. */
'use strict';

const { edgeUit } = require('./lib/edge-uit');
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startBrowser, geenBrowser, laadPlaywright, startServer, stop
} = require('./helper');

const pw = laadPlaywright();

const ROUTES = [
  {
    naam: 'LivingOS Vandaag', pad: '/apps/rtg.html', wereld: 'living', ds: true,
    context: ['living-bank', 'living-top'],
    oud: [
      '.os-switcher', '.schil > .bank', '.schil > .topbar',
      'body > .rtgdeel-balk', 'body > header.ios-nav', 'body > .ios-thuis', '#osMenuBtn'
    ]
  },
  {
    naam: 'WorkOS Vandaag', pad: '/apps/kantoor.html', wereld: 'work', ds: true,
    context: ['wereldtabs'],
    oud: [
      'body > .wereldtabs', 'body > .wereldapps', 'body > .rtgdeel-balk',
      'body > header.ios-nav', 'body > .ios-thuis', '#osMenuBtn'
    ]
  },
  {
    /* TravelOS staat op het RTG Design System (TRAVELOS-MIGRATIE.md): daar is
       de ds-Edge de ene rand en bestaat Edge 2 niet. De rij blijft staan en
       wordt met hetzelfde contract op de ds-vorm gekeurd (controleerDsRoute). */
    naam: 'TravelOS Vandaag', pad: '/apps/reizen.html', wereld: 'travel', ds: true, tabs: 5,
    context: ['travel-header', 'hoofdtabs'],
    oud: [
      '.reisapp > .prestatiekop', '.reisapp > .hoofdtabs', '.tos-topbar', '.tos-nav',
      'body > .rtgdeel-balk', 'body > header.ios-nav', 'body > .ios-thuis', '#osMenuBtn'
    ]
  },
  {
    naam: 'FoundationOS Vandaag', pad: '/apps/foundation/os-publiek.html', wereld: 'foundation', ds: true,
    lokaal: ['.ds-foundation-publiek .wereldtabs.ds-wereldnav', '.ds-foundation-publiek .wereldapps.ds-wereldnav'],
    context: ['wereldtabs'],
    oud: [
      'body > .ws-balk', 'body > .rtgdeel-balk', 'body > header.ios-nav',
      'body > .ios-thuis', '#osMenuBtn'
    ]
  },
  {
    /* Agenda is inmiddels een Design System-scherm. De DS-schil bezit daar
       de ene Edge en onderdrukt die in een iframe; Edge 2 mag hem dus niet
       meer als legacyroute proberen op te starten. */
    naam: 'LivingOS Agenda', pad: '/apps/agenda.html', wereld: 'living', ds: true,
    context: ['native-header', 'duimbalk'],
    oud: [
      'body > header:not(.rtg-edge-top)', 'body > .rtg-duimbalk', 'body > .rtgdeel-balk',
      'body > .ios-thuis', '#osMenuBtn'
    ]
  },
  {
    /* Reisboek staat op het RTG Design System (TRAVELOS-MIGRATIE.md): één
       rand, maar die van /ds/ (ds: true), en ingebed bouwt hij er geen. */
    naam: 'TravelOS Reisboek', pad: '/apps/reisboek.html', wereld: 'travel', ds: true, tabs: 5,
    context: ['native-header'],
    oud: [
      'body > header:not(.rtg-edge-top)', '.tos-topbar', '.tos-nav',
      'body > .rtgdeel-balk', 'body > .ios-thuis', '#osMenuBtn'
    ]
  },
  {
    naam: 'WorkOS Projecten', pad: '/apps/werk.html#projecten', wereld: 'work', ds: true,
    lokaal: ['.wk-shell > .wk-bank', '.wk-shell > .wk-main > .wk-top'],
    context: ['work-bank', 'work-top'],
    oud: [
      'body > .rtgdeel-balk', 'body > header.ios-nav', 'body > .ios-thuis', '#osMenuBtn'
    ]
  },
  {
    naam: 'FoundationOS Stad', pad: '/apps/foundation/os-publiek.html?stad=zaandam',
    wereld: 'foundation', ds: true, context: ['wereldtabs'],
    lokaal: ['.ds-foundation-publiek .wereldtabs.ds-wereldnav', '.ds-foundation-publiek .wereldapps.ds-wereldnav'],
    oud: [
      'body > .ws-balk', 'body > .rtgdeel-balk', 'body > header.ios-nav',
      'body > .ios-thuis', '#osMenuBtn'
    ]
  }
];

const SCHERMEN = [
  { naam: 'desktop', maat: { width: 1440, height: 900 }, overzicht: { top: true, side: true, bottom: true } },
  { naam: 'mobiel', maat: { width: 390, height: 844 }, overzicht: { top: true, side: false, bottom: true } }
];

/* Zichtbaar betekent hier werkelijk in het kijkvlak. `display:block` op een
   balk die met transform buiten beeld staat, is voor een mens niet zichtbaar
   en mag dus ook niet als zichtbaar door deze toets glippen. */
function schermToestand(route) {
  const zichtbaar = (el) => {
    if (!el) return false;
    const stijl = getComputedStyle(el), r = el.getBoundingClientRect();
    if (stijl.display === 'none' || stijl.visibility === 'hidden' || Number(stijl.opacity) === 0) return false;
    const breed = Math.max(0, Math.min(document.documentElement.clientWidth, r.right) - Math.max(0, r.left));
    const hoog = Math.max(0, Math.min(document.documentElement.clientHeight, r.bottom) - Math.max(0, r.top));
    return breed * hoog > 1;
  };
  const beschrijf = (el, selector) => {
    const r = el.getBoundingClientRect();
    return selector + ' <' + el.tagName.toLowerCase() +
      (el.id ? '#' + el.id : '') + (el.className ? '.' + String(el.className).trim().replace(/\s+/g, '.') : '') +
      '> @ ' + [r.x, r.y, r.width, r.height].map(Math.round).join(',');
  };
  const balk = (selector) => {
    const el = document.querySelector(selector), stijl = el && getComputedStyle(el);
    return { aanwezig: !!el, zichtbaar: zichtbaar(el), pointer: stijl ? stijl.pointerEvents : null,
      display: stijl ? stijl.display : null, visibility: stijl ? stijl.visibility : null,
      achtergrond: stijl ? stijl.backgroundColor : null,
      materiaal: stijl ? stijl.getPropertyValue('--edge-bar-bg').trim() : null };
  };
  const slot = document.querySelector('.rtg-edge-2-context-slot');
  const contextueel = [...document.querySelectorAll('[data-rtg-edge-2-contextual]')];
  const contextTokens = contextueel.map(el => el.getAttribute('data-rtg-edge-2-contextual'));
  const contextBuitenSlot = contextueel.filter(el => !slot || !slot.contains(el)).map(el => beschrijf(el, 'context'));
  const oudZichtbaar = [];
  route.oud.forEach(selector => {
    document.querySelectorAll(selector).forEach(el => {
      if ((!slot || !slot.contains(el)) && zichtbaar(el)) oudZichtbaar.push(beschrijf(el, selector));
    });
  });
  const reveals = [...document.querySelectorAll('.rtg-edge2-reveal')];
  const revealZichtbaar = reveals.filter(zichtbaar);
  const revealFocusbaar = revealZichtbaar.filter(el => !el.disabled && el.tabIndex >= 0 && getComputedStyle(el).pointerEvents !== 'none');
  const panel = document.querySelector('.rtg-edge-2-context');
  const cs = getComputedStyle(document.body);
  const inhoud = document.querySelector('main.wd-home, .wd-page > main, main');
  /* Sinds #534 leidt op mobiel de cinematic scene (besluit van de eigenaar, 11 oktober
     2026); haar kop is dan de herotitel. De oude koppen blijven meetellen waar ze staan. */
  const heroTitel = [...document.querySelectorAll('.wp-scene .wp-heading h2, .wh-photo-copy h1, .wh-foundation-public h1')].find(n => n.getBoundingClientRect().height > 0);
  return {
    beeldvullend: document.body.matches('.rtg-stijl[data-world-home][data-rtg-shell=mobile]') && cs.paddingTop === '0px',
    heroTitelTop: heroTitel ? heroTitel.getBoundingClientRect().top : null,
    topOnder: document.querySelector('.rtg-edge-top').getBoundingClientRect().bottom,
    inhoudBottom: inhoud ? parseFloat(getComputedStyle(inhoud).paddingBottom) || 0 : 0,
    shellBottom: ['paddingBottom','marginBottom'].reduce((n, k) => n +
      (parseFloat(getComputedStyle(document.querySelector('.wd-shell'))[k]) || 0), 0),
    edgeInset: window.innerHeight - document.querySelector('.rtg-adaptive-bar').getBoundingClientRect().top,
    url: location.pathname + location.search + location.hash,
    wereld: document.body.getAttribute('data-rtg-world'),
    ready: document.body.getAttribute('data-rtg-edge-ready'),
    rendered: document.body.getAttribute('data-rtg-edge-2-rendered'),
    stand: document.body.getAttribute('data-rtg-edge-2-state'),
    roots: document.querySelectorAll('.rtg-edge-chrome').length,
    nested: document.querySelectorAll('.rtg-edge-chrome .rtg-edge-chrome').length,
    toppen: document.querySelectorAll('.rtg-edge-top').length,
    zijkanten: document.querySelectorAll('.rtg-edge-side').length,
    bodems: document.querySelectorAll('.rtg-edge-bottom').length,
    merken: document.querySelectorAll('.rtg-edge-mark').length,
    top: balk('.rtg-edge-top'), side: balk('.rtg-edge-side'), bottom: balk('.rtg-adaptive-bar'),
    randHerstel: document.querySelectorAll('.rtg-edge-2-edge-reveal').length,
    randHerstelZichtbaar: [...document.querySelectorAll('.rtg-edge-2-edge-reveal')].filter(zichtbaar).length,
    revealAantal: reveals.length, revealZichtbaar: revealZichtbaar.length,
    revealFocusbaar: revealFocusbaar.length,
    contextPanelen: document.querySelectorAll('.rtg-edge-2-context').length,
    contextKnoppen: document.querySelectorAll('.rtg-edge-2-context-button').length,
    contextDicht: !panel || panel.hidden,
    contextOpenAttr: document.body.hasAttribute('data-rtg-edge-2-context-open'),
    contextTokens, contextBuitenSlot, oudZichtbaar,
    contextHandelingen: slot ? slot.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])').length : 0,
    padding: {
      top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0
    }
  };
}

function assertEenRand(m, label) {
  assert.equal(m.ready, 'true', label + ': de basis-Edge heeft zijn commitpunt niet bereikt');
  assert.equal(m.rendered, 'true', label + ': Edge 2 heeft zijn commitpunt niet bereikt');
  assert.equal(m.roots, 1, label + ': er hoort precies één Edge-wortel te zijn');
  assert.equal(m.nested, 0, label + ': een Edge mag nooit een tweede Edge bevatten');
  assert.equal(m.toppen, 1, label + ': precies één bovenrand');
  assert.equal(m.zijkanten, 1, label + ': precies één zijrand');
  assert.equal(m.bodems, 1, label + ': precies één onderrand');
  assert.equal(m.merken, 1, label + ': precies één klein Edge-merkteken');
  assert.ok(m.top.aanwezig && m.side.aanwezig && m.bottom.aanwezig, label + ': de drie randen bestaan niet alle drie');
}

function assertContext(m, route, label) {
  assert.equal(m.contextPanelen, 1, label + ': één contextlade voor de lokale bediening');
  assert.equal(m.contextKnoppen, 1, label + ': één ingang naar de contextlade');
  assert.equal(m.contextDicht, true, label + ': de contextlade begint gesloten');
  assert.equal(m.contextOpenAttr, false, label + ': gesloten lade staat niet als open gemarkeerd');
  assert.deepEqual(m.contextBuitenSlot, [], label + ': context is gekloond of buiten zijn ene slot geraakt');
  for (const token of route.context) {
    assert.ok(m.contextTokens.includes(token), label + ': contextbron ontbreekt: ' + token);
  }
  assert.ok(m.contextHandelingen > 0, label + ': de verhuisde context heeft geen bereikbare handeling meer');
  assert.deepEqual(m.oudZichtbaar, [], label + ': zichtbare oude chrome buiten het contextslot:\n' + m.oudZichtbaar.join('\n'));
}

async function wachtOpEdge2(page, verwachtPad) {
  await page.waitForFunction(pad => pad && location.pathname !== pad || document.body &&
    document.body.getAttribute('data-rtg-edge-ready') === 'true' &&
    document.body.getAttribute('data-rtg-edge-2-rendered') === 'true' &&
    document.body.getAttribute('data-rtg-adaptive-ready') === 'true' &&
    document.querySelectorAll('.rtg-edge-chrome').length === 1 &&
    document.querySelectorAll('.rtg-edge-2-context-slot').length === 1,
  verwachtPad || null, { timeout: 15000 });
}

async function wachtOpStand(page, stand, verwacht) {
  await page.waitForFunction(e => {
    const zichtbaar = (el) => {
      if (!el) return false;
      const stijl = getComputedStyle(el), r = el.getBoundingClientRect();
      if (stijl.display === 'none' || stijl.visibility === 'hidden' || Number(stijl.opacity) === 0) return false;
      const breed = Math.max(0, Math.min(document.documentElement.clientWidth, r.right) - Math.max(0, r.left));
      const hoog = Math.max(0, Math.min(document.documentElement.clientHeight, r.bottom) - Math.max(0, r.top));
      return breed * hoog > 1;
    };
    return document.body.getAttribute('data-rtg-edge-2-state') === e.stand &&
      zichtbaar(document.querySelector('.rtg-edge-top')) === e.top &&
      zichtbaar(document.querySelector('.rtg-edge-side')) === e.side &&
      zichtbaar(document.querySelector('.rtg-adaptive-bar')) === e.bottom &&
      zichtbaar(document.querySelector('.rtg-edge2-reveal')) === e.reveal;
  }, { stand, ...verwacht }, { timeout: 6000 });
}

async function zetStand(page, stand, verwacht) {
  const gezet = await page.evaluate(s => !!(window.RTGEdge2 && window.RTGEdge2.setState(s)), stand);
  assert.equal(gezet, true, 'de publieke Edge 2-statepoort weigerde ' + stand);
  await wachtOpStand(page, stand, verwacht);
}

function assertStand(m, verwacht, label) {
  assert.equal(m.top.zichtbaar, verwacht.top, label + ': zichtbaarheid bovenrand');
  assert.equal(m.side.zichtbaar, verwacht.side, label + ': zichtbaarheid zijrand');
  assert.equal(m.bottom.zichtbaar, verwacht.bottom, label + ': zichtbaarheid onderrand');
  assert.equal(m.revealAantal, 1, label + ': herstelgreep bestaat exact één keer');
  assert.equal(m.revealZichtbaar, verwacht.reveal ? 1 : 0, label + ': zichtbaarheid herstelgreep');
  assert.equal(m.revealFocusbaar, verwacht.reveal ? 1 : 0, label + ': focusbaarheid herstelgreep');
  const inert = b => b.pointer === 'none' || b.display === 'none' || b.visibility === 'hidden';
  if (!verwacht.top) assert.ok(inert(m.top), label + ': verborgen bovenrand vangt nog invoer');
  if (!verwacht.side) assert.ok(inert(m.side), label + ': verborgen zijrand vangt nog invoer');
  if (!verwacht.bottom) assert.ok(inert(m.bottom), label + ': verborgen onderrand vangt nog invoer');
  assert.equal(m.contextDicht, true, label + ': statewissel laat geen contextlade open');
  assert.equal(m.contextOpenAttr, false, label + ': statewissel laat geen open contextstatus achter');
}

function assertInsets(overzicht, compact, focus, mobiel, label) {
  if (overzicht.beeldvullend) {
    // De goedgekeurde mobiele hero begint achter de transparante kop. Hij
    // heeft geen lege spacer om terug te geven, maar zijn tekst moet vrij staan.
    assert.ok(overzicht.heroTitelTop >= overzicht.topOnder, label + ': de bovenrand bedekt de hero-titel');
    assert.equal(compact.padding.top, 0, label + ': compact voegt ruimte boven de hero toe');
  } else {
    assert.ok(overzicht.padding.top - compact.padding.top >= 30,
      label + ': compact geeft de ruimte van de bovenrand niet terug ' + JSON.stringify([overzicht.padding, compact.padding]));
  }
  // De nieuwe shell bewaart leesruimte onder de zwevende Edge in alle standen.
  // De verdwenen zijbalk mag nooit een lege strook blijven reserveren.
  for (const m of [overzicht, compact, focus]) {
    assert.ok(m.shellBottom + m.padding.bottom + m.inhoudBottom >= m.edgeInset,
      label + ': de laatste handeling mist vrije scrollruimte boven Edge ' + JSON.stringify(m));
    assert.ok(m.padding.left <= 4, label + ': de verdwenen zijrand reserveert nog ruimte');
  }
}

async function controleerContextlade(page, label, route) {
  await require('./helper').edgeActies(page);
  await page.waitForFunction(() => document.body.hasAttribute('data-rtg-edge-2-context-open') &&
    !document.querySelector('.rtg-edge-2-context').hidden);
  const open = await page.evaluate(() => {
    const panel = document.querySelector('.rtg-edge-2-context');
    return {
      expanded: document.querySelector('.rtg-edge-2-context-button').getAttribute('aria-expanded'),
      slot: !!panel.querySelector('.rtg-edge-2-context-slot [data-rtg-edge-2-contextual]'),
      handelingen: panel.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])').length
    };
  });
  assert.equal(open.expanded, 'true', label + ': contextknop meldt de open stand niet');
  assert.equal(open.slot, true, label + ': contextlade toont niet de oorspronkelijke bediening');
  assert.ok(open.handelingen > 1, label + ': contextlade heeft naast sluiten geen handeling');
  if (route.pad === '/apps/rtg.html') {
    const contrast = await page.evaluate(() => {
      const kanaal = x => (x / 255 <= .03928 ? x / 3294 : Math.pow((x / 255 + .055) / 1.055, 2.4));
      const rgb = waarde => (waarde.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const verhouding = (voor, achter) => {
        const a = rgb(voor), b = rgb(achter);
        const l = c => .2126 * kanaal(c[0]) + .7152 * kanaal(c[1]) + .0722 * kanaal(c[2]);
        const x = l(a), y = l(b);
        return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
      };
      return ['.bank .merk', '.bank a:not(.actief)', '.bank a.actief', '.bank a span', '.topbar a']
        .map(selector => {
          const el = document.querySelector('.rtg-edge-2-context-slot ' + selector);
          const vlak = el && el.closest('[data-rtg-edge-2-contextual]');
          return { selector, ratio: el && vlak ? verhouding(getComputedStyle(el).color,
            getComputedStyle(vlak).backgroundColor) : 0 };
        });
    });
    contrast.forEach(x => assert.ok(x.ratio >= 4.5,
      label + ': onleesbare Living-context ' + x.selector + ' (' + x.ratio.toFixed(2) + ':1)'));
  }
  await page.click('[data-rtg-adaptive-close]');
  await page.waitForFunction(() => !document.body.hasAttribute('data-rtg-edge-2-context-open') &&
    document.querySelector('.rtg-edge-2-context').hidden);
}

function v4PresentatieStabiel() {
  const body = document.body;
  const zichtbaar = el => !!(el && el.getClientRects().length &&
    getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden');
  // De wereld monteert Edge onder haar laadlaag; afmetingen zijn nog geen presentatiecommit.
  const wereldKlaar = !body.hasAttribute('data-rtg-world-start') || body.dataset.rtgWorldStart === 'ready';
  const klaar = wereldKlaar && getComputedStyle(body).getPropertyValue('--rtg-editorial-version').trim() === '20261016' &&
    zichtbaar(document.querySelector('body>.rtg-v4-header')) && zichtbaar(document.querySelector('.rtg-adaptive-bar'));
  if (!klaar) { window.__rtgV4EdgeStabiel = 0; return false; }
  if (!window.__rtgV4EdgeStabiel) { window.__rtgV4EdgeStabiel = performance.now(); return false; }
  return performance.now() - window.__rtgV4EdgeStabiel >= 300;
}

async function controleerV4Route(page, route, scherm) {
  const label = route.naam + ' · ' + scherm.naam;
  await page.waitForFunction(v4PresentatieStabiel, null, { timeout:15000 });
  const staat = await page.evaluate(() => {
    const zichtbaar = el => !!(el && el.getClientRects().length &&
      getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden');
    const header = document.querySelector('body>.rtg-v4-header');
    const bar = document.querySelector('.rtg-adaptive-bar');
    return {
      wereld:document.body.dataset.rtgWorld,
      versie:getComputedStyle(document.body).getPropertyValue('--rtg-editorial-version').trim(),
      headers:[...document.querySelectorAll('body>header:not(.rtg-v4-header),.wd-page>header:not(.rtg-v4-header),.rtg-edge-top')].filter(zichtbaar).length,
      header:zichtbaar(header), headerHoogte:header && header.getBoundingClientRect().height,
      bars:[...document.querySelectorAll('.rtg-adaptive-bar')].filter(zichtbaar).length,
      materiaal:bar && getComputedStyle(bar).getPropertyValue('--edge-bar-bg').trim(),
      oudeTop:zichtbaar(document.querySelector('.rtg-edge-top')),
      oudeZijde:zichtbaar(document.querySelector('.rtg-edge-side')),
      shell:document.querySelectorAll('.wd-shell').length
    };
  });
  assert.equal(staat.versie, '20261016', label + ': niet de definitieve editorial schil');
  assert.equal(staat.wereld, route.wereld, label + ': verkeerde wereldcontext');
  assert.equal(staat.header, true, label + ': uniforme header ontbreekt');
  assert.ok(Math.abs(staat.headerHoogte - (scherm.naam === 'mobiel' ? 58 : 72)) <= 2,
    label + ': header heeft de verkeerde maat');
  assert.equal(staat.headers, 0, label + ': een oude of dubbele header is zichtbaar');
  assert.equal(staat.bars, 1, label + ': er hoort precies één zichtbare Edge te zijn');
  assert.equal(staat.shell, 1, label + ': er hoort precies één appschil te zijn');
  assert.equal(staat.oudeTop, false, label + ': de oude bovenrand is zichtbaar');
  assert.equal(staat.oudeZijde, false, label + ': de oude zijrand is zichtbaar');
  assert.equal(staat.materiaal, 'rgba(10,10,9,.9)', label + ': de Edge gebruikt niet het vaste materiaal');

  await page.click('[data-rtg-adaptive-action="context"]');
  await page.waitForFunction(() => document.body.dataset.rtgAdaptiveState === 'expanded' &&
    !document.querySelector('.rtg-adaptive-sheet').hidden);
  await page.click('[data-rtg-adaptive-close]');
  await page.waitForFunction(() => document.body.dataset.rtgAdaptiveState !== 'expanded' &&
    document.querySelector('.rtg-adaptive-sheet').hidden);
}

/* Een ds-route: precies een Edge (de ds-Edge), geen Edge-chrome van de oude
   generaties, geen oude schermbalk zichtbaar, de eigen tabs in de inhoud, en
   Escape brengt een andere Edge-modus terug naar de navigatie. */
async function controleerDsRoute(page, route, scherm) {
  await page.setViewportSize(scherm.maat);
  await page.goto(route.basis + route.pad, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]', { state: 'attached', timeout: 15000 });
  const label = route.naam + ' · ' + scherm.naam;
  const m = await page.evaluate((r) => {
    const zichtbaar = (el) => { if (!el) return false; const st = getComputedStyle(el), b = el.getBoundingClientRect();
      return st.display !== 'none' && st.visibility !== 'hidden' && b.width > 0 && b.height > 0 && b.top < innerHeight && b.bottom > 0; };
    return { edges: [...document.querySelectorAll('.ds-edge')].filter(zichtbaar).length,
      oudeChrome: document.querySelectorAll('.rtg-edge-chrome,.rtg-adaptive-bar,.rtg-edge-top,.rtg-edge-side').length,
      oudZichtbaar: r.oud.filter((sel) => [...document.querySelectorAll(sel)].some(zichtbaar)),
      wereld: document.body.getAttribute('data-rtg-world'), tabs: document.querySelectorAll('#inhoud [data-tab]').length };
  }, route);
  assert.equal(m.edges, 1, label + ': er hoort precies één zichtbare Edge te zijn');
  assert.equal(m.oudeChrome, 0, label + ': een oude Edge-generatie staat naast de ds-Edge');
  assert.deepEqual(m.oudZichtbaar, [], label + ': zichtbare oude chrome');
  assert.equal(m.wereld, route.wereld, label + ': verkeerde wereld');
  if (route.tabs != null) assert.equal(m.tabs, route.tabs,
    label + ': de lokale bediening staat niet meer in de inhoud');
  await edgeUit(page); await page.locator('[data-ds-edge="rahul"]').click();
  assert.equal(await page.locator('.ds-edge__balk').getAttribute('data-ds-modus'), 'rahul');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.ds-edge__balk').getAttribute('data-ds-modus'), 'navigatie', label + ': Escape herstelt de navigatie');
  return { omgeleid: null };
}

async function controleerRoute(page, route, scherm) {
  if (route.ds) return controleerDsRoute(page, route, scherm);
  await page.setViewportSize(scherm.maat);
  await page.goto(route.basis + route.pad, { waitUntil: 'domcontentloaded' });
  const geland = new URL(await page.url());
  const verwachtPad = new URL(route.basis + route.pad).pathname;
  if (geland.pathname !== verwachtPad) return { omgeleid: geland.pathname };
  await wachtOpEdge2(page, verwachtPad);
  const naOpstart = new URL(await page.url());
  if (naOpstart.pathname !== verwachtPad) return { omgeleid: naOpstart.pathname };

  if (await page.locator('body').getAttribute('data-rtg-editorial-v4') === 'true') {
    await controleerV4Route(page, route, scherm);
    return { omgeleid:null };
  }

  const label = route.naam + ' · ' + scherm.naam;
  // Desktopwereldhomes gebruiken de horizontale Edge met mensen/widgets ernaast.
  // Andere apps behouden de zijrand; compact, focus en herstel blijven gelijk.
  const desktopHome = scherm.naam === 'desktop' &&
    await page.locator('body').getAttribute('data-rtg-desktop') !== null;
  const verwachtOverzicht = { ...scherm.overzicht, ...(desktopHome ? { side: false } : {}) };
  await zetStand(page, 'overview', { ...verwachtOverzicht, reveal: false });
  const overzicht = await page.evaluate(schermToestand, route);
  assertEenRand(overzicht, label + ' · overzicht');
  assertStand(overzicht, { ...verwachtOverzicht, reveal: false }, label + ' · overzicht');
  assert.equal(overzicht.wereld, route.wereld, label + ': verkeerde wereldkleur/context');
  // Sinds de www-pariteit (#534) heeft de Edge in elke wereld hetzelfde donkere
  // materiaal, zoals het ene menu van de www-site; de wereld zelf leeft in de
  // signatuurkleur, en die toetst test/world-palette.e2e.js per wereld.
  assert.equal(overzicht.bottom.materiaal.toLowerCase(), '#11100e',
    label + ': de adaptieve Edge draagt niet het ene www-materiaal');
  assert.equal(overzicht.randHerstel, 2, label + ': boven- en onderrand missen hun herstelzone');
  assert.equal(overzicht.randHerstelZichtbaar, 0, label + ': herstelzones zijn buiten compact zichtbaar');
  assertContext(overzicht, route, label);
  if (scherm.naam === 'desktop') await controleerContextlade(page, label, route);

  await zetStand(page, 'compact', { top: false, side: false, bottom: true, reveal: false });
  const compact = await page.evaluate(schermToestand, route);
  assertEenRand(compact, label + ' · compact');
  assertStand(compact, { top: false, side: false, bottom: true, reveal: false }, label + ' · compact');
  assert.equal(compact.randHerstelZichtbaar, 1,
    label + ': alleen de bovenrandgreep hoort naast de vaste adaptieve Edge raakbaar te zijn');
  assert.deepEqual(compact.oudZichtbaar, [], label + ' · compact: oude chrome keert terug');

  await page.click('.rtg-edge-2-edge-reveal--top');
  await wachtOpStand(page, 'overview', { ...verwachtOverzicht, reveal: false });
  await zetStand(page, 'compact', { top: false, side: false, bottom: true, reveal: false });

  await zetStand(page, 'focus', { top: false, side: false, bottom: true, reveal: true });
  const focus = await page.evaluate(schermToestand, route);
  assertEenRand(focus, label + ' · focus');
  assertStand(focus, { top: false, side: false, bottom: true, reveal: true }, label + ' · focus');
  assert.deepEqual(focus.oudZichtbaar, [], label + ' · focus: oude chrome keert terug');
  assertInsets(overzicht, compact, focus, scherm.naam === 'mobiel' || desktopHome, label);

  /* Beide beloofde uitwegen uit focus zijn echte invoerwegen. Na elke weg is
     dezelfde Edge hersteld; er wordt dus geen tweede casco opgebouwd. */
  await page.click('.rtg-edge2-reveal');
  await wachtOpStand(page, 'overview', { ...verwachtOverzicht, reveal: false });
  let hersteld = await page.evaluate(schermToestand, route);
  assertEenRand(hersteld, label + ' · herstelklik');
  assertStand(hersteld, { ...verwachtOverzicht, reveal: false }, label + ' · herstelklik');

  await zetStand(page, 'focus', { top: false, side: false, bottom: true, reveal: true });
  await page.keyboard.press('Escape');
  await wachtOpStand(page, 'overview', { ...verwachtOverzicht, reveal: false });
  hersteld = await page.evaluate(schermToestand, route);
  assertEenRand(hersteld, label + ' · Escape');
  assertStand(hersteld, { ...verwachtOverzicht, reveal: false }, label + ' · Escape');
  return { omgeleid: null };
}

function ingebeddeToestand(route) {
  const frame = document.getElementById('rtg-edge-2-proefframe');
  const d = frame && frame.contentDocument, w = frame && frame.contentWindow;
  if (!d || !d.body || !w) return null;
  const zichtbaar = (el) => {
    if (!el) return false;
    const stijl = w.getComputedStyle(el), r = el.getBoundingClientRect();
    return stijl.display !== 'none' && stijl.visibility !== 'hidden' && Number(stijl.opacity) !== 0 &&
      r.right > 0 && r.bottom > 0 && r.left < w.innerWidth && r.top < w.innerHeight && r.width > 0 && r.height > 0;
  };
  const oudZichtbaar = [];
  route.oud.forEach(selector => d.querySelectorAll(selector).forEach(el => {
    if (zichtbaar(el)) oudZichtbaar.push(selector + ' <' + el.tagName.toLowerCase() + '>');
  }));
  return {
    geladen: frame.getAttribute('data-geladen'),
    pad: w.location.pathname,
    embed: d.body.classList.contains('rtg-edge-embed'),
    host: d.body.classList.contains('rtg-edge-host'),
    ready: d.body.hasAttribute('data-rtg-edge-ready'),
    rendered: d.body.hasAttribute('data-rtg-edge-2-rendered'),
    roots: d.querySelectorAll('.rtg-edge-chrome').length,
    top: d.querySelectorAll('.rtg-edge-top').length,
    side: d.querySelectorAll('.rtg-edge-side').length,
    bottom: d.querySelectorAll('.rtg-edge-bottom').length,
    vandaag: d.querySelectorAll('#rtg-vandaag-luxe').length,
    context: d.querySelectorAll('.rtg-edge-2-context,[data-rtg-edge-2-contextual]').length,
    oudZichtbaar,
    buitensteRoots: document.querySelectorAll('.rtg-edge-chrome').length
  };
}

test('Edge 2: acht routes hebben één adaptieve rand en embeds nooit een tweede',
  { skip: geenBrowser(pw) }, async (t) => {
  const { child, base } = await startServer({ env: { SMTP_URL: '' } });
  let browser;
  try {
    browser = await startBrowser(pw);
    const context = await browser.newContext();
    await context.addInitScript(() => {
      try {
        localStorage.removeItem('rtg.edge2.state.v1');
        localStorage.setItem('rtg_cookieinfo_v1', '1');
      } catch (e) {}
    });

    for (const routeVanTabel of ROUTES) {
      const route = { ...routeVanTabel, basis: base };
      for (const scherm of SCHERMEN) {
        await t.test(route.naam + ' · ' + scherm.naam, async (st) => {
          const page = await context.newPage();
          try {
            if (route.ds) {
              await page.setViewportSize(scherm.maat);
              await page.goto(base + route.pad, { waitUntil: 'domcontentloaded' });
              await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]', { state: 'attached' });
              const m = await page.evaluate((r) => ({
                ds: document.querySelectorAll('.ds-edge').length, balken: document.querySelectorAll('.ds-edge__balk').length,
                oud: document.querySelectorAll('.rtg-edge-chrome, .rtg-adaptive-bar, .rtg-edge-top, .rtg-edge-side').length,
                oudZichtbaar: r.oud.filter((sel) => [...document.querySelectorAll(sel)].some((el) => !el.matches('.ds-kop') && el.getClientRects().length)), // de kop van het Design System is de nieuwe kop, geen oude chrome
                wereld: document.body.getAttribute('data-rtg-world')
              }), route);
              assert.deepEqual([m.ds, m.balken, m.oud], [1, 1, 0], route.naam + ': precies één rand, die van het Design System');
              assert.deepEqual(m.oudZichtbaar, [], route.naam + ': oude chrome zichtbaar');
              assert.equal(m.wereld, route.wereld);
              // Deze bedieningen zijn naar DS-inhoud gemigreerd, niet verdwenen.
              for (const selector of route.lokaal || []) {
                const local = await page.locator(selector).evaluateAll(nodes => nodes.map(n => ({
                  inEdge: !!n.closest('.ds-edge'), positie: getComputedStyle(n).position,
                  handelingen: n.querySelectorAll('button,a[href]').length
                })));
                assert.equal(local.length, 1, selector + ': precies één lokale bediening');
                assert.equal(local[0].inEdge, false, selector + ': blijft in de inhoud');
                assert.notEqual(local[0].positie, 'fixed', selector + ': geen tweede vaste rand');
                assert.ok(local[0].handelingen > 0, selector + ': bediening behouden');
              }
              return;
            }
            const uit = await controleerRoute(page, route, scherm);
            if (uit.omgeleid) st.skip('auth-afhankelijke route leidde naar ' + uit.omgeleid + '; geen contract omzeild');
          } finally { await page.close(); }
        });
      }
    }

    await t.test('V4-readiness weigert een gemonteerde kop onder de echte wereldlaadlaag', async () => {
      const page = await context.newPage();
      try {
        await page.setViewportSize({ width: 390, height: 844 });
        // Een lege nieuwe pagina heeft een opaque origin: CORP same-origin blokkeert
        // daar onze echte CSS/JS. Neem eerst dezelfde origin zonder app-runtime.
        await page.goto(base + '/api/health', { waitUntil: 'domcontentloaded' });
        // De bestaande stijlen/runtime, met één nog niet gecommitteerde presentatiebron.
        // Geen eigen visibilityregel of timer die de race kunstmatig nabootst.
        await page.setContent(`<!doctype html><html><head>
          <link rel="stylesheet" href="${base}/shared/rtg-editorial-v4.css">
          <link rel="stylesheet" href="${base}/shared/rtg-world-start.css">
          <script src="${base}/shared/rtg-world-start.js" defer></script>
          </head><body data-rtg-editorial-v4="true" data-rtg-world-start="loading"
            data-rtg-layout="standard" data-rtg-desktop-state="loading" aria-busy="true"
            data-rtg-edge-2-rendered="true" data-rtg-world-dashboard-ready="true">
          <div class="rtg-world-start">LivingOS wordt klaargezet…</div>
          <header class="rtg-v4-header">RTG</header><div class="rtg-adaptive-bar">Edge</div>
          </body></html>`, { waitUntil: 'domcontentloaded' });
        // De meting vraagt de echte schilstijlen, niet alle subverzoeken van de pagina.
        await page.waitForFunction(() => [...document.querySelectorAll('link[rel="stylesheet"]')].every(link => !!link.sheet) &&
          getComputedStyle(document.body).getPropertyValue('--rtg-editorial-version').trim() === '20261016');
        const laden = await page.evaluate(() => {
          const header = document.querySelector('body>.rtg-v4-header'), bar = document.querySelector('.rtg-adaptive-bar');
          window.__rtgV4EdgeStabiel = performance.now() - 1000;
          const oudKlaar = getComputedStyle(document.body).getPropertyValue('--rtg-editorial-version').trim() === '20261016' &&
            header && header.getClientRects().length && getComputedStyle(header).display !== 'none' &&
            bar && bar.getClientRects().length && getComputedStyle(bar).display !== 'none';
          return { wereld: document.body.dataset.rtgWorldStart, hoogte: header.getBoundingClientRect().height,
            versie: getComputedStyle(document.body).getPropertyValue('--rtg-editorial-version').trim(),
            header: getComputedStyle(header).visibility, bar: getComputedStyle(bar).visibility,
            oudStabiel: !!oudKlaar && performance.now() - window.__rtgV4EdgeStabiel >= 300 };
        });
        assert.equal(laden.versie, '20261016', 'de echte schilstijl is geladen vanaf dezelfde origin');
        assert.equal(laden.wereld, 'loading');
        assert.ok(laden.hoogte > 0, 'de kop is gemonteerd en heeft echte afmetingen');
        assert.equal(laden.header, 'hidden');
        assert.equal(laden.bar, 'hidden');
        assert.equal(laden.oudStabiel, true, 'de oude predicate zag verborgen montage ten onrechte als gereed');
        assert.equal(await page.evaluate(v4PresentatieStabiel), false, 'een laadfase is geen zichtbare schil');
        assert.equal(await page.evaluate(() => window.__rtgV4EdgeStabiel), 0, 'verborgen tijd telt niet als stabiliteit');
        await page.evaluate(() => { document.body.dataset.rtgDesktopState = 'ready'; });
        await page.waitForFunction(v4PresentatieStabiel, null, { timeout:15000 });
        assert.equal(await page.locator('body').getAttribute('data-rtg-world-start'), 'ready');
        assert.equal(await page.locator('.rtg-v4-header').isVisible(), true);
        assert.equal(await page.locator('.rtg-adaptive-bar').isVisible(), true);
      } finally { await page.close(); }
    });

    await t.test('dezelfde acht routes als echt iframe', async (st) => {
      const page = await context.newPage();
      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(base + '/apps/rtg.html', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]', { state: 'attached' });
        assert.equal(await page.locator('.ds-edge').count(), 1);
        // V4 houdt de oude boven- en zijrand permanent verborgen. Een oudere
        // schil gebruikt hier nog de expliciete overview-stand.
        if (!await page.locator('html[data-ds]').count() && await page.locator('body').getAttribute('data-rtg-editorial-v4') !== 'true') {
          await zetStand(page, 'overview', { top: true, side: false, bottom: true, reveal: false });
        }
        await page.evaluate(() => {
          const frame = document.createElement('iframe');
          frame.id = 'rtg-edge-2-proefframe';
          frame.title = 'Ingebedde Edge 2-proef';
          frame.style.cssText = 'position:fixed;inset:80px 80px 80px 100px;width:720px;height:560px;border:0;z-index:1';
          document.body.appendChild(frame);
        });

        for (const routeVanTabel of ROUTES) {
          const route = { ...routeVanTabel, basis: base };
          await st.test(route.naam, async (routeTest) => {
            await page.evaluate(pad => {
              const frame = document.getElementById('rtg-edge-2-proefframe');
              frame.removeAttribute('data-geladen');
              frame.onload = () => frame.setAttribute('data-geladen', pad);
              frame.src = pad;
            }, route.pad);
            await page.waitForFunction(pad => {
              const frame = document.getElementById('rtg-edge-2-proefframe');
              try {
                return frame.getAttribute('data-geladen') === pad && frame.contentDocument &&
                  frame.contentDocument.readyState === 'complete' && frame.contentDocument.body;
              } catch (e) { return false; }
            }, route.pad, { timeout: 15000 });
            if (route.ds) {
              /* Ook een ds-scherm brengt in een kader geen tweede Edge mee. */
              const k = await page.evaluate(() => {
                const f = document.getElementById('rtg-edge-2-proefframe'), d = f.contentDocument, w = f.contentWindow;
                const zichtbaar = (el) => !!(el && w.getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
                return { edges: [...d.querySelectorAll('.ds-edge')].filter(zichtbaar).length, oud: d.querySelectorAll('.rtg-edge-chrome').length,
                  buitensteRoots: document.querySelectorAll('.ds-edge').length };
              });
              assert.deepEqual(k, { edges: 0, oud: 0, buitensteRoots: 1 }, route.naam + ': iframe bouwt een geneste Edge');
              return;
            }
            const m = await page.evaluate(ingebeddeToestand, route);
            const verwachtPad = new URL(base + route.pad).pathname;
            if (m.pad !== verwachtPad) {
              routeTest.skip('auth-afhankelijke iframe-route leidde naar ' + m.pad + '; geen contract omzeild');
              return;
            }
            if (route.ds) {
              const ds = await page.evaluate(() => {
                const d = document.getElementById('rtg-edge-2-proefframe').contentDocument;
                return { ingebed: d.documentElement.classList.contains('ds-ingebed'), randen: d.querySelectorAll('.ds-edge').length };
              });
              assert.deepEqual(ds, { ingebed: true, randen: 0 }, route.naam + ': ingebed bouwt de ds-schil geen tweede Edge (en de kop valt weg)');
              assert.deepEqual([m.roots, m.top, m.side, m.bottom], [0, 0, 0, 0], route.naam + ': iframe bouwt geneste Edge-chrome');
              assert.deepEqual(m.oudZichtbaar, [], route.naam + ': iframe toont nog oude vaste chrome:\n' + m.oudZichtbaar.join('\n'));
              assert.equal(m.buitensteRoots, 1, route.naam + ': de buitenste Edge is tijdens embed vervangen of verdubbeld');
              return;
            }
            assert.equal(m.embed, true, route.naam + ': iframe is niet als embed gemarkeerd');
            assert.equal(m.host, false, route.naam + ': iframe reserveert nog ruimte voor eigen Edge');
            assert.equal(m.ready, false, route.naam + ': basis-Edge committeert binnen een iframe');
            assert.equal(m.rendered, false, route.naam + ': Edge 2 committeert binnen een iframe');
            assert.deepEqual([m.roots, m.top, m.side, m.bottom], [0, 0, 0, 0],
              route.naam + ': iframe bouwt geneste Edge-chrome');
            assert.equal(m.context, 0, route.naam + ': iframe verhuist lokale bediening naar een niet-bestaande Edge');
            assert.equal(m.vandaag, 0, route.naam + ': iframe bouwt een tweede Vandaag-presentatie');
            assert.deepEqual(m.oudZichtbaar, [],
              route.naam + ': iframe toont nog oude vaste chrome:\n' + m.oudZichtbaar.join('\n'));
            assert.equal(m.buitensteRoots, 1, route.naam + ': de buitenste Edge is tijdens embed vervangen of verdubbeld');
          });
        }
      } finally { await page.close(); }
    });
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});

/* EEN KEUZE VAN DE MENS OVERLEEFT EEN HASHWISSEL IN WORK (EDGE.md, ronde 2).
   command-entry.js schreef bij elke wissel de stand en de automatiek op body,
   en Edge 2 las dat als een nieuwe start: wie Compact had gekozen, stond na
   #people weer op automatisch, en de opslag zei 'auto'. Nu gaat een wissel
   langs RTGEdge2.setState als automatiek, en die wijkt voor een keuze van de
   mens. Drie gevallen, elk in een eigen browsercontext zodat de opslag schoon
   begint: een keuze in de sessie, geen keuze (dan geeft een wissel overview
   zoals voorheen), en een keuze die bij het laden al bewaard was -- dat het
   laden die laat staan was vermoed en wordt hier gemeten.

   Let op het verkeerde experiment: de automatiek wijkt ook voor een mens die
   met de rand BEZIG is (isBusy: een aanwijzer boven de rand, focus erin, een
   open paneel), en de muis van de proef staat na een klik of op (0,0) precies
   daar. Dan zou 'de keuze blijft staan' groen zijn omdat de poort weigerde en
   niet omdat de keuze won. Vóór elke wissel gaat de aanwijzer daarom naar de
   inhoud, en de proef eist dat de rand dan NIET bezig is.

   DE MUTATIES, elk nagetrokken: zet de attribuutregels terug in het pad van de
   wissel (de opslag wordt 'auto' en de stand overview), en laat `source` weg
   bij setState (de wissel is dan zelf een keuze en de opslag zegt 'overview'). */
const WERK_VOORKEUR = 'rtg.edge2.state.v1:/apps/werk.html';

async function werkStand(page) {
  return page.evaluate(sleutel => ({
    stand: document.body.getAttribute('data-rtg-edge-2-state'),
    auto: document.body.getAttribute('data-rtg-edge-2-auto'),
    opslag: localStorage.getItem(sleutel),
    kop: document.body.getAttribute('data-rtg-vandaag-surface-title'),
    bezig: window.RTGEdge2Context.isBusy(document, false)
  }), WERK_VOORKEUR);
}

/* Edge 2 stemt af via een MutationObserver en een setTimeout(0). Er wordt dus
   niet op stilte gewacht maar op de wissel zelf, en daarna op drie macrotaken en
   een frame: dan heeft elke reactie op de wissel plaatsgevonden. */
async function werkWissel(page, hash) {
  await page.mouse.move(720, 450);
  assert.equal((await werkStand(page)).bezig, false,
    'de rand is bezig vóór de wissel; dan meet de proef de weigering en niet de keuze');
  await page.evaluate(async h => {
    await new Promise(klaar => {
      addEventListener('hashchange', () => klaar(), { once: true });
      location.hash = h;
    });
    for (let i = 0; i < 3; i++) await new Promise(r => setTimeout(r, 30));
    await new Promise(r => requestAnimationFrame(() => r()));
  }, hash);
  return werkStand(page);
}

async function openWerk(browser, base, bewaard) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(([sleutel, stand]) => {
    try {
      localStorage.setItem('rtg_cookieinfo_v1', '1');
      if (stand) localStorage.setItem(sleutel, stand);
    } catch (e) {}
  }, [WERK_VOORKEUR, bewaard || null]);
  const page = await context.newPage();
  // Uitsluitend deze drie legacy-regressies krijgen een expliciete presentatiefixture.
  // De acht actuele productroutes hierboven blijven ongewijzigd vanaf de server komen.
  // De echte command-entry en gedeelde legacy-eigenaren worden hier uitgevoerd;
  // geen gekopieerde setState, voorkeur of hashreactie.
  await page.route('**/apps/werk.html', async route => {
    const fs = require('node:fs'), path = require('node:path');
    let html = fs.readFileSync(path.join(__dirname, '../public/apps/werk.html'), 'utf8');
    html = html.replace('data-ds="1"', '').replace('class="ds-scherm ds-werktafel"', '')
      .replace('<script src="/ds/shell.js" defer></script>', '')
      .replace('<link href="/ds/rtg-ds.css" rel="stylesheet">',
        ['rtg-uniform','rtg-ui','rtg-materiaal','rtg-ontwerp','zaakscherm','dagkleur',
          'ios','werk-command','workos-premium','rtg-vandaag-luxe']
          .map(n => '<link href="/shared/' + n + '.css" rel="stylesheet">').join(''))
      .replace('</head>', '<script src="/shared/rtg-vandaag-luxe.js" defer></script></head>');
    await route.fulfill({ status: 200, contentType: 'text/html', body: html });
  });
  await page.goto(base + '/apps/werk.html#projecten', { waitUntil: 'domcontentloaded' });
  if (new URL(page.url()).pathname !== '/apps/werk.html') return { context, page, omgeleid: new URL(page.url()).pathname };
  await wachtOpEdge2(page, '/apps/werk.html');
  return { context, page, omgeleid: null };
}

test('Legacy-presentatiefixture: een Edge 2-keuze overleeft de echte Work-hashwissel',
  { skip: geenBrowser(pw) }, async (t) => {
  const { child, base } = await startServer({ env: { SMTP_URL: '' } });
  let browser;
  try {
    browser = await startBrowser(pw);

    await t.test('Compact gekozen in de sessie, dan #people', async (st) => {
      const { context, page, omgeleid } = await openWerk(browser, base);
      try {
        if (omgeleid) { st.skip('werk.html leidde naar ' + omgeleid + '; geen contract omzeild'); return; }
        const begin = await werkStand(page);
        assert.equal(begin.stand, 'overview', 'zonder keuze begint Work in overview');
        assert.equal(begin.opslag, null, 'de proef begint zonder bewaarde keuze');
        const gekozen = await page.evaluate(() => window.RTGEdge2.setState('compact'));
        assert.equal(gekozen, true, 'de menselijke Compact-keuze werd geweigerd');
        await page.waitForFunction(() => document.body.getAttribute('data-rtg-edge-2-state') === 'compact');
        assert.equal((await werkStand(page)).opslag, 'compact', 'de keuze is als keuze bewaard');

        const na = await werkWissel(page, 'people');
        assert.equal(na.kop, null, 'de wissel is niet verwerkt: de projectenkop staat er nog');
        assert.equal(na.opslag, 'compact', 'de hashwissel overschreef de bewaarde keuze');
        assert.equal(na.stand, 'compact', 'de hashwissel zette de gekozen stand terug');

        const terug = await werkWissel(page, 'projecten');
        assert.equal(terug.kop, 'Projecten en taken', 'de terugwissel is niet verwerkt');
        assert.deepEqual([terug.stand, terug.opslag], ['compact', 'compact'], 'de terugwissel overschreef de keuze');
      } finally { await context.close(); }
    });

    await t.test('geen keuze: een wissel geeft overview zoals voorheen', async (st) => {
      const { context, page, omgeleid } = await openWerk(browser, base);
      try {
        if (omgeleid) { st.skip('werk.html leidde naar ' + omgeleid + '; geen contract omzeild'); return; }
        const gezet = await page.evaluate(() => window.RTGEdge2.setState('compact', { source: 'auto' }));
        assert.equal(gezet, true, 'de automatiek mocht Work niet op compact zetten');
        await page.waitForFunction(() => document.body.getAttribute('data-rtg-edge-2-state') === 'compact');
        const na = await werkWissel(page, 'people');
        assert.equal(na.kop, null, 'de wissel is niet verwerkt');
        assert.equal(na.stand, 'overview', 'zonder keuze hoort een wissel het overzicht te geven');
        assert.equal(na.auto, 'true', 'zonder keuze blijft de automatiek aan');
        assert.equal(na.opslag, null, 'een wissel is geen keuze en bewaart niets');
      } finally { await context.close(); }
    });

    await t.test('een bij het laden bewaarde Compact blijft staan, ook na een wissel', async (st) => {
      const { context, page, omgeleid } = await openWerk(browser, base, 'compact');
      try {
        if (omgeleid) { st.skip('werk.html leidde naar ' + omgeleid + '; geen contract omzeild'); return; }
        const begin = await werkStand(page);
        assert.deepEqual([begin.stand, begin.opslag], ['compact', 'compact'],
          'het laden van #projecten overschreef de bewaarde keuze');
        const na = await werkWissel(page, 'people');
        assert.equal(na.kop, null, 'de wissel is niet verwerkt');
        assert.deepEqual([na.stand, na.opslag], ['compact', 'compact'], 'de wissel overschreef de bewaarde keuze');
      } finally { await context.close(); }
    });
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});
