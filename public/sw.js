/* RTG app-schil: network-first, met een offline vangnet. */
/* Schilhash: draai npm run swcache na een wijziging. */
const CACHE = 'rtg-app-ff6ec092';
const SHELL = [
  '/shared/sw-response-cache.js',
  '/shared/command/surfaces.js', '/shared/edge/brand.js', '/shared/edge/command-center.js',
  '/shared/edge/communication.js',
  '/shared/sw-edge-assets.js', '/ds/edge.assets.json', '/images/brand/owner-20261114/lips-transparent-v1.png',
  '/images/brand/edge-painted-20261114/texture.jpg',
  '/shared/interface/module-sdk.js',
  '/shared/interface/workspace-world-catalog.js',
  '/shared/interface/workspace-directory.js',
  '/shared/interface/workspace-drop-schema.js',
  '/shared/interface/workspace-drop-flow.js',
  '/shared/interface/workspace-drop-receiver.js',
  '/shared/interface/workspace-drop-view.js',
  '/shared/interface/workspace-drop-panel.js',
  '/shared/interface/workspace-recovery.js',
  '/shared/interface/workspace-continuity.js',
  '/shared/interface/workspace-composer.js',

  '/shared/interface/workspace-registries.js',
  '/shared/interface/workspace-session.js',
  '/shared/experience-intent.js',
  '/shared/interface/workspace-intents.js',
  '/shared/interface/workspace-policy.js',
  '/shared/interface/workspace-assistant-manifest.js',
  '/shared/interface/workspace-context.js',
  '/shared/interface/workspace-navigation.js',
  '/shared/interface/workspace-state.js',
  '/shared/interface/workspace-orchestrator.js',
  '/shared/interface/workspace-blueprints.js',
  '/shared/interface/workspace-broker.js',
  '/shared/interface/workspace-module-host.js',
  '/shared/interface/workspace-runtime.js',
  '/shared/interface/world-desktop-copy.js',
  '/shared/interface/world-desktop-people.js',
  '/shared/interface/world-desktop-frame.js',
  '/shared/interface/world-widget-copy.js',
  '/shared/interface/world-widget-data.js',
  '/shared/interface/world-widget-surfaces.js',
  '/shared/interface/world-widget-geld.js',
  '/shared/interface/world-widget-live.js',
  '/shared/interface/world-widget-nodig.js',
  '/shared/interface/world-desktop-cards.js',
  '/shared/interface/world-desktop-surface.js',
  '/shared/interface/world-desktop-projection.js',
  '/shared/interface/world-desktop-home.js',
  '/shared/interface/world-widget-catalog.json',
  '/shared/rtg-world-desktop.js',
  '/shared/rtg-world-desktop.css',
  '/shared/rtg-world-widgets.css',
  '/shared/rtg-desktop-components.css',
  '/shared/rtg-world-palette.css', '/shared/rtg-editorial-system.css',
'/apps/app.html', '/shared/id.js',
  '/shared/sw-pass-assets.js', '/shared/pass-cache.js', '/shared/pass-recovery.js', '/shared/pass-recovery.css',
  /* Offline bewaart ook de gedeelde merklaag en lettertypen. */
  '/shared/basis.js', '/shared/rtg-world-identity.js',
  '/shared/rtg-world-home.css', '/shared/rtg-world-home-copy.js', '/shared/rtg-world-home.js',
  '/apps/wereld.html', '/apps/wereld-feed.css', '/apps/wereld-feed.js', '/apps/wereld-welcome.js',
  '/images/world-homes/living.webp', '/images/world-homes/living-canal.webp', '/images/world-homes/living-coast.webp',
  '/images/world-homes/living-sfeer.jpg',
  '/images/world-homes/travel.webp', '/images/world-homes/work.webp', '/images/world-homes/foundation.webp',
  '/shared/rtg-world-start.css', '/shared/rtg-world-start.js',
  '/shared/rtg-route-memory-core.js', '/shared/rtg-route-memory.js',
  '/shared/rtg-heritage-transition.js', '/shared/rtg-action-dock.js', '/shared/rtg-edge-preferences.js', '/shared/rtg-heritage-registry.js',
  '/shared/rtg-heritage-components.js', '/shared/rtg-intelligence.css', '/shared/rtg-intelligence-shell.css',
  '/shared/rtg-operation.js', '/shared/rtg-side-sheet.js',
  '/shared/rtg-heritage.css', '/shared/rtg-heritage-materials.css',
  '/shared/rtg-warm-details.css', '/shared/rtg-personal-images.css',
  '/shared/rtg-heritage-adapters.css', '/shared/rtg-heritage-experiences.css', '/shared/rtg-heritage-components.css',
  '/shared/rtg-editorial-v4.css', '/shared/rtg-editorial-v4-model.js', '/shared/rtg-editorial-v4-header.js', '/shared/rtg-editorial-v4.js',
  '/shared/rtg-simple.css', '/shared/rtg-world-screen.css',
  '/shared/rtg-heritage-motion.css', '/shared/rtg-heritage-motion.js',
  '/shared/rtg-continue-key.css', '/shared/rtg-continue-key-core.js',
  '/shared/rtg-continue-key.js', '/shared/rtg-heritage-order.js',
  '/shared/randen.js', '/shared/rtg-edge-worlds.js', '/shared/rtg-edge-icons.js',
  '/shared/rtg-edge-library.js', '/shared/rtg-edge-system.js', '/shared/rtg-edge-system.css',
  '/shared/rtg-edge-2-loader.js', '/shared/rtg-edge-2-context.js', '/shared/rtg-edge-command.js',
  '/shared/rtg-edge-2.js', '/shared/rtg-edge-2.css',
  '/shared/experience-handoff.js', '/shared/rtg-adaptive-edge-loader.js', '/shared/rtg-adaptive-edge-core.js', '/shared/rtg-adaptive-edge-controls.js', '/shared/rtg-adaptive-edge-input.js', '/shared/rtg-adaptive-edge-surface.js', '/apps/muziek-edge.js', '/shared/rtg-edge-pages.js', '/shared/rtg-communication-surface.css', '/shared/rtg-communication-surface.js', '/shared/adaptief/grammatica.js',
  '/shared/rtg-adaptive-edge-services.js', '/shared/rtg-adaptive-edge-visual.js', '/shared/rtg-adaptive-edge-cinema.js', '/shared/rtg-adaptive-edge.js', '/shared/rtg-adaptive-edge-signals.js', '/shared/rtg-adaptive-edge.css',
  '/shared/edge/actiestaat.js', '/shared/edge/blikveld-hoofdactie.js', '/shared/edge/blikveld.js',
  '/images/worlds/heritage/living-heritage-v2.jpg',
  '/images/worlds/heritage/travel-heritage-v2.jpg',
  '/images/worlds/heritage/work-heritage-v2.jpg',
  '/images/worlds/heritage/foundation-heritage-v2.jpg',
  '/fonts/aFTQ7PxzY382XsXX63LUYJSKSKjWXFBP.woff2',
  '/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7W0Q5nw.woff2',
  /* Pasquery's hebben eigen betekenis: cache het exacte adres, ook offline. */
  '/apps/app.html?pas=rtg', '/apps/app.html?pas=lifestyle', '/apps/app.html?pas=business',
  '/apps/app-main.js', '/apps/spelen.html', '/shared/verbinding.js',
  '/shared/interface/second-screen.css', '/shared/interface/workspace-components.css', '/shared/interface/second-screen-personal.css', '/shared/interface/workspace-empty.js', '/shared/interface/second-screen-modules.js',
  '/shared/interface/modules/context.js', '/shared/interface/modules/work-view.js', '/shared/interface/modules/work-edge.js', '/shared/interface/modules/work.js',
  '/shared/interface/second-screen.js', '/shared/interface/second-screen-personal.js', '/manifest.webmanifest', '/icon.svg',
  '/shared/i18n.js',
  '/shared/taalschil/zh.json', '/shared/taalschil/hi.json', '/shared/taalschil/es.json',
  '/shared/taalschil/ar.json', '/shared/taalschil/bn.json', '/shared/taalschil/pt.json',
  '/shared/taalschil/ru.json', '/shared/taalschil/ja.json', '/shared/taalschil/fr.json',
  '/shared/taalschil/en.json'];

