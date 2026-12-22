'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { browserOpties, geenBrowser, laadPlaywright, startServer, stop, pasAppAdres, wachtOpRust } = require('./helper');
const edgeCore = require('../public/shared/rtg-adaptive-edge-core.js');
const pw = laadPlaywright();

test('een wachtende contextverversing behoudt Rahul-invoer tot de echte Enter-submit',
  { skip: geenBrowser(pw) }, async () => {
  const browser = await pw.chromium.launch(browserOpties(pw));
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="rtgCommand"><form class="cmd-vraagvorm"><input></form></div><section id="sheet"></section>');
    await page.addScriptTag({ path: require('node:path').join(__dirname, '../public/shared/rtg-adaptive-edge-controls.js') });
    await page.addScriptTag({ path: require('node:path').join(__dirname, '../public/shared/rtg-adaptive-edge-services.js') });
    const queued = await page.evaluate(() => {
      const frames = []; let refresh;
      window.__vragen = [];
      document.querySelector('.cmd-vraagvorm').addEventListener('submit', event => {
        event.preventDefault(); window.__vragen.push(event.target.querySelector('input').value);
      });
      window.RTGAdaptiveEdgeInput = { reflect() {} };
      window.RTGAdaptief = { context: () => ({ acties: [] }), voorNu: () => [], opContext(fn) { refresh = fn; } };
      const rt = { doc: document, win: { requestAnimationFrame(fn) { frames.push(fn); return frames.length; }, cancelAnimationFrame() {} },
        sheet: document.getElementById('sheet'), host: document.getElementById('sheet'), model: { state: 'expanded', deck: 'rahul' } };
      window.RTGAdaptiveEdge = { setState(state) { rt.model.state = state; } };
      window.RTGAdaptiveEdgeControls.start(rt);
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = fn => { frames.push(fn); return frames.length; };
      refresh(); // Alleen deze ene frame wordt tot na het invullen vastgehouden.
      window.requestAnimationFrame = raf;
      window.__flushContextFrame = () => frames.shift()();
      window.__stopControls = () => rt.controlsStop();
      return { frames: frames.length, active: document.activeElement.tagName, state: rt.model.state };
    });
    assert.equal(queued.frames, 1, JSON.stringify(queued));
    const question = page.getByRole('textbox', { name: 'Vraag Rahul', exact: true });
    await question.fill('open videobellen');
    await page.evaluate(() => window.__flushContextFrame());
    assert.equal(await question.inputValue(), 'open videobellen', 'de geplande frame verliest geen ingetypte opdracht');
    await question.press('Enter');
    assert.deepEqual(await page.evaluate(() => window.__vragen), ['open videobellen']);
    await page.evaluate(() => window.__stopControls());
  } finally { await browser.close(); }
});

const SCHERMEN = [
  ['/apps/foundation/os-publiek.html', 'foundation', { width: 390, height: 844 }],
  ['/apps/foundation/os-publiek.html', 'foundation', { width: 1366, height: 900 }]
];

test('LivingOS Home keert vanuit de routevergelijker en een app terug naar de vernieuwde momentenfeed',
  { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '' } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext();
    await context.addInitScript(() => localStorage.setItem('rtg_cookieinfo_v1', '1'));
    const page = await context.newPage();
    for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
      /* Notities gebruikt na de Daily-migratie bewust de DS Edge met de
         algemene schil-Home. Deze proef gaat over de Adaptive Edge en gebruikt
         daarom een bestaande LivingOS-app die die presentatie nog werkelijk
         draagt. */
      for (const source of ['/apps/living-os.html?view=worlds', '/apps/leven.html']) {
        await page.goto(base + source, { waitUntil: 'domcontentloaded' });
        await wacht(page, new URL(page.url()).pathname, source + ' op ' + width);
        await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="home"]').click();
        await page.waitForLoadState('domcontentloaded');
        assert.equal(new URL(page.url()).pathname, '/apps/wereld.html', source + ' op ' + width);
        await wacht(page, '/apps/wereld.html', 'LivingOS Home op ' + width);
        if (width >= 1000) {
          await page.waitForSelector('.wp-scene');
          await page.locator('.wp-story a').click();
          await page.waitForSelector('.wp-domain[open] #feed');
        } else {
          await page.waitForSelector('.wd-home #feed');
          assert.equal(await page.locator('.wp-domain').isVisible(), false, 'de feed staat direct op mobiel');
        }
        assert.equal(await page.locator('#feed').count(), 1, 'de vernieuwde momentenfeed staat er');
        assert.equal(await page.locator('.lo-rail').count(), 0, 'geen routevergelijker als home');
        assert.equal((await meet(page)).bars, 1);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
        assert.equal(await page.locator('.rtg-edge-mark').getAttribute('href'), '/apps/wereld.html');
      }
    }
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});

