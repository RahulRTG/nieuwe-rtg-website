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
