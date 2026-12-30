/* RTG Werk OS (scherm): dochterwerkruimtes en het gezamenlijke cijfer.

   EEN MOEDER KIJKT NIET ONGEMERKT IN DE BOEKEN VAN EEN DOCHTER. U kiest welke meetellen; de
   server telt alleen mee waar u zelf rechten heeft (of, buiten productie, de sleutel geeft) en
   zegt wat er is weggelaten. Dit scherm telt zelf niets op. */
(function () {
  'use strict';
  var K = window.RTGWerk, esc = K.esc, luistert = false;
  function $(id) { return document.getElementById(id); }
  K.bijSessiewissel(function () { $('wConcern').textContent = ''; });
  /* Een weigering zonder rechtveld sluit de sessie (./kern.js). Dus alleen vragen als het mag. */
  function mag() {
    var s = K.sessie() || {};
    if (s.beheerToken) return Promise.resolve(true);
    if (s.lidToken) return Promise.resolve(false);
    return K.api('/mijn-rechten', {}).then(function (r) { return ((r.body || {}).rechten || []).indexOf('werkruimte') >= 0; });
  }
  function teken(d) {
    var sleutel = !!(K.sessie() || {}).beheerToken;
    $('wConcern').innerHTML = '<details class="praktijk"><summary>Dochterondernemingen</summary>' +
      (d.length ? '<form id="cTel">' + d.map(function (x) {
        return sleutel
          ? '<label>Beheersleutel van ' + esc(x.naam) + '<input class="veld" type="password" autocomplete="off" name="' + esc(x.code) + '"></label>'
          : '<label><input type="checkbox" name="' + esc(x.code) + '" checked> ' + esc(x.naam) + '</label>';
      }).join('') + '<button class="knop" id="cTelKnop" type="submit">Samen optellen</button></form><div id="cUit" role="status"></div>'
        : '<p class="stil">Er hangen nog geen dochters aan deze werkruimte.</p>') +
      '<form id="cMaak"><label>Naam van de dochter<input class="veld" name="naam" maxlength="80" required></label>' +
      '<button class="knop" id="cMaakKnop" type="submit">Dochterwerkruimte maken</button><p role="status"></p></form></details>';
  }
  function uitkomst(b) {
    var t = b.totalen, w = b.werkruimtes || [];
    return K.rij('<b>Meegeteld</b>', esc(w.map(function (x) { return x && x.naam || x; }).join(', '))) +
      K.rij('Mensen', esc(t.mensenActief)) + K.rij('Lopende projecten', esc(t.projectenLopend)) +
      K.rij('Gewonnen', K.euro(t.gewonnenCenten)) + K.rij('Open tickets', esc(t.ticketsOpen)) +
      K.rij('Actieve contracten', esc(t.contractenActief)) + '<p class="stil">' + esc(b.let) + '</p>';
  }
  function verstuur(ev) {
    var f = ev.target;
    if (f.id !== 'cTel' && f.id !== 'cMaak') return;
    ev.preventDefault();
    var knop = f.querySelector('button'); if (knop.disabled) return;
    var tellen = f.id === 'cTel', uit = tellen ? $('cUit') : f.querySelector('[role=status]'), body;
    if (tellen) {
      var velden = Array.prototype.slice.call(f.querySelectorAll('input')), tokens = {};
      velden.forEach(function (i) { if (i.type === 'password' && i.value) tokens[i.name] = i.value; });
      body = { dochterTokens: tokens, dochters: velden.filter(function (i) { return i.checked; }).map(function (i) { return i.name; }) };
    } else {
      f._idem = f._idem || window.RTGId('dochter');
      body = { naam: f.elements.naam.value, idem: f._idem, moeder: K.sessie().werkruimte, moederBeheerToken: K.sessie().beheerToken };
    }
    knop.disabled = true;
    K.api(tellen ? '/api/bedrijf/geconsolideerd' : '/api/bedrijf/werkruimte/maak', body).then(function (r) {
      if (!r.isActueel() || !f.isConnected) return;
      var b = r.body || {};
      if (!b.ok) { uit.textContent = b.error || 'Dat is niet gelukt. Probeer het opnieuw.'; return; }
      if (tellen) { uit.innerHTML = uitkomst(b); return; }
      delete f._idem; f.reset();
      uit.textContent = b.naam + ' staat klaar als ' + b.werkruimte + '.' +
        (b.beheerToken ? ' Beheersleutel, eenmalig getoond: ' + b.beheerToken : '') + ' Ververs om hem mee te tellen.';
    }).catch(function () { if (f.isConnected) uit.textContent = 'Er is geen verbinding. Probeer het opnieuw.'; })
      .finally(function () { knop.disabled = false; });
  }
  function laad(actueel) {
    if (!luistert) { luistert = true; $('wConcern').addEventListener('submit', verstuur); }
    mag().then(function (ja) {
      if (!ja || !actueel()) return;
      return K.api('/api/bedrijf/werkruimte', {}).then(function (r) { if (actueel() && r.body.ok) teken(r.body.dochters || []); });
    }).catch(function () {});
  }
  window.RTGWerkConcern = { laad: laad };
})();