test('het RTG-beeldmerk blijft intact bij een eerder opgeslagen foutieve Engelse vertaling',
  { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '' } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => {
      localStorage.setItem('rtg_cookieinfo_v1', '1');
      localStorage.setItem('rtg_lang', 'en');
      localStorage.setItem('rtg_tr_v2_en', JSON.stringify({
        RTG: 'RTG (No Translation Needed)', 'Rahul Travel Group': 'A wrong brand name'
      }));
    });
    const page = await context.newPage();
    for (const pad of ['/apps/living-os.html', '/apps/wereld.html']) {
      await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
      await wacht(page, pad);
      await page.waitForFunction(() => !!window.RTGi18n);
      await page.evaluate(() => window.RTGi18n.set('en'));
      await page.waitForFunction(() => document.querySelector('.rtg-adaptive-bar [data-rtg-adaptive-action="worlds"] small')?.textContent === 'Worlds');
      assert.equal(await page.locator('.rtg-edge-mark-short').textContent(), 'RTG');
      assert.equal(await page.locator('.rtg-edge-mark-lockup strong').textContent(), 'Rahul Travel Group');
    }
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});

async function wacht(page, pad, context = pad) {
  try { await page.waitForFunction(verwacht => location.pathname !== verwacht || document.body &&
    document.body.dataset.rtgAdaptiveReady === 'true' && window.RTGAdaptiveEdge && (() => {
      const bar = document.querySelector('.rtg-adaptive-bar');
      if (!bar) return false;
      const r = bar.getBoundingClientRect(), s = getComputedStyle(bar);
      return r.width >= 44 && r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight &&
        s.display !== 'none' && s.visibility === 'visible' && Number(s.opacity) > 0 &&
        s.pointerEvents !== 'none' && bar.getAttribute('aria-hidden') !== 'true';
    })(), pad, { timeout: 60000 }); }
  catch (error) {
    const state = await page.evaluate(() => {
      const bar = document.querySelector('.rtg-adaptive-bar'), rect = bar && bar.getBoundingClientRect();
      const style = bar && getComputedStyle(bar);
      return { path: location.pathname, ready: document.body && document.body.dataset.rtgAdaptiveReady,
        edge: !!window.RTGAdaptiveEdge, state: document.body && document.body.dataset.rtgAdaptiveState,
        rect: rect && { width: rect.width, height: rect.height, top: rect.top, bottom: rect.bottom },
        display: style && style.display, visibility: style && style.visibility,
        opacity: style && style.opacity, pointerEvents: style && style.pointerEvents };
    }).catch(() => null);
    throw new Error(error.message + '\nEdge-gereedheidscontext ' + context + ': ' + JSON.stringify(state), { cause: error });
  }
}

async function meet(page) {
  return page.evaluate(() => {
    const zichtbaar = el => {
      if (!el) return false;
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0 &&
        r.width > 1 && r.height > 1 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
    };
    const host = document.querySelector('.rtg-adaptive-edge');
    const bar = document.querySelector('.rtg-adaptive-bar');
    const lippen = bar.querySelector('.rtg-adaptive-lips');
    const br = bar.getBoundingClientRect(), lr = lippen.getBoundingClientRect();
    return {
      ready: document.body.dataset.rtgAdaptiveReady,
      wereld: document.body.dataset.rtgWorld,
      hosts: document.querySelectorAll('.rtg-adaptive-edge').length,
      bars: [...document.querySelectorAll('.rtg-adaptive-bar')].filter(zichtbaar).length,
      oudeBalkZichtbaar: zichtbaar(document.querySelector('.rtg-edge-bottom')),
      binnen: br.left >= 0 && br.right <= innerWidth && br.bottom <= innerHeight,
      barBreedte: br.width,
      midden: Math.abs((br.left + br.width / 2) - (lr.left + lr.width / 2)),
      lipBreedte: lr.width,
      richting: getComputedStyle(bar.querySelector('button')).flexDirection,
      aiKopieZichtbaar: zichtbaar(bar.querySelector('[data-rtg-adaptive-action="ai"] .rtg-adaptive-item-copy')),
      knoppen: [...bar.querySelectorAll('button')].map(el => {
        const r = el.getBoundingClientRect(), s = getComputedStyle(el), small = el.querySelector('small');
        return { width: r.width, height: r.height, color: s.color,
          labelWeight: small ? Number(getComputedStyle(small).fontWeight) : 0 };
      }),
      state: host.dataset.rtgAdaptiveState,
      deck: host.dataset.rtgAdaptiveDeck
    };
  });
}

