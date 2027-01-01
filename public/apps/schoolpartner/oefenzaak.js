/* RTG School Partner: hoe een oefenbedrijf er in de lijst van de leraar uitziet.
   Hoort bij ./oefenbedrijf.js; hier wordt niets opgehaald of gewijzigd. */
window.SPart = window.SPart || {};
(function () {
  function esc(t) { return window.SPart.esc(t); }
  function geld(c) { return (c < 0 ? 'min ' : '') + new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format(Math.abs(c) / 100); }
  var FASE = { beslissen: 'beslist over week ', rekenen: 'rekent week ', wacht: 'wacht op week ', geldop: 'geld op voor week ' };
  function stand(s) { return s.fase === 'klaar' ? 'alle weken gespeeld' : FASE[s.fase] + s.week + (s.fase === 'rekenen' ? ' na' : ''); }

  function bedrijf(o, b) {
    var id = esc(o.id) + '|' + esc(b.id);
    return '<div class="item"><span><b>' + esc(b.naam) + '</b> <span class="stil">' + b.leden.map(esc).join(', ') + '<br>' + stand(b.stand) + (b.kas == null ? '' : ' · kas ' + geld(b.kas)) + (b.lening ? ' · geleend ' + geld(b.lening) : '') + '</span></span>' +
      '<button class="knop" type="button" data-oblees="' + id + '">Bekijk</button></div>' +
      (b.stand.fase === 'geldop' ? '<div class="rij"><label class="stil">Leen in euro, minstens ' + geld(b.tekort) + ' <input class="veld" type="number" min="1" max="10000" data-obbedrag="' + id + '" value="' + Math.ceil(b.tekort / 100) + '"></label><button class="knop" type="button" data-obleen="' + id + '">Leen dit bedrijf geld</button></div>' : '') +
      '<div data-obdossier="' + id + '"></div>';
  }
  function kaart(o) {
    var r = o.regels, id = esc(o.id), w, opties = '';
    for (w = 1; w <= r.weken; w++) opties += '<option value="' + w + '"' + (w === r.open ? ' selected' : '') + '>tot en met week ' + w + '</option>';
    return '<div class="s-1s5ggrl"><div class="rij"><b>' + esc(o.titel) + '</b><span class="tag">' + esc(r.naam) + '</span><span class="tag">' + (o.status === 'open' ? 'open' : 'gesloten') + '</span></div>' +
      (o.nieuws.length ? '<p class="stil">Nieuws: ' + o.nieuws.map(function (n) { return 'week ' + n.week + ' ' + esc(n.naam.toLowerCase()); }).join(', ') + '.</p>' : '') +
      '<div class="rij"><label class="stil">Speelbaar <select class="veld" data-obopen="' + id + '">' + opties + '</select></label>' +
      '<button class="knop" type="button" data-obstatus="' + id + '|' + (o.status === 'open' ? 'dicht' : 'open') + '">' + (o.status === 'open' ? 'Sluit' : 'Open weer') + '</button>' +
      '<button class="knop" type="button" data-obweg="' + id + '|' + o.bedrijven.length + '">Haal weg</button></div>' +
      o.bedrijven.map(function (b) { return bedrijf(o, b); }).join('') +
      (o.nogNiet.length ? '<p class="stil">Nog niet begonnen: ' + o.nogNiet.map(esc).join(', ') + '.</p>' : '') + '</div>';
  }
  /* Tijdens het narekenen staat de winst er ook voor u nog niet bij: zo kunt u
     naast een leerling zitten zonder het antwoord op het scherm. */
  function dossier(r) {
    var b = r.bedrijf, g = r.regels;
    return '<div class="ds-inhoud-my40">' + (b.weken.length ? b.weken.map(function (w) {
      var u = w.uitslag, k = w.keuze;
      return '<p><b>Week ' + w.week + '.</b> Prijs ' + geld(k.prijs) + ', ' + k.inkoop + ' ingekocht, ' + k.uren + ' uur, ' + esc(g.reclame.find(function (x) { return x.id === k.reclame; }).naam.toLowerCase()) + '.<br>' +
        '<span class="stil">Reden: ' + esc(w.waarom) + '</span><br>' + u.klanten + ' klanten, ' + u.verkocht + ' verkocht, ' + u.gemist + ' gemist, ' + u.over + ' over. ' +
        (w.winst == null ? 'De leerling rekent de winst nog uit.' : (w.winst < 0 ? 'Verlies ' : 'Winst ') + geld(Math.abs(w.winst)) + ', kas ' + geld(w.kasNa) + '.') + '</p>';
    }).join('') : '<p class="stil">Nog geen week gespeeld.</p>') + (b.terugblik ? '<p><b>Terugblik.</b> ' + esc(b.terugblik) + '</p>' : '') + '</div>';
  }
  window.SPart.oefenzaak = { kaart: kaart, dossier: dossier };
})();
