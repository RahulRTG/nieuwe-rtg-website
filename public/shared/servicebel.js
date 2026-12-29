/* ============================================================================
   DE BELMOTOR VAN RTG SERVICE -- één keer geschreven, twee kanten.

   Aan beide kanten van een gesprek (kern/service/gesprek.js) staat dezelfde
   WebRTC-dans, en die hoort niet twee keer te bestaan. Het TRANSPORT komt van
   buiten, de dans staat hier.

   Wie hem gebruikt geeft twee dingen mee:
     stuur(kind, payload)   hoe een signaal de deur uit gaat (de melder POST naar
                            /api/service/bel/signaal, het kantoor naar
                            /api/office/service/gesprek/signaal)
     rol                    'beller' maakt het aanbod, 'opnemer' antwoordt erop
     opTekst(regel)         een regel uit de tekstbaan van de andere kant

   DE ROLLEN ZIJN NIET SYMMETRISCH, en dat is met opzet. De beller wacht op
   `accept` voordat hij een aanbod maakt; wie meteen een aanbod stuurt naar een
   kantoor waar niemand zit, onderhandelt met de muur en houdt zijn camera aan.

   Hij belooft niets en meldt alleen wat er GEBEURT; valt de verbinding weg, dan
   blijft de zaak op de server de waarheid. En in een SDP of ICE-kandidaat van de
   tegenpartij kijkt hij niet.
   ========================================================================== */
