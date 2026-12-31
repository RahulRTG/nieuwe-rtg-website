/* Eén presentatienaad voor widgets en echte dienstresultaten. Domeinen houden
   hun rechten, opslag en uitvoering; Edge leest geen willekeurige URL. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R) return;
  function eigenaar() {
    try { var top = w.top.RTGDs; return top && top.sessie() === R.sessie() ? top : R; } catch (e) { return R; }
  }
  w.RTGEdgeMoment = {
    meld: function (m) {
      var owner = eigenaar(); if (!owner.edgePresentatie || !owner.edgePresentatie.open) return false;
      var sessie = R.sessie(), open = m.open;
      return owner.edgeActiviteit.meld(Object.assign({}, m, { open: typeof open === 'function' ? function () {
        if (sessie !== R.sessie() || owner.sessie() !== sessie) return;
        var frame = w.frameElement;
        if (owner !== R && frame && frame.dataset.communicatie) owner.edgePresentatie.dienst(frame.dataset.communicatie);
        else owner.edgePresentatie.sluit();
        open();
      } : null }));
    },
    zichtbaar: function (id) { return eigenaar().edgeActiviteit.zichtbaar(id); },
    annuleer: function (id) { eigenaar().edgeActiviteit.annuleer(id); }
  };
  R.edgeBronnen = function () {
    if (w !== w.top) return;
    var snapshot = R.sessie(), controller = new AbortController(), timer, bezig = false, gestopt = false;
    var bekend = {}, geweigerd = {}, generatie = 0;
    function dienst(id) { return function () { R.edgePresentatie.dienst(id); }; }
    function pollbaar() {
      if (!R.token() || d.body.dataset.rtgWorld === 'foundation') return false;
      // Geen persoonlijke ledenpost in een afzonderlijke werk- of beheersessie.
      try { return !['rtg_sup_token','rtg_office_token','rtg_pda_token'].some(function (k) { return w.localStorage.getItem(k); }); } catch (e) { return false; }
    }
    var bronnen = [
      { id:'mail', pad:'/api/member/rtmail/inbox', lijst:function (j) { return j.berichten || []; },
        key:function (m) { return m.id; }, nieuw:function (m) { return !m.gelezen; },
        bericht:function (m) { return { soort:'mail', text:'Nieuwe e-mail · ' + (m.onderwerp || 'RTmail'), kort:'Nieuwe e-mail', belangrijk:true, open:dienst('mail') }; } },
      { id:'berichten', pad:'/api/comm/inbox', lijst:function (j) { return j.gesprekken || []; },
        key:function (m) { return m.id + ':' + m.at; }, nieuw:function (m) { return m.ongelezen > 0 && !m.stil && !m.laatsteVanMij; },
        bericht:function (m) { return { soort:'bericht', text:'Nieuw bericht · ' + (m.titel || 'Berichten'), kort:'Nieuw bericht', belangrijk:true, open:dienst('contacten') }; } },
      { id:'diensten', pad:'/api/notifications', lijst:function (j) { return j.notifications || []; },
        key:function (m) { return m.id; }, nieuw:function (m) { return !m.read; },
        bericht:function (m) { return { text:String(m.title || 'Nieuwe update'), kort:'Nieuwe update', belangrijk:!!m.urgent }; } }
    ];
    function reset() {
      generatie++; controller.abort(); controller = new AbortController(); bekend = {}; geweigerd = {}; bezig = false;
      snapshot = R.sessie(); R.edgeActiviteit.wis();
    }
    function plan() { w.clearTimeout(timer); if (!gestopt) timer = w.setTimeout(ververs, 30000); }
    async function ververs() {
      if (gestopt) return;
      if (snapshot !== R.sessie()) reset();
      if (bezig || d.hidden || !pollbaar()) { plan(); return; }
      bezig = true; var epoch = generatie, token = R.token(), signal = controller.signal;
      await Promise.all(bronnen.map(async function (bron) {
        if (geweigerd[bron.id]) return;
        var request = new AbortController(), abort = function () { request.abort(); }, timeout = w.setTimeout(abort, 10000);
        signal.addEventListener('abort', abort, { once:true });
        try {
          var response = await w.fetch(bron.pad, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:'Bearer ' + token }, body:'{}', signal:request.signal });
          if (epoch !== generatie || snapshot !== R.sessie()) return;
          if (response.status === 401 || response.status === 403) { geweigerd[bron.id] = true; return; }
          if (!response.ok) return;
          var data = await response.json();
          if (epoch !== generatie || snapshot !== R.sessie()) return;
          var lijst = bron.lijst(data), vorig = bekend[bron.id];
          if (!Array.isArray(lijst)) return;
          var sleutels = new Set(lijst.map(bron.key).filter(Boolean)); bekend[bron.id] = sleutels;
          // Eerste lezing is alleen een beginstand, geen stapel oude meldingen.
          if (!vorig) return;
          lijst.slice().reverse().forEach(function (item) {
            var key = bron.key(item);
            if (key && !vorig.has(key) && bron.nieuw(item)) w.RTGEdgeMoment.meld(Object.assign({ id:bron.id + ':' + key }, bron.bericht(item)));
          });
        } catch (e) { /* Tijdelijk offline: geen verzonnen update, volgende lezing probeert opnieuw. */ }
        finally { w.clearTimeout(timeout); signal.removeEventListener('abort', abort); }
      }));
      if (epoch === generatie) { bezig = false; plan(); }
    }
    function controle() { if (snapshot !== R.sessie()) reset(); ververs(); }
    w.addEventListener('storage', controle); w.addEventListener('focus', controle);
    d.addEventListener('visibilitychange', controle);
    w.addEventListener('rtf-session-changed', function () { reset(); plan(); });
    w.addEventListener('pagehide', function () { gestopt = true; w.clearTimeout(timer); controller.abort(); });
    w.addEventListener('pageshow', function (e) { if (e.persisted) { gestopt = false; reset(); ververs(); } });
    w.addEventListener('rtg-call-state', function (e) {
      var call = e.detail || {};
      if (call.kind !== 'incoming') { R.edgeActiviteit.annuleer('call:member'); return; }
      w.RTGEdgeMoment.meld({ id:'call:member', text:'Inkomende oproep' + (call.name ? ' · ' + call.name : ''), kort:'Inkomende oproep', bellen:true,
        open:function () { var accept = d.getElementById('ciJa'); if (accept) { var panel = d.getElementById('callIncoming'); if (panel) panel.classList.add('open'); accept.focus(); } } });
      if (w.RTGEdgeMoment.zichtbaar('call:member')) { var panel = d.getElementById('callIncoming'); if (panel) panel.classList.remove('open'); }
    });
    R.edgeBronnen.ververs = ververs;
    R.edgeBronnen.gereed = ververs();
  };
})(window, document);
