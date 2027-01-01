/* Communicatiedeuren: bestaande eigenaren houden berichten, media en geld. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R) return;
  R.edgeCommunicatie = function (host, keuze, avatar, rahul, inhoud, edge) {
    var el = R.hulp.el, foundation = d.body.dataset.rtgWorld === 'foundation';
    var deuren = [
      ['contacten', 'Berichten', foundation ? '/apps/foundation/vrienden.html' : '/apps/comm.html', 'Uw contacten en gesprekken'],
      ['mail', 'RTmail', '/apps/rtmail.html', 'Uw postvak'],
      ['groepen', 'Groepen', '/apps/genootschap.html', 'Uw besloten genootschappen'],
      ['sociaal', 'Social', '/apps/salon.html', 'De Salon'],
      ['krant', 'Kranten', '/apps/krant.html', 'RTG Krant'],
      ['bellen', 'Videogesprek', '/apps/meet.html', 'RTG Meet'],
      ['betalen', 'Betalen', '/apps/pay.html', 'RTG Pay']
    ];
    if (foundation) deuren = deuren.slice(0, 1);
    deuren.slice(1).forEach(function (x) { var o = el('option', '', { value: x[0] }); o.textContent = x[1]; keuze.appendChild(o); });
    host.querySelector('label[for="dsEdgeOntvanger"]').textContent = 'Gesprek of dienst';
    var nav = el('nav', 'ds-edgewerk__kanalen', { 'aria-label': 'Communicatie' });
    var meer = el('button', '', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'dsEdgeDiensten' }); meer.textContent = 'Meer';
    var diensten = el('div', 'ds-edgewerk__diensten', { id: 'dsEdgeDiensten', 'aria-label': 'Communicatiediensten' }); diensten.hidden = true;
    function knop(id, naam, plek) {
      var b = el('button', '', { type: 'button', 'data-kanaal': id, 'aria-pressed': 'false' }); b.textContent = naam;
      b.addEventListener('click', function () { keuze.value = id; keuze.dispatchEvent(new Event('change')); }); plek.appendChild(b);
    }
    knop('rahul', 'Rahul', nav); knop('contacten', 'Berichten', nav);
    if (!foundation) { nav.appendChild(meer); deuren.slice(1).forEach(function (x) { knop(x[0], x[1], diensten); }); }
    meer.addEventListener('click', function () { diensten.hidden = !diensten.hidden; meer.setAttribute('aria-expanded', String(!diensten.hidden)); });
    diensten.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); diensten.hidden = true; meer.setAttribute('aria-expanded', 'false'); meer.focus(); } });
    host.querySelector('.ds-edgewerk__ontvanger').after(nav, diensten);
    var kaders = new Map();
    function wissel() {
      var id = keuze.value, eigen = id === 'rahul', deur = deuren.find(function (x) { return x[0] === id; });
      if (!eigen && !deur) return;
      if (!eigen && edge.dataset.dsEdgeStand === 'balk') R.edgePresentatie.open('paneel');
      host.dataset.kanaal = id; rahul.hidden = !eigen; inhoud.hidden = eigen;
      avatar.textContent = eigen ? 'R' : deur[1].slice(0, 1);
      diensten.hidden = true; meer.setAttribute('aria-expanded', 'false');
      host.querySelectorAll('[data-kanaal]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.kanaal === id)); });
      kaders.forEach(function (frame, key) { frame.hidden = key !== id; });
      if (eigen) return;
      if (!kaders.has(id)) {
        var frame = el('iframe', 'ds-edgewerk__kader', { src: deur[2] + '?embed=1', title: deur[3], 'data-communicatie': id });
        if (id === 'contacten' || id === 'bellen') frame.allow = 'microphone; camera; fullscreen';
        kaders.set(id, frame); inhoud.appendChild(frame);
      }
      kaders.get(id).hidden = false;
    }
    keuze.addEventListener('change', wissel); wissel();
    return { open: function (id) { if (!deuren.some(function (x) { return x[0] === id; })) return; keuze.value = id; wissel(); }, wis: function () { kaders.forEach(function (frame) { frame.remove(); }); kaders.clear(); keuze.value = 'rahul'; wissel(); } };
  };
}(window, document));