(function (w) {
  'use strict';

  var STUN = [{ urls: 'stun:stun.l.google.com:19302' }];

  function maak(opties) {
    var o = opties || {};
    var stuur = o.stuur;                     // (kind, payload) => Promise
    var rol = o.rol === 'opnemer' ? 'opnemer' : 'beller';
    var video = !!o.video;
    var opStand = typeof o.opStand === 'function' ? o.opStand : function () {};
    var pc = null, komt = null, stream = null, dood = false, nogmaals = false;
    /* Wat er van de overkant komt, bouwen we zelf op uit losse sporen: een spoor
       dat er later bij komt of weer weggaat, neemt het andere dan niet mee. */
    var extern = null;
    /* Kandidaten die binnenkomen VOORDAT de verbinding een beschrijving heeft,
       moeten wachten. Zonder deze rij gooit addIceCandidate en valt precies het
       eerste gesprek van een verbinding weg -- de klassieke WebRTC-val. */
    var wachtrij = [];

    function meld(stand, extra) { try { opStand(stand, extra || null); } catch (e) {} }
    function sluit(s) { if (s) s.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); }
    function toonLokaal(s) { if (o.elLokaal) { try { o.elLokaal.srcObject = s; } catch (e) {} } }
    /* Scherm delen woont in ./servicebel-scherm.js en gebruikt deze verbinding. */
    var scherm = w.RTGServiceBelScherm.maak({ meld: meld, sluit: sluit, toonLokaal: toonLokaal, el: o.elLokaal,
      verbinding: verbinding, dood: function () { return dood; },
      stroom: function () { return stream; },
      aanbod: function () { return rol === 'beller' ? aanbod() : null; } });

    async function ijsblokjes() {
      try { return (await (await fetch('/api/ice', { headers: o.token ? { Authorization: 'Bearer ' + o.token } : {} })).json()).iceServers || STUN; }
      catch (e) { return STUN; }
    }

    /* CAMERA EN MICROFOON GAAN LANGS DE MEDIAPOORT (shared/media.js), want die
       zegt de gebruiker welke van vijf oorzaken het is. En het gesprek WACHT er
       niet op: wie toestemming weigert of nog twijfelt, is wel verbonden en kan
       luisteren, meetypen en zijn scherm delen. */
    async function media() {
      if (!w.RTGMedia) return meld('geenmedia', 'mediapoort ontbreekt');
      var s;
      try { s = await w.RTGMedia.vraag({ audio: true, video: video }); }
      catch (e) { if (!dood) meld('geenmedia', (e && e.rtg && e.rtg.code) || (e && e.name)); return; }
      /* Opgehangen terwijl het toestemmingsvenster openstond: meteen weer uit. */
      if (dood) return sluit(s);
      stream = s;
      if (!scherm.plek()) toonLokaal(s);
      try { await vul(); } catch (e) { if (!dood) meld('mislukt', e && e.message); }
    }

    /* De eigen sporen op hun vaste plek zetten. Dat vraagt geen nieuwe
       onderhandeling, dus de microfoon mag ook halverwege het gesprek komen. */
    async function vul() {
      if (!pc || !stream) return;
      var sporen = stream.getTracks(), plekken = pc.getTransceivers();
      for (var n = 0; n < sporen.length; n++) {
        var plek = plekken.find(function (p) { return p.receiver.track.kind === sporen[n].kind; });
        if (plek && plek !== scherm.plek() && plek.sender.track !== sporen[n]) await plek.sender.replaceTrack(sporen[n]);
      }
    }

    /* Een belofte, zodat twee vragers tegelijk dezelfde verbinding krijgen. */
    function verbinding() { return komt || (komt = maakVerbinding()); }
    async function maakVerbinding() {
      var v = new RTCPeerConnection({ iceServers: await ijsblokjes() });
      if (dood) { v.close(); throw new Error('opgehangen'); }
      pc = v;
      v.onicecandidate = function (ev) { if (ev.candidate && !dood) zeg('ice', ev.candidate); };
      v.ontrack = function (ev) {
        if (!extern) extern = new MediaStream();
        extern.getTracks().forEach(function (t) { if (t.kind === ev.track.kind) extern.removeTrack(t); });
        extern.addTrack(ev.track);
        if (o.elExtern && o.elExtern.srcObject !== extern) { try { o.elExtern.srcObject = extern; } catch (e) {} }
      };
      v.onconnectionstatechange = function () {
        if (dood) return;
        if (v.connectionState === 'connected') meld('verbonden');
        if (v.connectionState === 'failed' || v.connectionState === 'disconnected') meld('weggevallen');
      };
      /* De beller legt de plek voor geluid (en camera) vooraf aan, ook zonder
         microfoon; de opnemer krijgt die plekken uit het aanbod. */
      if (rol === 'beller') {
        v.addTransceiver('audio', { direction: 'sendrecv' });
        if (video) v.addTransceiver('video', { direction: 'sendrecv' });
        await vul();
      }
      return v;
    }

    function zeg(kind, payload) {
      try { var p = stuur(kind, payload); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }

    /* De verbinding wacht nooit op de microfoon: die komt er later bij. */
    async function start() {
      if (dood) return false;
      meld(rol === 'beller' ? 'rinkelt' : 'opnemen');
      if (rol === 'opnemer') await stuur('accept', null);
      if (dood) return false;
      media();
      return true;
    }

    /* Een aanbod tegelijk: loopt er nog een, dan volgt het nieuwe na het antwoord. */
    async function aanbod() {
      var v = await verbinding();
      if (dood) return;
      if (v.signalingState !== 'stable') { nogmaals = true; return; }
      await v.setLocalDescription(await v.createOffer());
      if (!dood) await stuur('offer', v.localDescription);
    }

    /* Een aanbod zonder beeld haalt het laatste beeld weg; anders blijft er een
       stilstaand scherm staan alsof er nog gedeeld wordt. */
    function ruimBeeld() {
      var ziet = pc.getTransceivers().some(function (p) {
        return p.receiver.track.kind === 'video' && /recv/.test(p.currentDirection || '');
      });
      if (ziet || !extern || !extern.getVideoTracks().length) return;
      extern.getVideoTracks().forEach(function (t) { extern.removeTrack(t); });
      if (o.elExtern) { try { o.elExtern.srcObject = null; o.elExtern.srcObject = extern; } catch (e) {} }
      meld('beeldweg');
    }

    async function leegWachtrij() {
      while (wachtrij.length && pc) { try { await pc.addIceCandidate(wachtrij.shift()); } catch (e) {} }
    }

    async function antwoord(aanbodje) {
      var v = await verbinding();
      await v.setRemoteDescription(aanbodje);
      await leegWachtrij();
      /* Zonder dit antwoordt de browser "alleen ontvangen", en dan komt de
         microfoon van de medewerker er later niet meer bij. */
      v.getTransceivers().forEach(function (p) {
        if (p.receiver.track.kind === 'audio' || (video && p.direction === 'recvonly')) p.direction = 'sendrecv';
      });
      await vul();
      await v.setLocalDescription(await v.createAnswer());
      ruimBeeld();
      if (!dood) await stuur('answer', v.localDescription);
    }

    /* Een binnengekomen signaal. De aanroeper voedt hem hier in; deze motor
       luistert zelf niet, want wie het kanaal opzet verschilt per kant. */
    async function ontvang(kind, payload) {
      if (dood) return;
      try {
        if (kind === 'accept' && rol === 'beller') return await aanbod();
        if (kind === 'offer' && rol === 'opnemer') return await antwoord(payload);
        if (kind === 'answer' && rol === 'beller' && pc) {
          await pc.setRemoteDescription(payload);
          await leegWachtrij();
          if (nogmaals) { nogmaals = false; await aanbod(); }
          return;
        }
        if (kind === 'ice') {
          if (!pc || !pc.remoteDescription) { wachtrij.push(payload); return; }
          try { await pc.addIceCandidate(payload); } catch (e) {}
          return;
        }
        /* De tekstbaan (shared/meelezen.js): doorgegeven en nergens bewaard. */
        if (kind === 'tekst') { if (typeof o.opTekst === 'function') o.opTekst(payload && payload.r); return; }
        if (kind === 'hangup' || kind === 'decline' || kind === 'busy') { stop(false); meld('opgehangen', kind); }
      } catch (e) {
        if (!dood) meld('mislukt', e && e.message);
      }
    }

    /* Ophangen. `zeghet` staat er omdat de kant die zelf ophangt dat moet
       melden, en de kant die een hangup ONTVING niet -- anders sturen twee
       kanten elkaar om beurten een ophanger. */
    function stop(zeghet) {
      if (dood) return;
      dood = true;
      if (zeghet !== false) zeg('hangup', null);
      if (pc) { try { pc.close(); } catch (e) {} pc = null; }
      sluit(stream); stream = null; scherm.weg();
      meld('gestopt');
    }

    return { start: start, ontvang: ontvang, stop: stop, deelScherm: scherm.deel, stopScherm: scherm.stop,
      get actief() { return !dood; },
      /* Voor shared/meeluister.js: een getter, want een tweede aanvraag voor
         dezelfde microfoon kan de eerste stroom stelen. */
      get stroom() { return stream; } };
  }

  w.RTGServiceBel = { maak: maak };
})(window);