importScripts('/shared/sw-response-cache.js', '/shared/sw-pass-assets.js', '/shared/sw-edge-assets.js');
self.RTGPassAssets(CACHE);

self.addEventListener('install', e => {
  e.waitUntil(self.RTGEdgeAssets(CACHE, SHELL));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('rtg-app-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => caches.open(CACHE)).then(c => c.keys().then(k => Promise.all(k.filter(r => r.url.includes('/media/')).map(r => c.delete(r))))) // B4
  );
  self.clients.claim();
});
// Wie de claim hierboven miste omdat hij net laadde, vraagt hem zelf (shared/basis.js).
self.addEventListener('message', e => { if (e.data && e.data.type === 'rtg-neem-over') e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || e.request.headers.has('authorization') || url.origin !== location.origin || url.pathname.includes('/api/') || url.pathname.startsWith('/media/') || url.pathname.startsWith('/appcel/')) return;
  const bewaar = res => self.RTGCacheResponse(CACHE, e.request, res);
  // Iconen en manifests veranderen zelden: die mogen uit de cache komen.
  const staticAsset = /^\/(icons|manifests)\//.test(url.pathname) || url.pathname === '/icon.svg';
  e.respondWith(
    staticAsset
      ? caches.match(e.request).then(hit => hit ||
          fetch(e.request).then(bewaar)).catch(() => Response.error())

      : fetch(new Request(e.request, { cache: 'no-cache' })).then(bewaar).catch(() => {
          /* Alleen een vingerafdruk op JS/CSS mag naar het kale, vooraf
             gecachete adres terugvallen. Query's als ?magnaat=1, ?bel= en
             ?pas= zijn semantische documenten en mogen nooit worden gealiasd. */
          const vinger = /\.(?:js|css)$/.test(url.pathname) && url.searchParams.has('v') &&
            Array.from(url.searchParams.keys()).every(k => k === 'v');
          return caches.match(e.request).then(hit => hit || (vinger ? caches.match(url.pathname) : null)).then(hit => {
            if (hit) return hit;
            // Alleen paginanavigatie valt terug op app.html, nooit scripts of fetches.
            if (e.request.mode === 'navigate' && !url.search) return caches.match('/apps/app.html');
            return Response.error();
          });
        })
  );
});