test('Adaptive Edge is één tastbare RTG-laag op mobiel en desktop',
  { skip: geenBrowser(pw) }, async (t) => {
  const { child, base } = await startServer({ env: { SMTP_URL: '' } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext();
    await context.route('**/api/onboarding/status', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ klaar: true }) }));
    await context.addInitScript(() => {
      try {
        localStorage.setItem('rtg_cookieinfo_v1', '1');
      } catch (e) {}
    });
    for (const [pad, wereld, maat] of SCHERMEN) {
      await t.test(wereld + ' ' + maat.width, async st => {
        const page = await context.newPage();
        try {
          await page.setViewportSize(maat);
          await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
          if (new URL(page.url()).pathname !== pad) { st.skip('route vraagt toegang'); return; }
          await wacht(page, pad);
          const m = await meet(page);
          assert.equal(m.ready, 'true');
          assert.equal(m.wereld, wereld);
          assert.equal(m.hosts, 1);
          assert.equal(m.bars, 1);
          assert.equal(m.oudeBalkZichtbaar, false);
          assert.equal(m.binnen, true);
          assert.ok(m.midden <= 1, 'lippen staan ' + m.midden + 'px uit het midden');
          assert.ok(m.lipBreedte >= 32, 'lippen zijn te klein: ' + m.lipBreedte);
          assert.ok(m.barBreedte <= 721, 'Edge wijkt af van de vaste marketingmaat: ' + m.barBreedte);
          assert.equal(m.richting, 'column');
          assert.equal(m.aiKopieZichtbaar, false);
          assert.equal(m.knoppen.length, 5);
          m.knoppen.forEach(k => {
            assert.ok(k.width >= 43.5 && k.height >= 43.5, 'raakvlak is ' + k.width + 'x' + k.height);
            assert.ok(k.labelWeight >= 500, 'label is te licht: ' + k.labelWeight);
          });
          await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="menu"]').click();
          await page.waitForSelector('.rtg-edge-index[aria-hidden="false"]');
          await page.keyboard.press('Escape');
          await page.waitForSelector('.rtg-edge-index[aria-hidden="false"]', { state: 'hidden' });
          await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="ai"]').click();
          await page.waitForFunction(() => document.querySelector('.rtg-adaptive-edge').dataset.rtgAdaptiveState === 'expanded');
          assert.equal(await page.locator('.rtg-adaptive-modes button').count(), 5,
            'het Edge-scherm mist een van zijn vijf vaste ingangen');
          assert.equal(await page.locator('.rtg-adaptive-sheet').isVisible(), true,
            'de mond opent niet het scherm van dezelfde Edge');
          await page.locator('.rtg-adaptive-modes [data-rtg-adaptive-mode="connect"]').click();
          assert.equal(await page.locator('.rtg-adaptive-service').getByRole('button', { name: /Open berichten/ }).count(), 1,
            'Connect heeft geen werkende weg naar de echte berichten-app');
          await page.locator('.rtg-adaptive-modes [data-rtg-adaptive-mode="media"]').click();
          assert.equal(await page.locator('.rtg-adaptive-service').getByRole('button', { name: /Open RTG Media/ }).count(), 1,
            'Media heeft geen werkende weg naar de echte media-app');
          await page.locator('.rtg-adaptive-modes [data-rtg-adaptive-mode="account"]').click();
          assert.equal(await page.locator('.rtg-adaptive-service').getByRole('button', { name: /Open uw account/ }).count(), 1,
            'Account heeft geen werkende weg naar de echte accountomgeving');
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => document.querySelector('.rtg-adaptive-edge').dataset.rtgAdaptiveState === 'dock');
          if (maat.width === 390) {
            const veeg = async (dx, dy) => page.evaluate(([x, y]) => {
              const bar = document.querySelector('.rtg-adaptive-bar'), r = bar.getBoundingClientRect();
              const maak = (type, cx, cy) => bar.dispatchEvent(new PointerEvent(type, {
                bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', button: 0,
                clientX: cx, clientY: cy
              }));
              const sx = r.left + r.width / 2, sy = r.top + r.height / 2;
              maak('pointerdown', sx, sy); maak('pointermove', sx + x, sy + y); maak('pointerup', sx + x, sy + y);
            }, [dx, dy]);
            const huidigDeck = await page.locator('.rtg-adaptive-edge').getAttribute('data-rtg-adaptive-deck');
            const volgendDeck = edgeCore.nextDeck(huidigDeck, 1);
            await veeg(-120, 0);
            await page.waitForFunction(verwacht => document.querySelector('.rtg-adaptive-edge').dataset.rtgAdaptiveDeck === verwacht, volgendDeck);
            await veeg(0, -90);
            await page.waitForFunction(() => document.querySelector('.rtg-adaptive-edge').dataset.rtgAdaptiveState === 'expanded');
            assert.equal(await page.locator('.rtg-adaptive-sheet').isVisible(), true);
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => document.querySelector('.rtg-adaptive-edge').dataset.rtgAdaptiveState === 'dock');
          }
        } finally { await page.close(); }
      });
    }
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});

