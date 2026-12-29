/* RTG Design System: een inkomend gesprek in de Edge (EDGE.md par. 15.1).

   De leden-app bezit het gesprek: transport, microfoon, camera en de knoppen
   (apps/app-main/app-main-10*.js). Dit scherm luistert alleen mee op dezelfde
   oproepstroom, zodat iemand die elders in RTG is de oproep ziet. Het gesprek
   aannemen gebeurt in de leden-app, die de oproep overneemt; weigeren gaat
   langs dezelfde route als daar. De Edge vraagt nooit zelf een microfoon.

   De stroom start pas als het scherm zichtbaar en tot rust is, en sluit zodra
   het tabblad naar achteren gaat. Wie RTG niet voor zich heeft, ziet de oproep
   hier dus niet; daar verandert dit bestand niets aan. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge || R.edgeGesprek) return;
  var h = R.hulp, el = h.el, E = R.edge, D = E.delen;
  var OVER = 'rtg.edge.oproep', GELDIG = 45000, bron = null, oproep = null, klok = 0;

  function signaal(kind, naar) {
    return w.fetch('/api/member/call', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + R.token() },
      body: JSON.stringify({ toKey: naar, kind: kind }) }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); });
  }
  function klaar() {
    w.clearTimeout(klok); oproep = null;
    if (E.huidig() === 'oproep') E.terug();
  }
  function weiger() {
    var van = oproep;
    if (!van) return;
    signaal('decline', van.from).then(klaar, function () {
      var p = el('p', 'ds-edge__bladtekst', { role: 'status' });
      p.textContent = 'Weigeren is niet doorgekomen. Probeer het opnieuw.';
      D.openBlad('Oproep', null, p);
    });
  }
  function neemOver() {
    if (!oproep) return;
    try { w.sessionStorage.setItem(OVER, JSON.stringify({ from: oproep.from, codename: oproep.codename, video: oproep.video, om: oproep.om })); }
    catch (e) { /* zonder opslag opent de app zonder de oproep; de beller hoort dat er niet is opgenomen */ }
    w.location.assign('/apps/app.html');
  }

  E.registreer('oproep', function (o) {
    var balk = D.balk(), wie = el('span', 'ds-edge__wie', { role: 'status', 'aria-live': 'assertive' });
    var naam = el('strong'), soort = el('small');
    naam.textContent = o.codename; soort.textContent = o.video ? 'Videogesprek' : 'Spraakoproep';
    wie.appendChild(naam); wie.appendChild(soort); balk.appendChild(wie);
    var nee = el('button', 'ds-edge__antwoord', { type: 'button', 'data-ds-edge': 'weiger' });
    nee.textContent = 'Weigeren'; nee.addEventListener('click', weiger);
    var ja = el('button', 'ds-edge__antwoord ds-edge__antwoord--ja', { type: 'button', 'data-ds-edge': 'neem' });
    ja.textContent = 'Naar het gesprek'; ja.addEventListener('click', neemOver);
    balk.appendChild(nee); balk.appendChild(ja);
  });

  function op(s) {
    if (!s || !s.from) return;
    if (s.kind === 'ring') {
      if (oproep) return;
      oproep = { from: String(s.from), codename: String(s.codename || 'Een contact').slice(0, 60), video: !!s.video, om: Date.now() };
      if (R.edgeScherm) R.edgeScherm.sluit();
      E.modus('oproep', oproep);
      klok = w.setTimeout(klaar, GELDIG);
    } else if (oproep && s.from === oproep.from && /^(?:hangup|decline|busy)$/.test(s.kind)) klaar();
  }

  function sluit() { if (bron) { bron.close(); bron = null; } }
  function start() {
    if (bron || d.hidden || !R.token() || !w.RTGStroom || !w.EventSource) return;
    bron = w.RTGStroom.open('/api/stream', { token: function () { return R.token(); } });
    bron.addEventListener('call', function (ev) { var s; try { s = JSON.parse(ev.data); } catch (e) { return; } op(s); });
  }
  var rustig = false;
  function straks() { w.setTimeout(function () { rustig = true; start(); }, 4000); }
  d.addEventListener('visibilitychange', function () { if (d.hidden) sluit(); else if (rustig) start(); });
  w.addEventListener('pagehide', sluit);
  if (d.readyState === 'complete') straks(); else w.addEventListener('load', straks, { once: true });

  R.edgeGesprek = { op: op, oproep: function () { return oproep; } };
}(window, document));
