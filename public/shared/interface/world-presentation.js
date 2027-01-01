/* Approved warm desktop/mobile composition; domain DOM and actions survive. */
(function (w, d) {
  'use strict';
  var U, world, P;
  var content = {
    living: ['LIVING · VANDAAG', 'Dichtbij begint hier.', 'Ontdek uw omgeving', '/apps/navigatie.html', 'Uit uw Saloon', 'Een nieuw perspectief op dichtbij', '/apps/wereld.html', '/images/editorial/living-table-story.webp', '/images/world-homes/living-warm.jpg'],
    work: ['WORK · VANDAAG', 'Maak ruimte voor focus.', 'Open uw werkruimte', '/apps/werkruimte.html', 'Uw werkruimte', 'Ruimte voor uw plannen', '/apps/werkruimte.html', '/images/world-homes/work.webp', '/images/world-homes/work-warm.jpg'],
    travel: ['TRAVEL · ONTDEKKEN', 'De ruimte om te ontdekken.', 'Bekijk uw reis', '/apps/reizen.html#reisoverzicht', 'Uw reis in het kort', 'Alles op één plek', '/apps/reisboek.html', '/images/world-homes/living-coast.webp', '/images/world-homes/travel-warm.jpg'],
    foundation: ['FOUNDATION · SAMEN', 'Ruimte om verder te komen.', 'Ontdek wat bij u past', '/apps/foundation/meedoen-ontdekken.html', 'In uw buurt', 'Samen aan de slag', '/apps/foundation/meedoen-ontdekken.html', '/images/world-homes/foundation.webp', '/images/world-homes/foundation-warm.jpg']
  };
  /* De publieke website leest exact deze presentatiebron tijdens de bouw. Zij
     kopieert geen wereldfoto's naar een tweede register. */
  w.RTGWorldPresentationData = content;
  function localLink(anchor, path) {
    if (!(path === '#reisoverzicht' || /^\/apps\/[a-z0-9/_-]+\.html(?:#[a-z0-9_-]+)?$/i.test(path))) throw new Error('Ongeldige wereldroute');
    anchor.setAttribute('href', path); return anchor;
  }
  function photo(src, key, label, cls) {
    var box = U.el('div', cls), img = U.el('img'), base = d.querySelector('meta[name="rtg-asset-base"]');
    if (!/^\/images\/[a-z0-9/_-]+\.(?:jpe?g|webp|png|avif)$/i.test(src)) throw new Error('Ongeldige wereldafbeelding');
    img.setAttribute('src', new URL(src.slice(1), new URL(((base && base.content) || '/').replace(/\/?$/, '/'), d.baseURI)).href);
    img.alt = ''; img.width = 1536; img.height = 768;
    box.appendChild(img); if (P) P.register(img, key, label); return box;
  }
  function tabs(root, home, people, favorites) {
    var nav = U.el('nav', 'wp-tabs'); nav.setAttribute('aria-label', 'Onderdelen van deze wereld');
    var names = d.body.dataset.publicPlatform ? ['Verhalen', 'Contact', 'Onderwerpen'] : { living: ['Dichtbij', 'Uw mensen', 'Bewaard'], work: ['Werkruimtes', 'Uw team', 'Vandaag'], travel: ['Overzicht', 'Reisgezelschap', 'Voor vertrek'], foundation: ['Samen leren', 'Uw omgeving', 'Vandaag'] }[world];
    [home, people, favorites].forEach(function (panel, i) {
      panel.id = panel.id || 'wp-panel-' + i; var b = U.el('button', '', names[i]); b.type = 'button'; b.setAttribute('aria-controls', panel.id);
      b.prepend(U.icon(i === 0 ? (world === 'living' ? 'pin' : 'grid') : i === 1 ? 'people' : 'bookmark'));
      b.setAttribute('aria-expanded', String(i === 0)); b.onclick = function () {
        root.dataset.mobilePanel = ['home', 'people', 'favorites'][i];
        nav.querySelectorAll('button').forEach(function (other) { other.setAttribute('aria-expanded', String(other === b)); });
      }; nav.appendChild(b);
    }); root.dataset.mobilePanel = 'home'; root.appendChild(nav);
  }
  function homeScene(home, root) {
    var c = content[world], details = U.el('details', 'wp-domain'), summary = U.el('summary', '', 'Uw volledige overzicht');
    var native = U.el('div', 'wp-domain-content'); while (home.firstChild) native.appendChild(home.firstChild);
    details.append(summary, native); details.id = 'reisoverzicht';
    if (d.body.classList.contains('saloon-leest')) details.open = true;
    // Koos iemand een onderdeel voordat deze schil er was, dan blijft het in beeld.
    if (native.querySelector('[data-gekozen]')) details.open = true;
    var scene = U.el('section', 'wp-scene'), heading = U.el('div', 'wp-heading'), overline = U.el('p', 'wp-overline', c[0]), title = U.el('h2', '', c[1]);
    var link = localLink(U.el('a', 'wp-action', c[2] + ' ↗'), c[3]);
    if (world === 'travel') link.onclick = function () { details.open = true; };
    heading.append(overline, title); scene.append(heading, photo(c[8], 'hoofd', 'Hoofdfoto', 'wp-photo'), link);
    if (world === 'foundation') scene.appendChild(U.copy(U.el('p', 'wp-free'), 'free'));
    var story = U.el('section', 'wp-story'), label = U.el('p', 'wp-overline', c[4]), a = localLink(U.el('a', '', c[5] + ' ↗'), c[6]);
    if (world === 'living') { localLink(a, '#reisoverzicht'); a.onclick = function () { details.open = true; }; }
    story.append(label, photo(c[7], 'beeld-00000001', 'Verhaalbeeld', 'wd-app-photo'), a);
    home.append(scene); root.append(story, details); home.dataset.warmHome = 'true';
    function revealTarget() {
      var key; try { key = decodeURIComponent(w.location.hash.slice(1)); } catch (_) { return; }
      var target = key && d.getElementById(key);
      if (target && details.contains(target)) details.open = true;
      if (key && Array.from(native.querySelectorAll('[data-blad]')).some(function (el) { return el.dataset.blad === key; })) details.open = true;
      if (native.querySelector('.living-load-error,#stadmelding')) details.open = true;
      // Een gekozen persoonlijke werklijst blijft zichtbaar in de warme schil.
      if (world === 'living' && ['mijn', 'actie'].includes(d.body.dataset.saloonView)) details.open = true;
    }
    revealTarget(); w.addEventListener('hashchange', revealTarget);
    var feedWatch = new MutationObserver(revealTarget); feedWatch.observe(native, { childList: true, subtree: true });
    w.addEventListener('pagehide', function () { feedWatch.disconnect(); });
    // Reuse the actual screen, including listeners and unsaved state. A small
    // viewport must not put a second home in front of the domain's own home.
    return function (wide) {
      var from = wide ? home : native, to = wide ? native : home;
      Array.from(from.childNodes).forEach(function (node) {
        if (node !== scene) w.RTGDesktopSurface.move(to, node);
      });
    };
  }
  function responsive(o, scene) {
    // Public storytelling already is the content surface, not a domain wrapper.
    if (d.body.dataset.publicPlatform) return;
    var viewport = w.matchMedia('(min-width:1000px)');
    function sync() {
      if (viewport.matches) d.body.dataset.rtgDesktop = world;
      else delete d.body.dataset.rtgDesktop;
      d.body.dataset.rtgShell = viewport.matches ? 'desktop' : 'mobile';
      if (scene) scene(viewport.matches);
    }
    sync(); viewport.addEventListener('change', sync);
    w.addEventListener('pagehide', function (event) {
      if (!event.persisted) viewport.removeEventListener('change', sync);
    });
  }
  function start(o) {
    U = w.RTGDesktopUI; world = d.body.dataset.rtgWorld; P = w.RTGPersonalImages;
    if (!content[world]) return;
    // Gemigreerde fotokoppen behouden het bestaande persoonlijke hoofdbeeldslot.
    var head = {living:'.wh-living-hero',work:'.wh-work-hero',foundation:'.wh-foundation-hero'}[world];
    var personalHome = head && d.body.classList.contains('ds-' + world + '-home');
    if (personalHome && P) d.querySelectorAll(head + ' img').forEach(function (img) {
      var frame = U.el('div', 'wp-photo pi-image-frame'); img.before(frame); frame.appendChild(img);
      P.register(img, 'hoofd', 'Hoofdfoto');
    });
    var atmosphere = photo('/images/world-homes/' + world + '-sfeer.jpg', 'sfeer', 'Sfeerbeeld', 'wp-atmosphere'); d.body.appendChild(atmosphere);
    // De Edge opent dezelfde beeldbediening wanneer de mobiele schil het sfeerbeeld verbergt.
    var imageAction = atmosphere.querySelector('.pi-change');
    if (d.body.classList.contains('ds-wereldwerkruimte') && imageAction) {
      /* Bron en Edge delen hun naam; hoofdbeeld en sfeer blijven onderscheiden. */
      imageAction.setAttribute('aria-label', personalHome ? 'Sfeerbeeld aanpassen' : 'Beelden aanpassen');
      imageAction.setAttribute('data-ds-actie', personalHome ? 'Sfeerbeeld aanpassen' : 'Beelden aanpassen');
      // De Edge houdt de sfeerhandeling bereikbaar wanneer het beeld verborgen is.
      imageAction.setAttribute('data-rtg-edge-bar', '');
    }
    tabs(o.root, o.home, o.people, o.favorites);
    var scene = d.body.dataset.worldHome && !d.body.dataset.publicPlatform ? homeScene(o.home, o.root) : null;
    responsive(o, scene);
    function toolbar() {
      var top = d.querySelector('.rtg-v4-header-actions') || d.querySelector('.rtg-edge-top') || d.querySelector('.ds-wereldwerkruimte .wd-greeting'); if (!P || !top) return;
      /* De sfeerknop woonde in een decoratieve laag achter de werkruimte. Op
         middelbrede schermen ving de kop of de titel daardoor de muis af. Het
         is dezelfde bestaande handeling, nu in de bestaande gereedschapskop. */
      if (imageAction && imageAction.parentNode !== top) {
        imageAction.classList.remove('pi-change'); imageAction.classList.add('wp-edit-atmosphere');
        imageAction.setAttribute('data-rtg-edge-controls', ''); top.appendChild(imageAction);
      }
      var bestaand = d.querySelector('.wp-edit-images');
      if (bestaand && bestaand.parentNode !== top) top.appendChild(bestaand);
      if (bestaand) return;
      var b = U.el('button', 'wp-edit-images'); b.append(U.icon('camera'), U.el('span', '', 'Beelden aanpassen')); b.type = 'button'; b.onclick = function () { w.RTGPersonalImageEditor.open(world + '/hoofd'); };
      // The header action remains available through the single mobile Edge.
      b.setAttribute('data-rtg-edge-controls', '');
      b.setAttribute('aria-haspopup', 'dialog');
      b.setAttribute('aria-label', 'Beelden aanpassen');
      if (personalHome) { b.setAttribute('data-ds-actie', 'Beelden aanpassen'); b.setAttribute('data-rtg-edge-bar', ''); }
      top.appendChild(b);
    }
    toolbar(); var observer = new MutationObserver(toolbar); observer.observe(d.body, { childList: true, subtree: true });
    if (P) P.start(); w.addEventListener('pagehide', function () { observer.disconnect(); });
  }
  w.RTGWorldPresentation = { start: start };
})(window, document);
