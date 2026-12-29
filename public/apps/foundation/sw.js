/* Foundation-shell: network-first met een offline vangnet. */
const CACHE = 'rtf-premium-foundation-samen-ds-3d43aae5';
const SHELL = [
  '/shared/interface/module-sdk.js',
  '/shared/interface/workspace-world-catalog.js',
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
  '/shared/interface/world-widget-live.js',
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

  '/apps/foundation/', '/apps/foundation/index.html', '/apps/foundation/campus.html',
  '/apps/foundation/samen-thuis.html', '/apps/foundation/samen-thuis.js', '/apps/foundation/samen-thuis-weergave.js',
  '/apps/foundation/geld-later.html', '/apps/foundation/geld-later.js', '/apps/foundation/geld-later-weergave.js',
  '/apps/foundation/gezondheid-welzijn.html', '/apps/foundation/gezondheid-welzijn.js', '/apps/foundation/gezondheid-welzijn-weergave.js',
  '/apps/foundation/veilig-vertrouwd.html', '/apps/foundation/veilig-vertrouwd.js', '/apps/foundation/veilig-vertrouwd-weergave.js',
  '/apps/foundation/meedoen-ontdekken.html', '/apps/foundation/meedoen-ontdekken.js', '/apps/foundation/meedoen-ontdekken-weergave.js',
  '/apps/foundation/leren.html', '/apps/foundation/leren-groei.js', '/apps/foundation/leren-groei-weergave.js', '/apps/foundation/leerpaspoort.html', '/apps/foundation/bord.html', '/apps/foundation/schrift.html',
  '/apps/foundation/cv.html', '/apps/foundation/rust.html', '/apps/foundation/reis.html',
  '/apps/foundation/geld.html', '/apps/foundation/hulpwijzer.html', '/apps/foundation/dromen.html',
  '/apps/foundation/opvoeden.html', '/apps/foundation/steun.html', '/apps/foundation/studie.html',
  '/apps/foundation/veilig.html', '/apps/foundation/pesten.html', '/apps/foundation/oppasinfo.html',
  '/apps/foundation/agenda.html', '/apps/foundation/klusjes.html',
  '/apps/foundation/keuken.html', '/apps/foundation/ochtend.html', '/apps/foundation/verjaardagen.html', '/apps/foundation/gezondheid.html',
  '/apps/foundation/overhoren.html', '/apps/foundation/schrijven.html', '/apps/foundation/projecten.html',
  '/apps/foundation/babyboek.html',
  '/apps/foundation/toetsen.html', '/apps/foundation/zakgeld.html', '/apps/foundation/kompas.html',
  '/apps/foundation/tellen.html', '/apps/foundation/kleuren.html', '/apps/foundation/memorie.html',
  '/apps/foundation/verhaaltje.html', '/apps/foundation/liedjes.html', '/apps/foundation/gevoel.html',
  '/apps/foundation/presenteren.html', '/apps/foundation/budget.html', '/apps/foundation/rechten.html',
  '/apps/foundation/mediawijs.html', '/apps/foundation/mediawijs.js', '/apps/foundation/gevoel.js',
  // de levenspas aan de gezinskant, met de gedeelde schil eronder
  '/apps/foundation/mijnbanden.html', '/shared/levenspas.js', '/shared/levenspas.css',

  '/apps/foundation/mail.html', '/apps/foundation/registreren.html',
  '/apps/foundation/contact.html', '/apps/foundation/gezin-rt.js', '/apps/foundation/werk.html', '/apps/foundation/werk-premium.css', '/apps/foundation/vrienden.html', '/apps/foundation/markt.html',

  '/apps/foundation/club.html', '/apps/foundation/klas.html',
  '/apps/foundation/beheer.html', '/apps/foundation/privacy.html',
  '/apps/foundation/onveilig.html', '/apps/foundation/wegwijzer.html', '/apps/foundation/sessie.js', '/apps/foundation/gezondheidstoestemming.js',
  '/apps/foundation/voorzijde.js', '/apps/foundation/voorzijde-weergave.js',
  '/apps/foundation/zorg.html', '/apps/foundation/zorg-hulp.js', '/apps/foundation/zorg-hulp-weergave.js',

  '/apps/foundation/speeltuin.html', '/apps/foundation/speelhal.html', '/apps/foundation/arena.html',
  '/apps/foundation/societeit.html', '/apps/foundation/bieb.html', '/apps/foundation/geloofbieb.html',
  '/apps/foundation/schoolbieb.html', '/apps/foundation/beroepen.html', '/apps/foundation/school.html',
  '/apps/foundation/magazine.html',

  '/apps/foundation/os-vrijwilliger.html', '/apps/foundation/os-deelnemer.html', '/apps/foundation/os-publiek.html',
  '/apps/foundation/os-bestuur.html',
  '/apps/foundation/os-veld.html', '/apps/foundation/os-donateur.html',
  '/apps/foundation/tekenen.js', '/apps/foundation/realtime.js', '/apps/foundation/stijl.css', '/apps/foundation/premium.css', '/apps/foundation/premium.js', '/apps/foundation/palet.js',
  '/apps/rtgschool/leer.js', '/apps/rtgschool/peiling.js', '/apps/rtgschool/examen.js', '/apps/rtgschool/bijles.js',
  '/shared/id.js', '/shared/basis.js', '/shared/rtg-world-identity.js', '/shared/rtg-adaptive-edge-visual.js', '/shared/rtg-adaptive-edge-cinema.js', '/shared/rtg-foundation-thuis-2026.css', '/shared/rtg-foundation-leren-2026.css', '/shared/rtg-foundation-samen-thuis-2026.css', '/shared/rtg-foundation-geld-later-2026.css', '/shared/rtg-foundation-gezondheid-welzijn-2026.css', '/shared/rtg-foundation-veilig-vertrouwd-2026.css',
  '/shared/rtg-foundation-hulp-2026.css', '/shared/rtg-foundation-meedoen-ontdekken-2026.css',
  '/shared/rtg-world-home.css', '/shared/rtg-world-home-copy.js', '/shared/rtg-world-home.js',
  '/images/world-homes/foundation.webp',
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
  '/images/worlds/heritage/living-heritage-v2.jpg',
  '/images/worlds/heritage/travel-heritage-v2.jpg',
  '/images/worlds/heritage/work-heritage-v2.jpg',
  '/images/worlds/heritage/foundation-heritage-v2.jpg',
  '/images/worlds/heritage/foundation-gezondheid-vandaag-v1.jpg',
  '/images/worlds/heritage/foundation-zorg-dichtbij-v1.jpg',
  '/images/worlds/heritage/foundation-veilig-vertrouwd-v1.jpg',
  '/images/worlds/heritage/foundation-meedoen-buurt-v2.jpg',
  '/images/worlds/heritage/foundation-meedoen-atelier-v1.jpg',
  '/fonts/aFTQ7PxzY382XsXX63LUYJSKSKjWXFBP.woff2',
  '/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7W0Q5nw.woff2',
  '/shared/rtg-school-shell.css', '/shared/rtg-school-session.js', '/ds/tokens.css', '/ds/componenten/accountdeur.css', '/ds/componenten/samen.css', '/shared/seizoen.js', '/shared/dagkleur.css', '/shared/verbinding.js', '/apps/geo.js', '/apps/translate.js', '/apps/util.js',
  '/manifests/foundation.webmanifest', '/icons/foundation.svg'
];

self.addEventListener('install', e => {
  // addAll is atomic and rejects repeated URLs: a failed required download keeps
  // the previous worker active, never an empty shell.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([...new Set(SHELL)])));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('rtf-premium-foundation-') && k !== CACHE).map(k => caches.delete(k))))
    // B4: privébeeld (babyboek) is no-store; wat een oudere schil cachete gaat eruit
    .then(() => caches.open(CACHE)).then(c => c.keys().then(k => Promise.all(k.filter(r => r.url.includes('/media/')).map(r => c.delete(r))))));
  self.clients.claim();
});
// Wie de claim miste, vraagt hem (basis.js).
self.addEventListener('message', e => { if (e.data?.type === 'rtg-neem-over') e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) return; // API, SSE en /media altijd live
  e.respondWith(
    fetch(e.request).then(res => {
      if (res && res.ok && url.origin === location.origin) {
        const kopie = res.clone(); caches.open(CACHE).then(c => c.put(e.request, kopie));
      }
      return res;
    }).catch(() => caches.match(e.request).then(r => {
      if (r) return r;
      // alleen een navigatie krijgt de beginpagina
      if (e.request.mode === 'navigate') return caches.match('/apps/foundation/');
      return Response.error();
    }))
  );
});