/* Alleen een scherm van dit huis; al het andere wordt het beginscherm. */
const intern = u => (typeof u === 'string' && /^\/apps\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.html(?:[?#][A-Za-z0-9_=&%.\/#-]*)?$/.test(u) ? u : '/apps/app.html');

/* Push-notificatie: toont een systeemmelding, ook als de app dicht is. */
self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) {}
  const title = data.title || 'Rahul Travel Group';
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    // icon is soms een glyf-naam; een OS-melding wil een URL
    icon: /^\//.test(data.icon || '') ? data.icon : '/icon.svg',
    badge: '/icon.svg',
    tag: data.tag,
    data: { url: intern(data.url) }
  }));
});

/* Tik op de melding opent (of focust) de app. */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const doel = intern(e.notification.data && e.notification.data.url);
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
      /* Staat de app al open, dan gaat dat venster naar het onderwerp. Lukt dat
         niet (een venster dat deze worker niet beheert), dan opent er een nieuw. */
      const c = list.find(x => x.url.includes('/apps/app.html') && 'focus' in x);
      if (!c) return self.clients.openWindow(doel);
      if (doel === '/apps/app.html') return c.focus();
      try { const er = await c.focus(); return await (er || c).navigate(doel); }
      catch (fout) { return self.clients.openWindow(doel); }
    })
  );
});
