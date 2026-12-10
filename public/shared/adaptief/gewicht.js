/* RTGGewicht voert de vijf trappen van grammatica.js uit. Ongedaan gaat voor
   bevestigen; terug zonder herstel wordt bewust. Reden en bevestiging gaan naar
   het domein, dat zelf autoriseert en vastlegt. Een geopende lade is geen succes. */
(function (w, d) {
  'use strict';
  if (w.RTGGewicht) return;
  var gram = w.RTGGrammatica;
  if (!gram || !gram.effectief) return;   // oude grammatica: dicht

  function rail() { return w.RTGRail || null; }
  function lagen() { return w.RTGLagen || null; }

  function regel(lijf, tekst, klasse) {
    var p = d.createElement('p');
    p.className = klasse || 'gw-regel';
    p.textContent = tekst;
    lijf.appendChild(p);
    return p;
  }
  function paar(lijf, kop, waarde) {
    var r = d.createElement('div');
    r.className = 'gw-paar';
    var k = d.createElement('span'); k.className = 'gw-kop'; k.textContent = kop;
    var v = d.createElement('span'); v.className = 'gw-waarde'; v.textContent = waarde;
    r.appendChild(k); r.appendChild(v);
    lijf.appendChild(r);
    return r;
  }

  /* De melding achteraf. Hij staat in de rail en niet in een blokje dat over het
     scherm schuift: "Gearchiveerd" is een toestand van je werk, net als
     "Opgeslagen", en hoort op de plek waar je die toestand toch al leest. */
  function naMelding(it, ongedaan) {
    var r = rail();
    var tekst = it.gedaan || (it.naam + ' gedaan');
    if (!r) return;
    r.meld({ tekst: tekst, ongedaan: ongedaan });
  }

  function draai(it, extra, after) {
    if (it.binding && !it.binding.geldig()) {
      var r = rail(); if (r) r.meld({ tekst: 'De context is gewijzigd. Open de handeling opnieuw en controleer de gegevens.' });
      return false;
    }
    var f = it.doe || (w.RTGAdaptief && function (a) { return w.RTGAdaptief.doe(it.id, a, { gewogen: true }); });
    if (typeof f !== 'function') return false;
    function klaar(result) {
      if (result === false) { mislukt(); return false; }
      if (after) after();
      return true;
    }
    function mislukt() {
      var r = rail(); if (r) r.meld({ tekst: 'De handeling is niet bevestigd. Controleer de actuele toestand.' });
      return false;
    }
    try {
      var result = f(extra);
      if (result && typeof result.then === 'function') {
        /* Een async effect is geaccepteerd zodra het gestart is. De rail meldt
           pas na afloop of het werkelijk gelukt is; de publieke ingang blijft
           daarmee synchroon voor callers die alleen de acceptatie willen weten. */
        result.then(klaar, mislukt);
        return true;
      }
      return klaar(result);
    } catch (e) { if (w.console) w.console.error('[gewicht] ' + it.id, e); return mislukt(); }
  }

  /* ------------------------------------------------------------- bewust --
     Een vraag met INHOUD. Niet "weet u het zeker?" maar: dit gaat naar deze
     ontvanger, dit stuk draagt deze classificatie. Wie dat leest kan een fout
     zien; wie "weet u het zeker?" leest kan dat niet. */
  function bewust(it, bev) {
    var L = lagen();
    if (!L) return false;                  // zonder lade geen vraag, dus dicht
    L.lade({ titel: it.naam, inhoud: function (lijf) {
      if (bev.watGebeurt) regel(lijf, bev.watGebeurt, 'gw-uitleg');
      if (bev.ontvanger) paar(lijf, 'Gaat naar', bev.ontvanger);
      if (bev.classificatie) paar(lijf, 'Classificatie', bev.classificatie);
      if (bev.omvang) paar(lijf, 'Omvang', bev.omvang);
      var rij = d.createElement('div');
      rij.className = 'gw-knoppen';
      var af = d.createElement('button');
      af.type = 'button'; af.className = 'gw-af';
      af.textContent = 'Annuleren';
      af.onclick = function () { L.sluit(); };
      var ga = d.createElement('button');
      ga.type = 'button'; ga.className = 'gw-ga';
      ga.textContent = bev.knop || it.naam;
      ga.onclick = function () {
        if (ga.disabled) return false;
        ga.disabled = true;
        L.sluit();
        return draai(it, { bevestigd: true, gewicht: it.gewicht }, function () { naMelding(it, it.ongedaan); });
      };
      rij.appendChild(af); rij.appendChild(ga);
      lijf.appendChild(rij);
    } });
    return true;
  }

  /* --------------------------------------------------------------- zwaar --
     De reden is verplicht en de knop gaat pas aan als hij er staat: de reden is
     wat een mens over een half jaar terugleest. */
  function zwaar(it, bev, plechtigStap) {
    var L = lagen();
    if (!L) return false;
    var titel = plechtigStap ? (it.naam + ' · nakijken') : it.naam;
    L.lade({ titel: titel, inhoud: function (lijf) {
      if (bev.watGebeurt) regel(lijf, bev.watGebeurt, 'gw-uitleg');
      if (bev.ontvanger) paar(lijf, 'Gaat naar', bev.ontvanger);
      if (bev.bedrag) paar(lijf, 'Bedrag', bev.bedrag);
      if (bev.omvang) paar(lijf, 'Omvang', bev.omvang);
      if (bev.classificatie) paar(lijf, 'Classificatie', bev.classificatie);
      if (plechtigStap) {
        regel(lijf, 'Deze handeling wordt door een mens bevestigd. RTG zet hem klaar; ' +
          'afmaken doet u zelf.', 'gw-plechtig');
      }
      var lab = d.createElement('label');
      lab.className = 'gw-redenlabel';
      lab.textContent = 'Waarom doet u dit?';
      var veld = d.createElement('textarea');
      veld.className = 'gw-reden';
      veld.rows = 2;
      veld.maxLength = 400;
      veld.placeholder = 'In één zin, voor wie dit later terugleest.';
      lab.appendChild(veld);
      lijf.appendChild(lab);

      var vak = d.createElement('div');
      vak.className = 'gw-knoppen';
      var af = d.createElement('button');
      af.type = 'button'; af.className = 'gw-af';
      af.textContent = 'Annuleren';
      af.onclick = function () { L.sluit(); };
      vak.appendChild(af);
      var bevestigd = false;
      var houd = w.RTGVasthoud({
        duur: gram.VASTHOUD[plechtigStap ? 'plechtig' : 'zwaar'],
        tekst: bev.knop || 'Houd vast om te bevestigen',
        klaar: function () {
          if (bevestigd || !veld.value.trim()) return false;
          bevestigd = true;
          houd.disabled = true;
          L.sluit();
          return draai(it, { reden: veld.value.trim(), gewicht: it.gewicht, bevestigd: true }, function () {
            var r = rail();
            if (r) r.meld({ tekst: it.gedaan || (it.naam + ' bevestigd') });
          });
        }
      });
      houd.disabled = true;
      veld.addEventListener('input', function () { houd.disabled = !veld.value.trim(); });
      vak.appendChild(houd);
      lijf.appendChild(vak);
    } });
    return true;
  }

  /* ------------------------------------------------------------ plechtig --
     Twee stappen, met een echte tussenstand. Stap één zet klaar en verandert nog
     niets; stap twee is een mens die bevestigt. Dat is dezelfde grens die GELD.md
     trekt -- geld verlaat het huis nooit vanzelf -- en LIFE.md: samenstellen en
     klaarzetten mag, bevestigen doet de mens.

     Daarom mag hier ook geen enkele automatische stap tussen zitten. Wie deze
     weg vanuit de orb aanroept, komt op precies dezelfde twee lades uit. */
  function plechtig(it, bev) {
    var L = lagen();
    if (!L) return false;
    L.lade({ titel: it.naam + ' · klaarzetten', inhoud: function (lijf) {
      regel(lijf, bev.watGebeurt || 'RTG zet deze handeling klaar. Er verandert nu nog niets.',
        'gw-uitleg');
      if (bev.ontvanger) paar(lijf, 'Gaat naar', bev.ontvanger);
      if (bev.bedrag) paar(lijf, 'Bedrag', bev.bedrag);
      (bev.regels || []).forEach(function (r) { paar(lijf, r[0], r[1]); });
      var vak = d.createElement('div');
      vak.className = 'gw-knoppen';
      var af = d.createElement('button');
      af.type = 'button'; af.className = 'gw-af';
      af.textContent = 'Annuleren';
      af.onclick = function () { L.sluit(); };
      var door = d.createElement('button');
      door.type = 'button'; door.className = 'gw-ga';
      door.textContent = 'Nakijken';
      door.onclick = function () { L.sluit(); w.setTimeout(function () { zwaar(it, bev, true); }, 60); };
      vak.appendChild(af); vak.appendChild(door);
      lijf.appendChild(vak);
    } });
    return true;
  }

  /* ------------------------------------------------------------- de ingang --
     Elke tik loopt hier langs en krijgt zijn trap mee. */
  function voer(it, bevestiging) {
    if (!it) return false;
    if (it.verhinderd) {                    // grijs is nooit stil: waarom.js legt uit
      if (w.RTGWaarom) w.RTGWaarom.leguit(it);
      return false;
    }
    // compensatie is nooit "Ongedaan maken" (EDGE.md par. 3)
    var cap = w.RTGAdaptief && w.RTGAdaptief.capability ? w.RTGAdaptief.capability(it.id) : null;
    if (cap && w.RTGAdaptief.binding && !it.binding) it = Object.assign({}, it, { binding: w.RTGAdaptief.binding(it.id) });
    if (it.binding && !it.binding.geldig()) return draai(it, {});
    if (cap && cap.herstel === 'compensatie' && it.ongedaan) { it = Object.assign({}, it); delete it.ongedaan; }
    var g = gram.effectief(it.gewicht, typeof it.ongedaan === 'function');
    var bev = bevestiging || it.bevestiging || {};
    if (g !== (it.gewicht || 'licht') && w.console && w.console.warn) {
      w.console.warn('[gewicht] ' + it.id + ': gewicht "' + it.gewicht + '" wordt "' + g + '"');
    }
    if (g === 'licht') return draai(it, {});
    if (g === 'terug') return draai(it, {}, function () { naMelding(it, it.ongedaan); });
    if (g === 'bewust') return bewust(it, bev);
    if (g === 'plechtig') return plechtig(it, bev);
    return zwaar(it, bev, false);
  }

  /* Voor een ingang die alleen een id kent (de Second Screen): dezelfde weg
     als een tik. Speelt de handeling nu niet, dan draait er niets. */
  function voerId(id) {
    var A = w.RTGAdaptief, it = null;
    (A && A.voorNu ? A.voorNu() : []).forEach(function (x) { if (x.id === id) it = x; });
    return it ? voer(it) : false;
  }

  w.RTGGewicht = { voer: voer, voerId: voerId };
})(window, document);