test('Edge voert appbediening uit, controleert actuele beschikbaarheid en sluit werkbladen',
  { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '' } });
  let browser;
  try {
    const call = async (url, body, token) => {
      const response = await fetch(base + url, { method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(body) });
      assert.equal(response.status, 200, url);
      return response.json();
    };
    const account = await call('/api/auth/register', { name: 'Edge Proef',
      email: 'edge' + Date.now() + '@voorbeeld.test', password: 'Edge-proef-12345',
      geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    const agreement=await call('/api/onboarding/status',{},account.token);
    await call('/api/onboarding/teken', { naam: 'Edge Proef', akkoord: true,contractVersion:agreement.contract.versie }, account.token);
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(token => {
      localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, account.token);
    const page = await context.newPage();
    await page.goto(await pasAppAdres(base, account.token), { waitUntil: 'domcontentloaded' });
    await page.locator('.ds-edge--gast [data-ds-edge="rahul"]').waitFor({state:'visible'});
    await page.waitForSelector('#rtgCommand[data-stand="open"]');
    await page.waitForSelector('body[data-rtg-adaptive-ready="true"]');
    assert.equal(await page.locator('.cmd-balk').isVisible(), false);

    await require('./helper').edgeRahul(page);
    await page.locator('.rtg-adaptive-question input').fill('open LIFE');
    await page.locator('.rtg-adaptive-question button').click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.ds-command-pane iframe'))
      .some(frame => frame.getAttribute('src') === '/apps/rtg.html'));
    assert.equal(await page.locator('.cmd-praat').isVisible(), true, 'the existing reply remains readable above Edge');
    await require('./helper').edgeActies(page);
    await page.locator('.rtg-adaptive-controls').getByRole('button', { name: 'Sluit dit werkblad', exact: true }).click();
    await page.waitForSelector('.ds-command-pane', { state: 'detached' });

    // A retained proxy must recheck its original control at the moment of use.
    await page.evaluate(() => {
      window.__edgeExecutions = 0; window.__edgeSourceState = '';
      const root = document.createElement('nav'); root.className = 'wos-dock'; root.id = 'edgeProbe';
      const button = document.createElement('button'); button.id = 'edgeProbeAction'; button.textContent = 'Proefhandeling';
      button.onclick = () => {
        window.__edgeExecutions++;
        window.__edgeSourceState = document.body.dataset.rtgAdaptiveState;
      };
      root.appendChild(button); document.body.appendChild(root);
    });
    await require('./helper').edgeActies(page);
    const source = page.locator('[data-rtg-adaptive-source="edgeProbeAction"]');
    await source.waitFor({ state: 'visible' });
    assert.equal(await page.locator('#edgeProbe').isVisible(), false);
    await source.evaluate(proxy => { document.getElementById('edgeProbeAction').disabled = true; proxy.click(); });
    assert.equal(await page.evaluate(() => window.__edgeExecutions), 0, 'disabled owner cannot execute through a stale proxy');
    await page.evaluate(() => { document.getElementById('edgeProbeAction').disabled = false; });
    await source.click();
    assert.equal(await page.evaluate(() => window.__edgeExecutions), 1, 'the real click reaches its existing handler once');
    assert.equal(await page.evaluate(() => window.__edgeSourceState), 'expanded',
      'the real source action runs before the Edge closes its presentation');
    assert.equal(await page.locator('body').getAttribute('data-rtg-adaptive-state'), 'dock',
      'the projected source action still closes the Edge after execution');
    await require('./helper').edgeActies(page);
    await source.evaluate(proxy => { document.getElementById('edgeProbe').remove(); proxy.click(); });
    assert.equal(await page.evaluate(() => window.__edgeExecutions), 1, 'removed owner cannot execute through a retained proxy');
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});

/* DE BALK FLIKKERT NIET BIJ EEN SCROLL VAN DE SOFTWARE (EDGE.md, ronde 2). Een
   scrollTo van het scherm liet de balk opkijken (peek) en 520 ms later weer
   zakken. Waar Edge 2 draait, vraagt de balk nu de gebaarversheid van de ene
   eigenaar (rtg-edge-2-context.js); zonder Edge 2 -- de landing -- blijft het
   gedrag van vandaag. Drie gevallen: een scroll zonder gebaar geeft geen peek
   (reisboek), een wiel geeft peek en daarna dock zoals voorheen (reizen), en op
   de landing geeft een wiel peek.

   Waarom het wiel op reizen en niet op reisboek: zonder inlog is reisboek maar
   zo'n 150 px langer dan het venster. Een wiel maakt Edge 2 compact, de pagina
   krimpt tot het venster, de scroll valt terug op 0 en Edge 2 gaat weer naar
   overview -- en DAT zet de balk op dock, wat de klok van de balk ook doet.
   Op reizen blijft Edge 2 compact staan, dus de dock daar komt van de klok van
   de balk zelf; de proef eist dat Edge 2 op het eind nog compact is.

   Elke tussenstand telt: een MutationObserver schrijft ELKE waarde van
   data-rtg-adaptive-state op, en daarnaast wordt per frame bemonsterd. Een peek
   die binnen een frame weer weg is, glipt zo niet langs. `y` is de HOOGSTE
   scrollpositie tijdens de proef en niet de laatste, want een pagina kan
   krimpen terwijl er gescrold wordt.

   DE MUTATIES, elk nagetrokken: haal de versheidsvraag weg (de flikkertoets zakt
   op peek), eis de gebaarversheid ook zonder Edge 2 (de landing krijgt geen peek
   meer), en zet de klok van 520 op 520000 (het wiel komt nooit op dock). */
async function volgBalk(page, doe, ms) {
  /* Eerst de waarnemers, dan de handeling: een wiel dat vertrekt voordat de
     waarnemer hangt, wordt anders niet gezien. */
  await page.evaluate(() => {
    const host = document.querySelector('.rtg-adaptive-edge');
    const p = window.__balkProef = { standen: [host.dataset.rtgAdaptiveState], hoogste: window.scrollY, loopt: true };
    p.noteer = () => { const s = host.dataset.rtgAdaptiveState; if (p.standen[p.standen.length - 1] !== s) p.standen.push(s); };
    p.waarnemer = new MutationObserver(p.noteer);
    p.waarnemer.observe(host, { attributes: true, attributeFilter: ['data-rtg-adaptive-state'] });
    /* In de VANGfase: een luisteraar die later komt, leest de positie pas nadat
       Edge 2 op dezelfde scroll compact werd en de pagina kromp. */
    p.scrol = () => { p.hoogste = Math.max(p.hoogste, window.scrollY); };
    addEventListener('scroll', p.scrol, { passive: true, capture: true });
    const frame = () => { p.noteer(); if (p.loopt) requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  });
  if (doe === 'scrollTo') await page.evaluate(() => window.scrollTo(0, 900));
  else await doe();
  /* DE DUUR IS HIER DE PROEF (de balk mag binnen dit venster niet flikkeren, en
     het wiel hoort na de klok van de balk weer op dock te komen). Dus geen gok op
     de echte klok maar de nepklok van de pagina, die precies zo ver springt. */
  await page.clock.runFor(ms);
  return page.evaluate(() => {
    const p = window.__balkProef;
    p.loopt = false; p.waarnemer.disconnect(); removeEventListener('scroll', p.scrol, { capture: true }); p.noteer();
    return { standen: p.standen, y: p.hoogste, edge2: !!window.RTGEdge2,
      edge2Stand: document.body.getAttribute('data-rtg-edge-2-state') };
  });
}

test('de balk flikkert niet bij een scroll van de software, en een wiel werkt zoals voorheen',
  { skip: geenBrowser(pw) }, async (t) => {
  const { child, base } = await startServer({ env: { SMTP_URL: '' } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => { try { localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {} });

    const edge2Pagina = async (st, pad) => {
      const page = await context.newPage();
      await page.clock.install(); // volgBalk laat de nepklok springen
      await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
      if (new URL(page.url()).pathname !== pad) {
        st.skip(pad + ' leidde naar ' + new URL(page.url()).pathname + '; geen contract omzeild');
        await page.close(); return null;
      }
      await wacht(page, pad);
      await page.waitForFunction(() => document.body.getAttribute('data-rtg-edge-2-rendered') === 'true' &&
        document.querySelector('.rtg-adaptive-edge').dataset.rtgAdaptiveState === 'dock');
      /* scrollTo(0, 900) wordt afgekapt op een korte pagina, en elke afstand
         boven de 8 px laat de balk reageren. Kan er niet gescrold worden, dan
         meet deze proef niets en zakt hij hier. */
      assert.ok(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight > 60),
        pad + ' kan niet scrollen; dan meet deze proef niets');
      return page;
    };

    /* Reisboek staat sinds de TravelOS-migratie op het RTG Design System
       (TRAVELOS-MIGRATIE.md): daar is de Edge die van /ds/, en die reageert
       op geen enkele scroll. Het gedrag dat hier bewaakt wordt blijft: een
       scroll van de software laat de balk niet flikkeren. Een lager venster
       maakt de pagina zonder inlog scrolbaar, anders meet de proef niets. */
    await t.test('reisboek: scrollTo zonder gebaar laat de Edge ongemoeid', async () => {
      const page = await context.newPage();
      try {
        await page.setViewportSize({ width: 390, height: 480 });
        await page.goto(base + '/apps/reisboek.html', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]');
        await page.waitForSelector('#inhoud .ds-status__titel');
        /* De Edge leest opgehaalde inhoud hoogstens vier keer per seconde; pas
           als dat verwerkt is, meet deze proef alleen de scroll. */
        await wachtOpRust(page, '.ds-edge', { rondes: 5 });
        const m = await page.evaluate(async () => {
          const edge = document.querySelector('.ds-edge'), voor = edge.getBoundingClientRect().bottom;
          let mutaties = 0;
          const w = new MutationObserver((r) => { mutaties += r.length; });
          w.observe(edge, { attributes: true, subtree: true, childList: true });
          window.scrollTo(0, 900);
          await new Promise((r) => setTimeout(r, 900));
          w.disconnect();
          return { y: window.scrollY, mutaties, voor, na: edge.getBoundingClientRect().bottom };
        });
        assert.ok(m.y > 50, 'de pagina scrolde niet (' + m.y + '); dan meet deze proef niets');
        assert.equal(m.mutaties, 0, 'de Edge veranderde bij een scroll van de software');
        assert.equal(m.na, m.voor, 'de Edge bewoog bij een scroll van de software');
      } finally { await page.close(); }
    });

    /* TravelOS staat op het RTG Design System: daar is de ds-Edge de ene rand,
       zonder Edge 2. Sinds het eigenaarsbesluit van 22 december 2026 (EDGE.md
       par. 15) trekt hij zich bij het lezen terug tot de lippen. Bewaakt
       wordt dat de bediening er blijft: de lippen staan in beeld op dezelfde
       rand, een tik geeft de hele balk terug op zijn oude plaats, en een
       wiel omhoog doet dat ook. */
    await t.test('reizen: een wiel omlaag scrolt, de ds-Edge wordt de lippen en komt heel terug', async () => {
      const page = await context.newPage();
      try {
        await page.goto(base + '/apps/reizen.html', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]');
        assert.equal(await page.locator('.rtg-adaptive-edge').count(), 0, 'op reizen draait geen tweede, oude Edge');
        const voor = await page.locator('.ds-edge__balk').boundingBox();
        await page.mouse.move(195, 420);
        await page.mouse.wheel(0, 700);
        await page.waitForFunction(() => scrollY > 50);
        const mond = await page.locator('.ds-edge__mond').boundingBox();
        assert.ok(mond && mond.height >= 44 && mond.y + mond.height <= page.viewportSize().height, 'de lippen vielen uit beeld');
        await page.locator('.ds-edge__mond').click();
        let na = await page.locator('.ds-edge__balk').boundingBox();
        assert.ok(Math.abs(na.y - voor.y) < 1 && na.height >= 63.5, 'de Edge bewoog of kromp bij het wiel: ' + JSON.stringify([voor, na]));
        assert.ok(na.y + na.height <= page.viewportSize().height, 'de Edge viel uit beeld');
        await page.evaluate(() => document.activeElement.blur());
        await page.mouse.move(195, 420);
        await page.mouse.wheel(0, 100);
        await page.waitForSelector('.ds-edge[data-ds-edge-stand="dicht"]');
        await page.mouse.wheel(0, -60);
        await page.waitForSelector('.ds-edge[data-ds-edge-stand="balk"]');
        na = await page.locator('.ds-edge__balk').boundingBox();
        assert.ok(Math.abs(na.y - voor.y) < 1, 'omhoog brengt de balk op zijn plaats terug');
      } finally { await page.close(); }
    });

    await t.test('publiek magazine: alleen het artikel scrollt en een geopende Edge wordt daarbij weer transparant', async () => {
      const page = await context.newPage();
      await page.clock.install(); // volgBalk laat de nepklok springen
      try {
        await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('body[data-magazine-view="cover"] .ds-public-edge-toggle');
        assert.equal(await page.locator('.rtg-adaptive-bar').isVisible(),false);
        await page.mouse.move(195, 420);
        const cover = await volgBalk(page, () => page.mouse.wheel(0, 700), 700);
        assert.equal(cover.y,0,'het vaste magazine krijgt geen verticale scroll door een wiel');
        await page.goto(base + '/#artikel-interview', { waitUntil: 'domcontentloaded' });
        await page.locator('#magazineDetailContent > #artikel-interview').waitFor({state:'visible'});
        await page.waitForSelector('.ds-public-edge[data-public-quiet-bound="true"]');
        await page.evaluate(()=>document.fonts.ready);
        await page.locator('#rtg-lang-modal[aria-modal="true"]').waitFor({state:'attached'});
        assert.equal(await page.locator('#rtg-lang-modal').evaluate(el=>el.open),false,'de echte taalcatalogus heeft een gesloten dialoog klaargezet');
        await page.locator('.ds-public-edge-toggle').click();
        assert.equal(await page.locator('.rtg-adaptive-bar').isVisible(),true,'de echte lippenknop opent de Edge');
        await page.mouse.move(195,420);
        const before=await page.evaluate(()=>{window.__publicWheelDelivered=false;document.addEventListener('scroll',()=>{window.__publicWheelDelivered=true;},{once:true});return scrollY;});
        const m = await volgBalk(page, async () => {
          await page.mouse.wheel(0,700);await page.clock.runFor(350);
          await page.waitForFunction(()=>window.__publicWheelDelivered===true);
          // De nepklok bestuurt de Edge-timers, niet de native wielanimatie.
          // Een eerste scroll-event bewijst nog niet de vereiste verplaatsing.
          await page.waitForFunction(y=>scrollY>y+100,before);
        }, 700);
        assert.equal(m.edge2, false, 'de landing hoort zonder Edge 2 te draaien; dan meet deze proef de verkeerde weg');
        assert.ok(m.y > before+100, 'het wiel scrolde het geopende artikel niet (' + before+' -> '+m.y + ')');
        assert.ok(m.standen.includes('dock'),'een gesloten taaldialoog blokkeert geen native Edge-sluiting: '+m.standen.join(' > '));
        assert.equal(await page.locator('.rtg-adaptive-bar').isVisible(),false);
        assert.equal(await page.locator('.ds-public-edge-toggle').getAttribute('aria-expanded'),'false');
        assert.equal(await page.locator('.ds-public-edge-toggle').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
      } finally { await page.close(); }
    });
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});
