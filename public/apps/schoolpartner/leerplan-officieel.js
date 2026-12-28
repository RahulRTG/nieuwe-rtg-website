/* RTG School Partner: het lesprogramma naast de officiele eisen. Voor een klas
   (de leraar) en voor de hele school (de directie); dezelfde weergave.

   Er staat met opzet geen percentage: wat er mist, staat er bij naam. */
window.SPart = window.SPart || {};
(function () {
  var STAND = { aangeboden: 'Les, oefening en toets aanwezig', 'les-ontbreekt': 'Er ontbreekt een les', 'toets-ontbreekt': 'Er ontbreekt een toets',
    'oefening-ontbreekt': 'Er ontbreekt een oefening', 'geen-leerdoel': 'RTG heeft hier nog geen leerdoel voor',
    'ander-jaar': 'Hoort bij een ander leerjaar', 'niet-bekeken': 'Nog niet met onze leerlijn vergeleken' };

  window.SPart.officieelBeeld = function (d, esc) {
    var u = d.uitgave;
    return '<p class="stil">' + esc(u.naam) + ', ' + esc(u.uitgever) + ', gepubliceerd ' + esc(u.gepubliceerd) + '. ' + esc(d.juridisch.waarom) + '</p>' +
      '<p class="stil">De koppeling met onze leerdoelen is een ' + esc(d.koppeling.stand) + ' (' + esc(d.koppeling.door) + ').</p>' +
      Object.keys(STAND).filter(function (s) { return d.telling[s]; }).map(function (s) { return '<div>' + STAND[s] + ': <b>' + d.telling[s] + '</b></div>'; }).join('') +
      d.eisen.map(function (e) {
        var gat = e.doelen.filter(function (x) { return x.mist.length; });
        return '<details class="h-mt50"><summary>' + esc(e.code) + ' · ' + esc(e.kort) + ' <span class="stil">' + STAND[e.stand] + '</span></summary>' +
          '<p>' + esc(e.tekst) + '</p>' + gat.map(function (x) { return '<div class="stil">' + esc(x.naam) + ' mist: ' + x.mist.map(esc).join(', ') + '</div>'; }).join('') + '</details>';
      }).join('') +
      (d.vervallen.length ? '<div class="kop h-mt50">Mag niet meer gebruikt worden (' + d.vervallen.length + ')</div>' + d.vervallen.map(function (v) {
        return '<div class="stil">' + esc(v.onderdeel) + ' in "' + esc(v.titel) + '", over ' + esc(v.doel) + '. ' + esc(v.waarom) + '</div>'; }).join('') : '') +
      '<p class="stil h-mt50">Dit zegt nog niets over: ' + d.nietVastgesteld.map(esc).join('; ') + '.</p>';
  };

  function knopBij(knopId, uitId, haal, esc, meld) {
    var knop = document.getElementById(knopId), vak = document.getElementById(uitId);
    if (!knop || !vak) return;
    vak.innerHTML = '';
    knop.onclick = function () { haal().then(function (r) {
      if (r.body.error) return meld(r.body.error);
      vak.innerHTML = window.SPart.officieelBeeld(r.body, esc);
    }); };
  }
  window.SPart.leerplanOfficieel = function () {
    var P = window.SPart;
    knopBij('lpOfficieel', 'lpOfficieelUit', function () { return P.kl('/school/leerplan/officieel'); }, P.esc, P.meld);
  };
  window.SPart.leerplanSchool = function (api, sleutels, esc, meld) {
    knopBij('lpSchool', 'lpSchoolUit', function () { return api('/school/leerplan/school', sleutels()); }, esc, meld);
  };
})();
