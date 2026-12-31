/* Native widget lifecycle acknowledgements come from the owner. */
(function (w, d) {
  'use strict';
  if (w.RTGWidgetOwner) return;
  var mounted = new Set(), serial = 0;
  function target(app) {
    if (!app || !app.owner || !app.owner.capability || !app.connection || app.connection.kind !== 'owner-surface') return null;
    try {
      var u = new URL(app.connection.url, w.location.origin);
      if (app.connection.url !== app.url || u.origin !== w.location.origin || !/^\/apps\/[a-z0-9_/-]+\.html$/.test(u.pathname)) return null;
      return u;
    } catch (e) { return null; }
  }
  function session() { try { return w.RTGDs && typeof w.RTGDs.sessie === 'function' ? w.RTGDs.sessie() : null; } catch(e) { return null; } }
  function budget() { return w.navigator && w.navigator.deviceMemory <= 2 ? 1 : 2; }
  function managed(app, root, adapter) {
    var R = w.RTGDs, dead = false, busy = false, pausePending = false, identity = session();
    var manager = R.edgeLevensloop({ memory: w.navigator.deviceMemory, cores: w.navigator.hardwareConcurrency });
    var key = app.id + ':' + (++serial), surface = d.createElement('div'), tools = d.createElement('div'), status = d.createElement('p');
    tools.className = 'wd-owner-tools'; status.setAttribute('role', 'status');
    root.dataset.widgetConnection = 'owner-surface'; root.dataset.state = 'idle';
    function button(text, fn) { var b=d.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',fn);tools.appendChild(b);return b; }
    function open() {
      if (dead || busy) return;
      if (identity !== null && identity !== session()) { reset(); return; }
      if (mounted.has(api)) { var f=surface.querySelector('iframe');if(f)f.focus();return; }
      if (mounted.size >= budget()) { status.textContent='Sluit eerst een geopende widget.';return; }
      busy=true;mounted.add(api);root.dataset.state='opening';
      manager.set(key,'actief').then(function () {
        if(!current())return; start.hidden=true;end.hidden=false;root.dataset.state='owner';status.textContent='Uw werk blijft bij '+app.name+'.';
      }).catch(function () { mounted.delete(api);if(!current())return;status.textContent='Openen lukt niet. Uw bewaarde werk blijft beschikbaar.'; })
        .finally(function () { busy=false;if(pausePending){pausePending=false;if(d.hidden)pause();} });
    }
    function current(){if(identity!==null&&identity!==session())reset();return !dead;}
    function pause() {
      if(dead||busy||!mounted.has(api))return Promise.resolve();
      busy=true;
      return manager.set(key,'inactief').then(function () {
        if(!current())return;mounted.delete(api);root.dataset.state='paused';start.hidden=false;end.hidden=true;
        status.textContent='Werk bewaard. Open de widget om verder te gaan.';
      }).catch(function () { if(!current())return;status.textContent='Uw werk blijft open: bewaren of pauzeren is nog niet bevestigd.'; })
        .finally(function () { busy=false;pausePending=false; });
    }
    var start=button('Werk in '+app.name,open);
    var expand=button('Vergroot werkvlak',function(){expand.setAttribute('aria-pressed',String(root.toggleAttribute('data-owner-expanded')));});
    expand.setAttribute('aria-pressed','false');
    var end=button('Sluit werkvlak',pause);end.hidden=true;
    root.append(tools,status,surface);
    manager.register(key,{version:1,create:function(receipt){return adapter.create(surface,receipt);}});
    function visibility(){if(!d.hidden){pausePending=false;return;}if(busy){pausePending=true;return;}pause();}
    function leaving(e){if(mounted.has(api)&&!adapter.checkpoint(surface.querySelector('iframe')).saved){e.preventDefault();e.returnValue='';}}
    function reset(e){if(e&&e.type==='storage'&&e.key!==null&&!/(?:token|sessie|session)/i.test(e.key||''))return;if(e&&identity!==null&&identity===session())return;api.destroy();status.textContent='Sessie gewijzigd. Open uw werkruimte opnieuw.';}
    w.addEventListener('storage',reset);w.addEventListener('rtf-session-changed',reset);w.addEventListener('pageshow',reset);w.addEventListener('beforeunload',leaving);d.addEventListener('visibilitychange',visibility);
    var api={open:open,hold:function(text){status.textContent=text;},active:function(){return !dead&&(busy||mounted.has(api));},destroy:function(){
      if(dead)return;dead=true;mounted.delete(api);
      // Intrekking wist het document meteen; de bestaande manager ruimt de owner op.
      surface.textContent='';manager.reset().catch(function(){});
      w.removeEventListener('storage',reset);w.removeEventListener('rtf-session-changed',reset);w.removeEventListener('pageshow',reset);w.removeEventListener('beforeunload',leaving);d.removeEventListener('visibilitychange',visibility);
    }};
    return api;
  }
  function create(app, root) {
    var url = target(app), frame = null, dead = false, identity = session();
    if (!url) throw new Error('widget-owner-invalid');
    var R=w.RTGDs, adapter=R&&R.edgeAansluitingen&&R.edgeAansluitingen[app.id];
    if(R&&R.edgeLevensloop&&adapter&&typeof adapter.checkpoint==='function')return managed(app,root,adapter);
    if (!url.search && !url.hash && w.location.pathname === url.pathname) url = new URL(w.location.href);
    var required = app.connection.requires || [], context = null;
    if (required.some(function (key) { return !url.searchParams.get(key); })) {
      var label = d.createElement('label'); label.textContent = 'Link naar uw gekozen app';
      context = d.createElement('input'); context.type = 'url'; context.autocomplete = 'off';
      context.placeholder = w.location.origin + app.url + '?app=…'; label.appendChild(context); root.appendChild(label);
    }
    root.dataset.widgetConnection = 'owner-surface'; root.dataset.state = 'idle';
    var tools = d.createElement('div'), status = d.createElement('p');
    tools.className = 'wd-owner-tools'; status.className = 'wd-owner-status'; status.setAttribute('role', 'status');
    function button(text, fn) { var b = d.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', fn); tools.appendChild(b); return b; }
    function close() {
      if (frame) frame.remove(); frame = null; mounted.delete(api);
      w.removeEventListener('beforeunload', leaving);
      root.dataset.state = 'idle'; root.removeAttribute('data-owner-expanded');
      start.hidden = false; end.hidden = true; expand.hidden = true; expand.setAttribute('aria-pressed', 'false');
    }
    function open() {
      if (dead) return;
      if (identity !== null && identity !== session()) reset();
      if (frame) { frame.focus(); return; }
      if (context) {
        try { var chosen = new URL(context.value, w.location.origin);
          if (chosen.origin !== url.origin || chosen.pathname !== url.pathname || required.some(function (key) { return !chosen.searchParams.get(key); })) throw new Error('context');
          url = chosen;
        } catch (e) { status.textContent = 'Open uw gekozen app vanuit de App Store en gebruik de link van die app.'; return; }
      }
      if (mounted.size >= budget()) { status.textContent = 'Sluit eerst een geopende widget. Uw werk blijft daar behouden.'; return; }
      url.searchParams.set('embed', '1');
      var nativeFrame = document.createElement('iframe');
      nativeFrame.src = url.pathname + url.search + url.hash;
      frame = nativeFrame; frame.className = 'wd-owner-frame'; frame.title = app.name;
      frame.setAttribute('allow', 'microphone; camera; fullscreen');
      if (w.RTGMedia && w.RTGMedia.kader) w.RTGMedia.kader(frame);
      var loading = frame;
      // Do not infer success, permission, save or readiness from iframe load.
      frame.addEventListener('load', function () { if (!dead && frame === loading) { root.dataset.state = 'owner'; status.textContent = 'Bewaar uw wijzigingen voordat u dit werkvlak sluit.'; } });
      frame.addEventListener('error', function () { if(dead||frame!==loading)return;status.textContent = 'De app kon niet laden. Sluit deze widget om opnieuw te openen.'; });
      mounted.add(api); root.dataset.state = 'opening'; status.textContent = 'App openen…';
      w.addEventListener('beforeunload', leaving);
      root.appendChild(frame); start.hidden = true; end.hidden = false; expand.hidden = false;
    }
    var start = button('Werk in ' + app.name, open);
    var expand = button('Vergroot werkvlak', function () { var large = root.toggleAttribute('data-owner-expanded'); expand.setAttribute('aria-pressed', String(large)); });
    expand.setAttribute('aria-pressed', 'false'); expand.hidden = true;
    var end = button('Sluit werkvlak', function () {
      if (!w.confirm('Sluit dit werkvlak? Bewaar uw werk eerst in de app. Niet-opgeslagen invoer kan verloren gaan.')) return;
      close(); status.textContent = 'Werkvlak gesloten.'; start.focus();
    }); end.hidden = true;
    status.textContent = 'Open uw eigen werk, hier binnen bereik.';
    root.append(tools, status);
    function storage(e) { if (e.key === null || /(?:token|sessie|session)/i.test(e.key || '')) reset(e); }
    function reset(e) { if(e&&identity!==null&&identity===session())return;identity=session();close(); status.textContent = 'Sessie gewijzigd. Open de app opnieuw met uw huidige toegang.'; }
    w.addEventListener('storage', storage); w.addEventListener('rtf-session-changed', reset); w.addEventListener('pageshow', reset);
    function leaving(e) {
      // Een native document heeft nog geen duurzaam owner-checkpoint. Bescherm
      // verlaten, zonder formulierinhoud te lezen of bewaring te suggereren.
      if (!frame) return;
      e.preventDefault(); e.returnValue = '';
    }
    var api = { open: open, hold: function (text) { status.textContent = text; }, active: function () { return !!frame; }, destroy: function () {
      dead = true; close(); w.removeEventListener('storage', storage); w.removeEventListener('rtf-session-changed', reset); w.removeEventListener('pageshow', reset); w.removeEventListener('beforeunload', leaving);
    } };
    return api;
  }
  w.RTGWidgetOwner = { supports: function (app) { return !!target(app); }, create: create };
})(window, document);
