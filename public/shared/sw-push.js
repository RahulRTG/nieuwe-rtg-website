/* De push van de app-schil: de melding tonen, en bij een tik het onderwerp openen. Geladen door
   public/sw.js; hoort bij server/opzet/push.js en server/lib/meldingsdoel.js. */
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
