/* Identity en Session Runtime. Alleen deze grens leest het bestaande
   ledentoken; modules zien actor- en sessiecontext, nooit credentials. */
(function (w) {
  'use strict';
  w.RTGIdentityRuntime = function (opties) {
    var o = opties || {}, key = o.tokenKey || 'rtg_member_token';
    function token() { try { return w.localStorage.getItem(key) || ''; } catch (e) { return ''; } }
    var gestartMet = token();
    function sameSession() { return !!gestartMet && token() === gestartMet; }
    function ended(sent) { var e = new Error('signed-out'); e.status = 401; e.outcome = sent ? 'unknown' : 'blocked'; return e; }
    function request(url, body, extra) {
      if (!/^\/api\//.test(String(url || ''))) return Promise.reject(new Error('Een module mag alleen RTG-API-paden opvragen.'));
      if (!sameSession()) return Promise.reject(ended(false));
      return w.fetch(url, { method: 'POST', credentials: 'same-origin', signal: extra && extra.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gestartMet }, body: JSON.stringify(body || {}) }).then(function (r) {
        return r.json().then(function (j) {
          if (!sameSession()) throw ended(true);
          if (!r.ok) { var e = new Error(j.error || 'request-failed'); e.status = r.status; throw e; }
          return j;
        });
      });
    }
    function actor() { var a = typeof o.actor === 'function' ? o.actor() : o.actor;
      return a || { id: token() ? 'current-member' : 'anonymous', type: token() ? 'member' : 'anonymous' }; }
    return { authenticated: function () { return !!token(); }, actor: actor,
      sameSession: sameSession, request: request,
      headers: function () { return sameSession() ? { Authorization: 'Bearer ' + gestartMet } : {}; } };
  };
  w.RTGSessionRuntime = function (opties) {
    var o = opties || {}, identity = o.identity, listeners = [];
    function snapshot() { return { online: !w.navigator || w.navigator.onLine !== false,
      authenticated: !!(identity && identity.authenticated()), activeDevice: o.deviceId || null }; }
    function changed() { var s = snapshot(); listeners.slice().forEach(function (fn) { try { fn(s); } catch (e) {} }); }
    if (w.addEventListener) { w.addEventListener('online', changed); w.addEventListener('offline', changed); }
    return { snapshot: snapshot, subscribe: function (fn) { listeners.push(fn); return function () {
      var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }, destroy: function () {
      if (w.removeEventListener) { w.removeEventListener('online', changed); w.removeEventListener('offline', changed); } listeners.length = 0;
    } };
  };
})(window);
