/* RTG School Partner: het lesprogramma naast de officiele eisen. Voor een klas
   (de leraar) en voor de hele school (de directie); dezelfde weergave.

   Er staat met opzet geen percentage: wat er mist, staat er bij naam. */
window.SPart = window.SPart || {};
(function () {
  var STAND = { aangeboden: 'Alles wat erbij hoort is aanwezig', 'les-ontbreekt': 'Er ontbreekt een les', 'toets-ontbreekt': 'Er ontbreekt een toets',
    'opdracht-ontbreekt': 'Er ontbreekt een opdracht die de leraar beoordeelt', 'voor-school': 'Dit vraagt iets van de school, niet van een les',
    'oefening-ontbreekt': 'Er ontbreekt een oefening', 'koppeling-afgekeurd': 'Een vakspecialist keurt de koppeling met onze leerdoelen af', 'geen-leerdoel': 'RTG heeft hier nog geen leerdoel voor',
    'ander-jaar': 'Hoort bij een ander leerjaar', 'niet-bekeken': 'Nog niet met onze leerlijn vergeleken' };

  /* Wat een vakspecialist afkeurde, met de reden. Wie het was, staat er niet bij. */
  function afgekeurd(naam, n, esc) {
    return n.stand !== 'afgekeurd' ? '' : n.redenen.map(function (r) { return '<div class="stil">Afgekeurd door een vakspecialist, ' + esc(naam) + ': ' + esc(r) + '</div>'; }).join('');
  }

  /* Wat overgaan naar de nieuwste reeks vraagt van het werk dat er al ligt. */
  var SOORT = { les: 'Les', opdracht: 'Opdracht', toets: 'Toets' };
  function overstap(o, esc) {
    if (!o) return '';
    function rij(x) {
      return '<div class="ds-inhoud-my35">' + SOORT[x.soort] + ' "' + esc(x.titel) + '"' + (x.klas ? ' <span class="stil">' + esc(x.klas) + '</span>' : '') +
        (x.eisen.length ? '<div class="stil">Hoort straks bij ' + x.eisen.map(esc).join(', ') + '</div>' : '') +
        (x.zonder.length ? '<div class="stil">Geen plek in de nieuwe kerndoelen: ' + x.zonder.map(esc).join(', ') + '</div>' : '') + '</div>';
    }
    function deel(kop, uitleg, rijen, doe) {
      return '<details class="ds-inhoud-mt50"><summary>' + kop + ' (' + rijen.length + ')</summary><p class="stil">' + uitleg + '</p>' + (rijen.map(doe).join('') || '<p class="stil">Niets.</p>') + '</details>';
    }
    return '<div class="kop ds-inhoud-mt50">Als u overgaat naar de nieuwe kerndoelen</div>' +
      deel('Kan mee, na nalezen', 'De nieuwe eisen zijn anders geformuleerd. Kijk per stuk of het nog past.', o.mee, rij) +
      deel('Geen plek in de nieuwe kerndoelen', 'Dat betekent niet dat het weg moet. Het hoort alleen bij geen nieuwe eis.', o.los, rij) +
      deel('Hier ontbreekt nog iets', 'Eisen van de nieuwe kerndoelen waar u nog werk voor nodig hebt.', o.open, function (e) {
        return '<div class="ds-inhoud-my35">' + esc(e.code) + ' · ' + esc(e.kort) + '<div class="stil">' + STAND[e.stand] + '</div></div>';
      }) + '<p class="stil">Er verandert niets aan uw lessen. Dit rust op de koppeling die RTG voorstelt.</p>';
  }

  window.SPart.officieelBeeld = function (d, esc) {
    var u = d.uitgave;
    return '<p class="stil">' + esc(u.naam) + ', ' + esc(u.uitgever) + ', gepubliceerd ' + esc(u.gepubliceerd) + '. ' + esc(d.juridisch.waarom) + '</p>' +
      '<p class="stil">Koppeling met onze leerdoelen: ' + (d.koppeling.stand === 'nagekeken' ? 'nagekeken door vakspecialisten' : 'een voorstel van RTG. Een vakspecialist heeft ' + d.koppeling.akkoord + ' van de ' + d.koppeling.van + ' akkoord bevonden') + '.</p>' +
      Object.keys(STAND).filter(function (s) { return d.telling[s]; }).map(function (s) { return '<div>' + STAND[s] + ': <b>' + d.telling[s] + '</b></div>'; }).join('') +
      d.eisen.map(function (e) {
        var gat = e.doelen.filter(function (x) { return x.mist.length; });
        return '<details class="ds-inhoud-mt50"><summary>' + esc(e.code) + ' · ' + esc(e.gaatOm.length ? e.tekst : e.kort) + ' <span class="stil">' + STAND[e.stand] + '</span></summary>' +
          (e.gaatOm.length ? '<p class="stil">Hierbij gaat het om:</p><ul class="stil">' + e.gaatOm.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p>' + esc(e.tekst) + '</p>') + (e.nagekeken.stand === 'akkoord' ? '<div class="stil">Koppeling akkoord bevonden door een vakspecialist.</div>' : '') +
            afgekeurd('de koppeling', e.nagekeken, esc) + e.doelen.map(function (x) { return afgekeurd('de les ' + x.naam, x.nagekeken, esc); }).join('') + gat.map(function (x) { return '<div class="stil">' + esc(x.naam) + ' mist: ' + x.mist.map(esc).join(', ') + '</div>'; }).join('') + '</details>';
      }).join('') +
      (d.vervallen.length ? '<div class="kop ds-inhoud-mt50">Mag niet meer gebruikt worden (' + d.vervallen.length + ')</div>' + d.vervallen.map(function (v) {
        return '<div class="stil">' + esc(v.onderdeel) + ' in "' + esc(v.titel) + '", over ' + esc(v.doel) + '. ' + esc(v.waarom) + '</div>'; }).join('') : '') +
      overstap(d.overstap, esc) +
      '<p class="stil ds-inhoud-mt50">Dit zegt nog niets over: ' + d.nietVastgesteld.map(esc).join('; ') + '.</p>';
  };

  var VAKNAAM = { taal: 'Nederlands', rekenen: 'Rekenen en wiskunde' };
  function knopBij(knopId, uitId, haal, esc, meld) {
    var knop = document.getElementById(knopId), vak = document.getElementById(uitId);
    if (!knop || !vak) return;
    vak.innerHTML = '';
    function toon(naam, reeks) { haal({ vak: naam, uitgave: reeks }).then(function (r) {
      if (r.body.error) return meld(r.body.error);
      vak.innerHTML = '<div class="rij ds-inhoud-mt50" role="group" aria-label="Vak">' + r.body.vakken.map(function (v) {
        return '<button class="knop' + (v === r.body.vak ? ' p' : '') + '" type="button" aria-pressed="' + (v === r.body.vak) + '" data-lpvak="' + esc(v) + '">' + (v === r.body.vak ? '✓ ' : '') + esc(VAKNAAM[v] || v) + '</button>';
      }).join('') + '</div>' + (r.body.uitgaven.length > 1 ? '<div class="rij ds-inhoud-mt50" role="group" aria-label="Welke kerndoelen gebruikt de school">' + r.body.uitgaven.slice().reverse().map(function (u) {
        var aan = u.id === r.body.uitgave.id;
        return '<button class="knop' + (aan ? ' p' : '') + '" type="button" aria-pressed="' + aan + '" data-lpreeks="' + esc(u.id) + '">' + (aan ? '✓ ' : '') + 'Kerndoelen ' + esc(u.jaar) + '</button>';
      }).join('') + '</div>' : '') + '<p role="status">U bekijkt: <b>' + esc(VAKNAAM[r.body.vak] || r.body.vak) + ', kerndoelen van ' + esc((r.body.uitgaven.find(function (u) { return u.id === r.body.uitgave.id; }) || {}).jaar) + '</b></p>' + window.SPart.officieelBeeld(r.body, esc);
      Array.prototype.forEach.call(vak.querySelectorAll('[data-lpreeks]'), function (b) { b.onclick = function () { toon(r.body.vak, b.dataset.lpreeks); }; });
      Array.prototype.forEach.call(vak.querySelectorAll('[data-lpvak]'), function (b) { b.onclick = function () { toon(b.dataset.lpvak); }; });
    }); }
    knop.onclick = function () { toon('taal'); };
  }
  window.SPart.leerplanOfficieel = function () {
    var P = window.SPart;
    knopBij('lpOfficieel', 'lpOfficieelUit', function (v) { return P.kl('/school/leerplan/officieel', v); }, P.esc, P.meld);
  };
  window.SPart.leerplanSchool = function (api, sleutels, esc, meld) {
    knopBij('lpSchool', 'lpSchoolUit', function (v) { return api('/school/leerplan/school', Object.assign({}, v, sleutels())); }, esc, meld);
  };
})();
