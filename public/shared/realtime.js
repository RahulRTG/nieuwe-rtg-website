/* RTG realtime, gedeeld door het website-portaal en de app.
   - live updates via Server-Sent Events (schermen werken bij zonder refresh)
   - notificaties (in-app belletje + systeemmelding als het scherm open is)
   - web-push registratie (systeemmelding als het scherm dicht is) */

(function(){
  function b64ToUint8(base64){
    const pad = '='.repeat((4 - base64.length % 4) % 4);
    const s = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(s);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  window.RTGRealtime = {
    token: null,
    notifications: [],
    onSync: null,
    onChange: null,
    source: null,

    async start(token, opts){
      this.token = token;
      this.onSync = opts.onSync || null;
      this.onChange = opts.onChange || null;
      this.onSocial = opts.onSocial || null;
      this.onCall = opts.onCall || null;
      this.onBezorg = opts.onBezorg || null;
      this.onOntmoetSignaal = opts.onOntmoetSignaal || null;
      try {
        const r = await fetch('/api/notifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token }
        });
        const d = await r.json();
        this.notifications = d.notifications || [];
      } catch (e) {}
      if (this.onChange) this.onChange();
      this._connect();
      return this.notifications;
    },

    _connect(){
      if (!window.EventSource) return;
      try { this.source = RTGStroom.open('/api/stream', { token: this.token }); }
      catch (e) { return; }
      this.source.addEventListener('sync', e => {
        const d = JSON.parse(e.data);
        // Tweede argument bewaart de bestaande scope-callback en maakt tegelijk
        // gerichte live-schermen mogelijk (bijv. één Magnaat-teamkamer).
        if (this.onSync) this.onSync(d.scope, d);
      });
      this.source.addEventListener('notify', e => {
        const n = JSON.parse(e.data);
        this.notifications.unshift(n);
        if (this.onChange) this.onChange(n);
        this._foreground(n);
      });
      // Salon-connecties: verzoeken en berichten tussen leden
      this.source.addEventListener('social', e => {
        if (this.onSocial) this.onSocial(JSON.parse(e.data));
      });
      // bellen en videobellen: WebRTC-signalen tussen leden
      this.source.addEventListener('call', e => {
        if (this.onCall) this.onCall(JSON.parse(e.data));
      });
      // de ophaal/bezorgdienst: bezorger, GPS/ETA en statusstappen
      this.source.addEventListener('bezorg', e => {
        if (this.onBezorg) this.onBezorg(JSON.parse(e.data));
      });
      // Salon-ontmoetingen: WebRTC-signaal voor live meekijken bij een SOS
      this.source.addEventListener('ontmoeting-signaal', e => {
        if (this.onOntmoetSignaal) this.onOntmoetSignaal(JSON.parse(e.data));
      });
    },

    _foreground(n){
      if ('Notification' in window && Notification.permission === 'granted'){
        try {
          const m = new Notification(n.title, { body: n.body, icon: '/icon.svg', tag: n.id });
          m.onclick = () => { window.focus(); m.close(); this.open(n.link); };
        } catch (e) {}
      }
    },

    /* Het scherm waar een melding over gaat (server/lib/meldingsdoel.js), en alleen
       als het een scherm van dit huis is. */
    pad(link){
      return typeof link === 'string' && /^\/apps\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.html(?:[?#][A-Za-z0-9_=&%.\/#-]*)?$/.test(link) ? link : null;
    },
    /* Wijst hij naar het scherm dat al openstaat, dan is een ander anker genoeg:
       opnieuw laden zou de app onder iemands handen wegtrekken. */
    open(link){
      const p = this.pad(link);
      if (!p) return false;
      const [schoon, anker] = p.split('#');
      if (schoon === location.pathname && anker) location.hash = anker; else location.href = p;
      return true;
    },

    unread(){ return this.notifications.filter(n => !n.read).length; },

    async markRead(){
      this.notifications.forEach(n => n.read = true);
      if (this.onChange) this.onChange();
      try {
        await fetch('/api/notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + this.token }
        });
      } catch (e) {}
    },

    /* Zet push aan: vraagt toestemming en registreert een subscription.
       Geeft een status terug voor de UI. */
    async enablePush(){
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
        return 'unsupported';
      let perm = Notification.permission;
      if (perm === 'default') perm = await Notification.requestPermission();
      if (perm !== 'granted') return 'denied';
      try {
        const reg = await navigator.serviceWorker.ready;
        const { key } = await (await fetch('/api/push/key', { headers: { 'Authorization': 'Bearer ' + this.token } })).json();
        if (!key) return 'unsupported';
        let sub = await reg.pushManager.getSubscription();
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(key) });
        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + this.token },
          body: JSON.stringify({ subscription: sub })
        });
        return 'on';
      } catch (e) { return 'error'; }
    },

    pushState(){
      if (!('Notification' in window)) return 'unsupported';
      return Notification.permission === 'granted' ? 'on' : Notification.permission;
    },

    stop(){
      if (this.source){ this.source.close(); this.source = null; }
      this.notifications = [];
    }
  };
})();
