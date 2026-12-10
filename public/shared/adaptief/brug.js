/* DE BRUG OVER DE FRAME-GRENS. Alleen dezelfde herkomst en het actieve blad
   mogen de Edge-context publiceren. Het domein voert uit; de schil weegt.
   Een opdracht bindt aan het gepubliceerde leesmoment, nooit aan een later blad.
   postMessage is geen succes: dat volgt pas na het antwoord van de uitvoerder. */
(function (w, d) {
  'use strict';
  var A = w.RTGAdaptief;
  if (!A) return;
  var HERKOMST = w.location.origin, MERK = 'rtg-adaptief';

  function plat(c) {
    return { id: c.id, naam: c.naam, label: c.label || c.naam, groep: c.groep,
      primair: !!c.primair, telefoon: c.vormen.telefoon, tablet: c.vormen.tablet,
      bureau: c.vormen.bureau, stem: c.vormen.stem, gewicht: c.gewicht || 'licht',
      verhinderd: c.verhinderd || null, herstel: c.herstel || null, effect: c.effect || null };
  }
  function platteStaat(staat) {
    var uit = {};
    Object.keys(staat || {}).forEach(function (id) {
      var s = staat[id] || {}, kopie = {};
      Object.keys(s).forEach(function (k) {
        if (typeof s[k] === 'function') { if (k === 'ongedaan') kopie.kanOngedaan = true; return; }
        kopie[k] = s[k];
      });
      uit[id] = kopie;
    });
    return uit;
  }
  function extraVan(extra) {
    var e = extra || {}, uit = {};
    if (typeof e.reden === 'string') uit.reden = e.reden.slice(0, 400);
    if (typeof e.gewicht === 'string') uit.gewicht = e.gewicht;
    if (e.bevestigd === true) uit.bevestigd = true;
    return uit;
  }
  function zend(venster, bericht) {
    try { venster.postMessage(Object.assign({ merk: MERK }, bericht), HERKOMST); return true; }
    catch (e) { return false; }
  }

  if (w.parent && w.parent !== w) {
    var documentId = w.RTGId('edge-blad');
    var teller = 0, gepubliceerd = '', bindingen = {}, behandeld = [], herstel = {};
    function zendContext(ctx) {
      gepubliceerd = documentId + ':' + (++teller);
      bindingen = {};
      var caps = (ctx.acties || []).map(function (id) {
        var c = A.capability(id);
        if (c && A.binding) bindingen[id] = A.binding(id);
        return c ? plat(c) : null;
      }).filter(Boolean);
      zend(w.parent, { soort: 'context', versie: gepubliceerd, caps: caps,
        ctx: { bron: ctx.bron, titel: ctx.titel, acties: ctx.acties,
          selectie: ctx.selectie, staat: platteStaat(ctx.staat), rail: ctx.rail || [],
          object: ctx.object || null, activiteit: ctx.activiteit || '' } });
    }
    A.opContext(zendContext);
    w.addEventListener('message', function (e) {
      if (e.origin !== HERKOMST || e.source !== w.parent) return;
      var m = e.data;
      if (!m || m.merk !== MERK) return;
      if (m.soort === 'meld') { zendContext(A.context()); return; }
      if (m.soort !== 'doe' && m.soort !== 'ongedaan') return;
      var id = String(m.id || ''), vraag = String(m.vraag || '');
      if (!vraag || behandeld.indexOf(vraag) !== -1) return;
      behandeld.push(vraag); if (behandeld.length > 64) behandeld.shift();
      function antwoord(ok) { zend(w.parent, { soort: 'resultaat', vraag: vraag, ok: ok === true }); }
      var b = bindingen[id], terug = m.soort === 'ongedaan' && herstel[m.uitvoering];
      if (m.soort === 'doe' && (!m.versie || m.versie !== gepubliceerd || !b || !b.geldig())) { antwoord(false); return; }
      if (m.soort === 'ongedaan' && (!terug || terug.id !== id || !terug.binding.eigenaarGeldig())) { antwoord(false); return; }
      var st = (A.context().staat || {})[id], undo = st && st.ongedaan, cap = A.capability(id), result;
      try {
        if (m.soort === 'doe') { result = A.doe(id, extraVan(m.extra), { gewogen: true }); }
        else { delete herstel[m.uitvoering]; result = terug.doe(); }
        Promise.resolve(result).then(function (ok) {
          if (ok !== false && m.soort === 'doe' && typeof undo === 'function' && cap && cap.herstel !== 'compensatie') {
            herstel[vraag] = { id: id, binding: b, doe: undo };
            var sleutels = Object.keys(herstel); if (sleutels.length > 32) delete herstel[sleutels[0]];
          }
          antwoord(ok !== false);
        }, function () { antwoord(false); });
      } catch (x) { antwoord(false); }
    });
    w.addEventListener('pagehide', function () {
      zend(w.parent, { soort: 'weg' });
    });
    return;
  }

  var bron = null, leesmoment = '', volgnummer = 0, wacht = {};
  function actiefFrame() {
    var p = d.querySelector('#rtgCommand :is(.cmd-pane,.ds-command-pane).actief iframe');
    return p || null;
  }
  function frameVan(venster) {
    var fr = d.querySelectorAll('#rtgCommand :is(.cmd-pane,.ds-command-pane) iframe');
    for (var i = 0; i < fr.length; i++) if (fr[i].contentWindow === venster) return fr[i];
    return null;
  }
  function vraagAan(frame, venster, bericht, klaar) {
    return new Promise(function (resolve) {
      var vraag = 'edge-' + (++volgnummer);
      var timer = w.setTimeout(function () { delete wacht[vraag]; resolve(false); }, 30000);
      wacht[vraag] = { frame: frame, venster: venster, klaar: function (ok) {
        w.clearTimeout(timer); delete wacht[vraag]; if (ok && klaar) klaar(vraag); resolve(ok);
      } };
      if (!zend(venster, Object.assign({}, bericht, { vraag: vraag }))) wacht[vraag].klaar(false);
    });
  }
  function vergeet(frame) {
    Object.keys(wacht).forEach(function (vraag) { if (wacht[vraag].frame === frame) wacht[vraag].klaar(false); });
  }
  w.addEventListener('message', function (e) {
    if (e.origin !== HERKOMST) return;
    var m = e.data;
    if (!m || m.merk !== MERK) return;
    var frame = frameVan(e.source);
    if (!frame) return;
    if (m.soort === 'resultaat') {
      var open = wacht[m.vraag];
      if (open && open.frame === frame && open.venster === e.source) open.klaar(m.ok === true);
      return;
    }
    if (m.soort === 'weg') { vergeet(frame); if (frame === bron) { bron = null; leesmoment = ''; A.wisContext(); } return; }
    if (m.soort !== 'context' || frame !== actiefFrame()) return;
    bron = frame; leesmoment = m.versie || '';
    var versie = leesmoment, venster = e.source, uitvoeringen = {};
    function geldig() { return !!versie && bron === frame && frame === actiefFrame() &&
      frame.isConnected !== false && frame.contentWindow === venster && leesmoment === versie; }
    (m.caps || []).forEach(function (c) {
      A.declareer({ id: c.id, naam: c.naam, label: c.label, groep: c.groep, primair: c.primair,
        telefoon: c.telefoon, tablet: c.tablet, bureau: c.bureau, stem: c.stem,
        gewicht: c.gewicht, verhinderd: c.verhinderd, herstel: c.herstel, effect: c.effect,
        doe: function (extra) {
          if (!geldig()) return false;
          return vraagAan(frame, venster, { soort: 'doe', id: c.id, versie: versie, extra: extraVan(extra) },
            function (vraag) { uitvoeringen[c.id] = vraag; });
        } });
    });
    var ctx = m.ctx || {};
    /* Een host die zelf data-rtg-context-bron draagt blijft eigenaar van zijn
       context. De actieve iframe levert handelingen en staat, maar mag de
       contextbron van het scherm niet terugzetten naar `blad`. */
    var eigenBron = d.body && d.body.getAttribute('data-rtg-context-bron');
    if (eigenBron) ctx = Object.assign({}, ctx, { bron: eigenBron, titel: d.title || ctx.titel });
    Object.keys(ctx.staat || {}).forEach(function (id) {
      if (!ctx.staat[id] || !ctx.staat[id].kanOngedaan) return;
      /* Herstel gebruikt de functie van de uitgevoerde handeling, niet de nieuwe
         selectie. Het blad en de sessie moeten nog dezelfde zijn. */
      ctx.staat[id].ongedaan = function () {
        if (!uitvoeringen[id] || frame.isConnected === false || frame.contentWindow !== venster) return false;
        var uitvoering = uitvoeringen[id]; delete uitvoeringen[id];
        return vraagAan(frame, venster, { soort: 'ongedaan', id: id, uitvoering: uitvoering });
      };
    });
    A.context(ctx);
  });

  w.RTGAdaptiefBrugSync = function () {
    var actief = actiefFrame();
    if (bron && (bron !== actief || !bron.isConnected)) { bron = null; leesmoment = ''; A.wisContext(); }
    if (actief && actief.contentWindow) zend(actief.contentWindow, { soort: 'meld' });
  };
})(window, document);
