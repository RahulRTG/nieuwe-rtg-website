/* SCHERM DELEN IN EEN GESPREK MET RTG, op de verbinding van ./servicebel.js.

   DELEN IS ALTIJD EEN ZICHTBARE HANDELING VAN DE GEBRUIKER. De browser tekent
   zijn eigen keuzescherm; deze code kan dat niet omzeilen. De track rijdt
   rechtstreeks over dezelfde WebRTC-verbinding en wordt niet naar de RTG-server
   geupload of opgenomen.

   Laadt VOOR servicebel.js. `kan()` is er los van een gesprek: een scherm hoort
   vooraf te zeggen of delen op dit toestel lukt, en niet pas na een druk. */
(function (w) {
  'use strict';

  function kan() { return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia); }

  function maak(c) {
    var scherm = null, plek = null, bezig = false;

    async function deel() {
      if (c.dood() || scherm || bezig) return false;
      if (!kan()) { c.meld('geenscherm', 'Deze browser kan geen scherm delen.'); return false; }
      bezig = true;
      try { return await kies(); } finally { bezig = false; }
    }

    async function kies() {
      var s;
      try { s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); }
      catch (e) { if (!c.dood()) c.meld('geenscherm', e && e.name); return false; }
      var track = s.getVideoTracks()[0];
      /* Opgehangen terwijl het keuzescherm openstond: meteen weer uit. */
      if (c.dood() || !track) { c.sluit(s); return false; }
      scherm = s;
      track.onended = stop;
      try {
        var v = await c.verbinding();
        plek = v.getTransceivers().find(function (p) { return p.receiver.track.kind === 'video'; }) ||
          v.addTransceiver('video', { direction: 'sendonly' });
        if (plek.direction === 'inactive') plek.direction = 'sendonly';
        await plek.sender.replaceTrack(track);
        if (c.dood() || scherm !== s) { c.sluit(s); return false; }
        if (c.el) c.el.hidden = false;
        c.toonLokaal(s);
        await c.aanbod();
      } catch (e) {
        c.sluit(s); scherm = plek = null;
        if (!c.dood()) c.meld('mislukt', e && e.message);
        return false;
      }
      c.meld('schermgedeeld');
      return true;
    }

    /* Stoppen haalt het beeld ook aan de overkant weg. Belde de gebruiker met
       beeld, dan komt zijn camera terug op dezelfde plek. */
    async function stop() {
      if (c.dood() || !scherm) return;
      var oud = plek, eigen = c.stroom(), camera = eigen && eigen.getVideoTracks()[0];
      c.sluit(scherm); scherm = plek = null;
      c.toonLokaal(eigen);
      if (c.el && !camera) c.el.hidden = true;
      c.meld('schermgestopt');
      if (!oud) return;
      try {
        await oud.sender.replaceTrack(camera || null);
        if (!camera) { oud.direction = 'inactive'; await c.aanbod(); }
      } catch (e) {}
    }

    return { deel: deel, stop: stop,
      plek: function () { return plek; },
      weg: function () { c.sluit(scherm); scherm = plek = null; } };
  }

  w.RTGServiceBelScherm = { maak: maak, kan: kan };
})(window);
