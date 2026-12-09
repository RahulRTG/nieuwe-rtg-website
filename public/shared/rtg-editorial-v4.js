/* Editorial V4 presentatiehelpers: titel, beeld, sectiekop en gedeelde kopacties. */
(function (g, factory) {
  'use strict';
  var model = typeof module === 'object' && module.exports ? require('./rtg-editorial-v4-model') : g.RTGEditorialV4Model;
  var headerDom = typeof module === 'object' && module.exports ? require('./rtg-editorial-v4-header') : g.RTGEditorialV4Header;
  var api = factory(model, headerDom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (g && g.document) { g.RTGEditorialV4 = api; api.boot(g.document, g); }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (model, headerDom) {
  'use strict';
  var pathOf = model.pathOf, classify = model.classify, photoFor = model.photoFor;
  var worldName = model.worldName, screenLabel = model.screenLabel;
  var adoptHeaderControls = headerDom.adopt;

  function visible(el, win) {
    if (!el) return false;
    var style = win && win.getComputedStyle ? win.getComputedStyle(el) : null;
    return !style || (style.display !== 'none' && style.visibility !== 'hidden');
  }

  function title(doc) {
    /* De routekop wint van de tijdelijke desktopbegroeting. */
    var native = doc.querySelector('.wd-page>header:not(.rtg-v4-header) h1,body>header:not(.rtg-v4-header) h1');
    var h1 = Array.from(doc.querySelectorAll('main h1,[data-rtg-screen-root] h1,body>header h1,h1'))
      .find(function (node) { return !node.closest('.wd-greeting,.rtg-v4-header,.rtg-v4-section-masthead') &&
        visible(node, doc.defaultView) && node.textContent.trim(); });
    h1 = native || h1;
    if (h1) return h1.textContent.trim();
    return String(doc.title || 'RTG').replace(/^RTG\s*[·|\u2014:-]?\s*/i, '').trim() || 'RTG';
  }

  function make(doc, tag, className, text) {
    var node = doc.createElement(tag); node.className = className || '';
    if (text != null) node.textContent = text;
    return node;
  }

  /* Een springlink verwijst uitsluitend naar een werkelijk DOM-doel. De
     helper houdt fragmentnavigatie op één begrensd contract en voorkomt dat
     presentatiecode willekeurige URL's uit samengestelde tekst kan bouwen. */
  function spring(anchor, target) {
    if (!anchor || !target) return anchor;
    if (!target.id) target.id = 'rtg-inhoud';
    anchor.setAttribute('href', '#' + target.id);
    return anchor;
  }

  function ensureSectionMasthead(doc, body, route, name) {
    var toegang = doc.getElementById('rtf-toegang-slot');
    if (toegang) {
      Array.from(toegang.querySelectorAll(':scope > .rtg-v4-section-masthead')).forEach(function (node) { node.remove(); });
      return;
    }
    if (body.dataset.rtgV4Kind === 'cover' || body.dataset.rtgV4Kind === 'canvas') return;
    var main = doc.querySelector('main,[data-rtg-screen-root="content"]');
    if (main && main.querySelector(':scope > #dailyIntro')) return;
    if (!main || main.querySelector(':scope > .rtg-v4-section-masthead')) return;
    var bar = make(doc, 'div', 'rtg-v4-section-masthead');
    bar.appendChild(make(doc, 'h1', '', screenLabel(route, name)));
    var more = make(doc, 'a', '', '•••'); more.href = '/apps/app.html#menu'; more.setAttribute('aria-label', 'Meer in RTG');
    bar.appendChild(more); main.insertBefore(bar, main.firstChild);
  }

  function ensureWorldTitle(doc, body, world) {
    if (body.dataset.rtgV4Kind !== 'cover') return;
    var hero = doc.querySelector('.dagkop,.prestatiekop,.wk-hero,.fo-hero,[data-rtg-component="EditorialHero"],[data-rtg-cinematic-lead="true"],.hero,.voorzijde-hero');
    if (!hero || hero.querySelector(':scope > .rtg-v4-world-title')) return;
    var heading = make(doc, 'div', 'rtg-v4-world-title', worldName(world));
    heading.setAttribute('aria-hidden', 'true');
    hero.insertBefore(heading, hero.firstChild);
  }

  function ensurePhotoLead(doc, body, route, world) {
    var toegang = doc.getElementById('rtf-toegang-slot');
    if (toegang) {
      Array.from(toegang.querySelectorAll(':scope > .rtg-v4-photo-lead')).forEach(function (node) { node.remove(); });
      return;
    }
    if (body.dataset.rtgV4Kind === 'cover' || body.dataset.rtgV4Kind === 'canvas') return;
    var main = doc.querySelector('main,[data-rtg-screen-root="content"]');
    if (!main || main.querySelector(':scope > .rtg-v4-photo-lead')) return;
    if (main.querySelector(':scope > :is(.mall-live,.mall-live__intro,.rtm-voorzijde,#dailyIntro,[data-rtg-cinematic-lead="true"],[data-rtg-component="EditorialHero"])')) return;
    var firstImage = main.querySelector('img,picture,[style*="background-image"]');
    if (firstImage && firstImage.getBoundingClientRect && firstImage.getBoundingClientRect().top < 520) return;
    var lead = make(doc, 'figure', 'rtg-v4-photo-lead');
    lead.setAttribute('aria-hidden', 'true');
    lead.style.setProperty('--v4-lead-image', 'url("' + photoFor(route, world) + '")');
    var caption = make(doc, 'figcaption', '', worldName(world) + ' · RTG EDITION');
    lead.appendChild(caption); main.appendChild(lead);
  }

  function icon(kind) {
    if (kind === 'search') return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4 4"></path></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"></circle><path d="M5.5 20c.7-4 3-6 6.5-6s5.8 2 6.5 6"></path></svg>';
  }

  function syncHeaderActions(doc, header) {
    if (!header) return;
    var actions = header.querySelector('.rtg-v4-header-actions');
    var search = actions && actions.querySelector('.rtg-v4-icon');
    if (!actions) return;
    /* Het markerattribuut staat op het bedienbare element zelf. Daardoor
       overleeft het een eerdere presentatieadapter die een vormwikkel
       ontleedt. Elke annotatieronde herstelt de ene eigenaar: de V4-kop. */
    Array.from(doc.querySelectorAll('[data-rtg-v4-header-action],header[data-rtg-v4-legacy-header="true"] .rtguitvoer-knop')).forEach(function (node) {
      if (!node.closest('dialog,[role="dialog"]') && node.parentNode !== actions) actions.insertBefore(node, search || null);
    });
    /* De statusknop hoort functioneel bij de bestaande Edge-root. Een kleine
       proxy in de universele kop houdt dat contract intact: de echte knop en
       het bestaande statuspaneel blijven eigenaar van gedrag en toestand. */
    var source = doc.querySelector('.rtg-edge-chrome .rtg-edge-state');
    var proxy = actions.querySelector('.rtg-v4-edge-state');
    if (source && !proxy) {
      proxy = make(doc, 'button', 'rtg-edge-state rtg-v4-edge-state');
      proxy.type = 'button'; proxy.innerHTML = source.innerHTML;
      proxy.setAttribute('aria-label', source.getAttribute('aria-label') || 'Beveiliging en systeemstatus');
      if (source.getAttribute('aria-controls')) proxy.setAttribute('aria-controls', source.getAttribute('aria-controls'));
      proxy.setAttribute('aria-expanded', source.getAttribute('aria-expanded') || 'false');
      proxy.addEventListener('click', function () {
        source.click();
        proxy.setAttribute('aria-expanded', source.getAttribute('aria-expanded') || 'false');
      });
      actions.insertBefore(proxy, search || null);
    }
  }
  /* Editorial V4 annotatie en levenscyclus: eigenaarschap, viewport en herstel. */
  function headerWorld(body) {
    // Projectie van de actieve taak; de vaste route-identiteit blijft intact.
    var world = body.dataset.rtgFrameWorld || body.dataset.rtgBladWereld || body.dataset.rtgWorld;
    return world === 'geen' ? '' : worldName(world);
  }
  function buildHeader(doc, body, name) {
    var old = body.querySelector('[data-rtg-edge-2-contextual="native-header"], :scope > header:not(.rtg-v4-header), :scope > .wd-page > header:not(.rtg-v4-header)');
    var header = make(doc, 'header', 'rtg-v4-header');
    header.setAttribute('aria-label', 'RTG hoofdnavigatie');
    var home = make(doc, 'a', 'rtg-v4-brand', 'RTG'); home.href = '/apps/app.html';
    var context = make(doc, 'div', 'rtg-v4-context');
    context.append(make(doc, 'span', 'rtg-v4-world', headerWorld(body)), make(doc, 'strong', 'rtg-v4-title', name));
    var actions = make(doc, 'div', 'rtg-v4-header-actions');
    var search = make(doc, 'a', 'rtg-v4-icon'); search.href = '/apps/wereld.html'; search.setAttribute('aria-label', 'Zoeken'); search.innerHTML = icon('search');
    var account = make(doc, 'a', 'rtg-v4-icon'); account.href = '/apps/mijn-gegevens.html'; account.setAttribute('aria-label', 'Account'); account.innerHTML = icon('account');
    actions.append(search, account); header.append(home, context, actions);

    var contentHeader = old && old.matches('.ritkop,[data-rtg-v4-content-header]');
    if (old && !contentHeader && body.dataset.rtgV4Kind !== 'canvas') {
      adoptHeaderControls(doc, header, old);
      old.dataset.rtgV4LegacyHeader = 'true';
      Array.from(old.querySelectorAll(':scope > .terug,:scope > [data-rtg-edge-bar]')).forEach(function (node) {
        if (!node.closest('dialog,[role="dialog"]')) actions.insertBefore(node, search);
      });
    }
    var skip = body.querySelector(':scope > a[href^="#"]');
    if (!skip) {
      var target = body.querySelector('main,[role="main"],.wd-page>main,.wrap,body>div');
      if (target) {
        skip = spring(make(doc, 'a', 'skip', 'Naar inhoud'), target);
        body.insertBefore(skip, body.firstChild);
      }
    }
    body.insertBefore(header, skip && skip.nextSibling ? skip.nextSibling : (skip ? null : body.firstChild));
    syncHeaderActions(doc, header);
    return header;
  }

  function annotate(doc, win) {
    var body = doc && doc.body;
    if (!body) return false;
    var identity = win && win.RTGWorldIdentity;
    var registry = win && win.RTGHeritageRegistry;
    var route = pathOf(win && win.location && win.location.href);
    var world = body.dataset.rtgWorld || (identity && identity.classify(route));
    if (!world || world === 'redirect') return false;
    var embedded = false;
    try { embedded = win.self !== win.top || new URLSearchParams(win.location.search).get('embed') === '1'; }
    catch (e) { embedded = false; }
    /* Eén universele bediening: elk scherm met een wereld krijgt de V4-kop en
       de gedeelde Edge. Er is geen opt-out per route. */
    var kind = classify(route, body, registry);
    // In een werkvlak blijven grid/flex en hoogte van de taak zelf. De V4-
    // paginalaag maakt content-roots anders tot blokken en duwt gesprekken
    // onder hun inbox. Metadata blijft beschikbaar voor de bovenliggende UI.
    if (embedded) delete body.dataset.rtgEditorialV4;
    else body.dataset.rtgEditorialV4 = 'true';
    // Een ingebedde taak houdt zijn eigen raster, maar de gedeelde wereldlaag
    // moet wel het werkelijk geschilderde frame kleuren. Dit aparte merkteken
    // activeert alleen de smalle oppervlakregels in het V4-blad en voorkomt dat
    // de volledige zelfstandige paginalayout het taakwerkvlak overneemt.
    if (embedded) {
      body.dataset.rtgV4Surface = 'true';
      body.classList.add('ds-editorial-surface');
    } else {
      delete body.dataset.rtgV4Surface;
      body.classList.remove('ds-editorial-surface');
    }
    body.dataset.rtgV4Kind = kind;
    if (embedded) {
      body.style.setProperty('transition', 'none', 'important');
      body.style.setProperty('background', 'var(--v4-paper)', 'important');
      body.style.setProperty('color', 'var(--v4-ink)', 'important');
      body.dataset.rtgV4InlineSurface = 'true';
    } else if (body.dataset.rtgV4InlineSurface === 'true') {
      body.style.removeProperty('transition');
      body.style.removeProperty('background');
      body.style.removeProperty('color');
      delete body.dataset.rtgV4InlineSurface;
    }
    body.dataset.rtgV4Viewport = win.innerWidth < 700 ? 'phone' : (win.innerWidth < 1180 ? 'tablet' : 'desktop');
    if (embedded) body.dataset.rtgV4Embedded = 'true'; else delete body.dataset.rtgV4Embedded;
    setSurface(doc, win, body);
    var name = body.dataset.rtgV4Title || title(doc);
    body.dataset.rtgV4Title = name.slice(0, 120);
    /* Een openbare gastdeur (travel-guest) laadt basis.js en het V4-blad niet
       en houdt zijn eigen gastpalet. Hij draagt de V4-schermsoort, maar geen
       persoonlijke kop, sectiekop of fotolead: die tekenden daar ongestyled. */
    if (body.dataset.publicPlatform) return true;
    var header = doc.querySelector('.rtg-v4-header');
    var canvasToolbar = body.dataset.rtgV4Kind === 'canvas' &&
      doc.querySelector('body > header:not(.rtg-v4-header),.wd-page > header:not(.rtg-v4-header)');
    if (canvasToolbar) canvasToolbar.dataset.rtgV4CanvasToolbar = 'true';
    if (!embedded && !header && (body.dataset.rtgV4Kind !== 'canvas' || !canvasToolbar)) header = buildHeader(doc, body, name);
    var jump = body.querySelector('a[href^="#"]'), main = doc.querySelector('main,[role="main"],#main');
    if (jump && main) { spring(jump, main); if (body.firstChild !== jump) body.insertBefore(jump, body.firstChild); }
    if (header) {
      if (header.parentNode !== body) body.insertBefore(header, body.firstChild);
      header.removeAttribute('data-rtg-edge-2-contextual');
      Array.from(doc.querySelectorAll('[data-rtg-edge-2-contextual="native-header"]')).forEach(function (legacy) {
        if (legacy !== header) {
          if (legacy.matches('.ritkop,[data-rtg-v4-content-header]')) delete legacy.dataset.rtgV4LegacyHeader;
          else { adoptHeaderControls(doc, header, legacy); legacy.dataset.rtgV4LegacyHeader = 'true'; }
        }
      });
      if (body.dataset.rtgV4Kind !== 'canvas') Array.from(doc.querySelectorAll('.wd-page > header:not(.rtg-v4-header), body > header:not(.rtg-v4-header)')).forEach(function (legacy) {
        if (legacy.matches('.ritkop,[data-rtg-v4-content-header]')) delete legacy.dataset.rtgV4LegacyHeader;
        else { adoptHeaderControls(doc, header, legacy); legacy.dataset.rtgV4LegacyHeader = 'true'; }
      });
      syncHeaderActions(doc, header);
      var worldNode = header.querySelector('.rtg-v4-world'), titleNode = header.querySelector('.rtg-v4-title');
      var worldText = headerWorld(body);
      if (worldNode && worldNode.textContent !== worldText) worldNode.textContent = worldText;
      if (titleNode && titleNode.textContent !== name) titleNode.textContent = name;
    }
    /* De springlink blijft de eerste tabstop (WCAG 2.4.1). Hij wordt door twee
       lagen geplaatst (deze kop en world-desktop-surface), en wie het laatst
       draait, mag de kop niet vóór de springlink laten staan. */
    var skipLink = body.querySelector(':scope > :is(.wd-skip,.skip,.rtg-spring)');
    if (header && header.parentNode === body && !skipLink) {
      // Nog geen springlink (world-desktop-surface komt later): zet er zelf een;
      // die laag neemt hem daarna over in plaats van een tweede te maken.
      var inhoud = doc.querySelector('main,[role="main"],[data-rtg-screen-root],#rtgWorldContent');
      if (inhoud) {
        if (!inhoud.hasAttribute('tabindex')) inhoud.setAttribute('tabindex', '-1');
        skipLink = spring(make(doc, 'a', 'skip', 'Naar de inhoud'), inhoud);
      }
    }
    if (header && header.parentNode === body && skipLink && skipLink.parentNode !== body) body.insertBefore(skipLink, header);
    else if (header && header.parentNode === body && skipLink && (header.compareDocumentPosition(skipLink) & 4)) body.insertBefore(skipLink, header);
    // Embedded taken krijgen geen extra decoratief kind in hun eigen raster.
    if (!embedded) {
      ensureWorldTitle(doc, body, world);
      ensureSectionMasthead(doc, body, route, name);
      ensurePhotoLead(doc, body, route, world);
    }
    return true;
  }

  function boot(doc, win) {
    function start() {
      annotate(doc, win);
      var queued = false;
      var resizeQueued = false;
      win.addEventListener('resize', function () {
        if (resizeQueued) return;
        resizeQueued = true; win.requestAnimationFrame(function () {
          resizeQueued = false;
          var body = doc.body; if (!body) return;
          body.dataset.rtgV4Viewport = win.innerWidth < 700 ? 'phone' : (win.innerWidth < 1180 ? 'tablet' : 'desktop');
          setSurface(doc, win, body);
        });
      }, { passive:true });
      if (win.MutationObserver) new win.MutationObserver(function (records) {
        if (queued || !records.some(function (record) { return record.type === 'attributes' && record.target === doc.body || record.addedNodes && record.addedNodes.length; })) return;
        queued = true; win.requestAnimationFrame(function () { queued = false; annotate(doc, win); });
      }).observe(doc.body, { childList:true, subtree:true, attributes:true,
        attributeFilter:['data-rtg-frame-world','data-rtg-blad-wereld','data-rtg-world'] });
    }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once:true }); else start();
  }

  /* Het werkvlak blijft zichtbaar onder de V4-kop, behalve op het wereldbeginscherm. */
  function setSurface(doc, win, body) {
    if (body.dataset.rtgV4Embedded === 'true') return;
    var page = doc.querySelector('.wd-page');
    if (page && !body.hasAttribute('data-world-home')) page.style.setProperty('display', 'block', 'important');
  }

  return Object.freeze({ classify:classify, pathOf:pathOf, annotate:annotate, boot:boot });
}));
