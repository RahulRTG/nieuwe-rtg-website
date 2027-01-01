/* Hoort bij de stand Lidmaatschap: de termijnen van de afspraak, en de eigen aanmeldingen
   met het bewijsstuk dat een beroep vraagt. Een getoonde termijn is wat de ledenbalie heeft
   afgetekend; een open termijn waarvan de dag voorbij is, heet open en niet te laat.
   Indienen is een melding: een mens van RTG kijkt, en dit scherm belooft geen toegang. */
(function (w, d) {
  'use strict';
  function esc(s) { return w.Geld.esc(s); }
  function dag(iso) { return iso ? w.Geld.datum(iso) : ''; }
  var TERMIJN = { voldaan: 'voldaan', open: 'open', komt: 'komt nog', vervallen: 'vervallen' };
  var STAND = { 'in behandeling': 'Een medewerker kijkt ernaar.', geaccepteerd: 'Geaccepteerd', afgewezen: 'Niet geaccepteerd' };
  function rij(label, waarde) {
    return '<p class="lm-rij"><span class="stil">' + esc(label) + '</span> <b>' + esc(waarde) + '</b></p>';
  }
  function termijnen(a) {
    var lijst = (a && a.termijnen) || [];
    if (!lijst.length) return '';
    var open = lijst.filter(function (t) { return t.stand === 'open'; }).length;
    return '<h2>Termijnen</h2><div class="kaart" id="lmTermijnen"><p>' + (open ? (open === 1 ? 'Er staat 1 termijn open. ' : 'Er staan ' + open + ' termijnen open. ') +
      'Al betaald? De ledenbalie tekent dat af.' : 'Er staat niets open.') + '</p><details><summary>Alle termijnen</summary>' +
      lijst.map(function (t) {
        return rij(dag(t.vervalt) + (t.bedrag != null ? ', ' + w.Geld.euro(Math.round(Number(t.bedrag) * 100)) : ''),
          TERMIJN[t.stand] + (t.voldaanOp ? ' op ' + dag(t.voldaanOp) : ''));
      }).join('') + '</details></div>';
  }
  function bewijs(a) {
    var b = a.bewijs, id = esc(a.id);
    if (!b) return '';
    var uit = '<p data-lm-bewijs="' + esc(b.stand) + '">' + esc(b.uitleg) + '</p>';
    if (['ontbreekt', 'afgewezen', 'verlopen'].indexOf(b.stand) < 0) return uit;
    return uit + '<form data-lm-stuk="' + id + '">' +
      '<p><label for="lmSoort' + id + '">Welk stuk</label> <input id="lmSoort' + id + '" name="soort" required maxlength="80" value="' + esc(b.vraag || '') + '"></p>' +
      '<p><label for="lmNummer' + id + '">Nummer</label> <input id="lmNummer' + id + '" name="nummer" required maxlength="60" autocomplete="off"></p>' +
      '<p><label for="lmTot' + id + '">Geldig tot (als dat erop staat)</label> <input id="lmTot' + id + '" name="geldigTot" type="date"></p>' +
      '<button class="knop hoofd" type="submit">Stuk indienen</button></form>';
  }
  async function laad(vak) {
    try {
      var r = await w.Geld.api('/api/mijn/aanmelding');
      if (!vak.isConnected) return;
      vak.innerHTML = (r.aanmeldingen || []).length ? '<h2>Aanmeldingen</h2>' + r.aanmeldingen.map(function (a) {
        return '<div class="kaart geld-afstand" data-lm-aanmelding="' + esc(a.id) + '">' + rij(a.pasNaam, STAND[a.status] || a.status) +
          rij('Aangevraagd op', dag(a.at)) + (a.besluitOp ? rij('Besluit op', dag(a.besluitOp)) : '') + bewijs(a) + '</div>';
      }).join('') : '';
    } catch (e) { if (vak.isConnected) vak.innerHTML = '<p class="stil">De aanmeldingen konden niet laden. ' + esc(e.message) + '</p>'; }
  }
  async function dienIn(vak, f) {
    var knop = f.querySelector('button');
    knop.disabled = true;
    try {
      var r = await w.Geld.api('/api/aanmelding/bewijs', { id: f.dataset.lmStuk, soort: f.soort.value, nummer: f.nummer.value, geldigTot: f.geldigTot.value });
      await laad(vak);
      w.Geld.melding(r.uitleg || 'Ontvangen.');
    } catch (e) { knop.disabled = false; w.Geld.melding(e.message); }
  }
  w.RTGGeldAanmelding = { termijnen: termijnen, start: function (vak) {
    vak.addEventListener('submit', function (e) { e.preventDefault(); if (e.target.dataset.lmStuk) dienIn(vak, e.target); });
    laad(vak);
  } };
})(window, document);
