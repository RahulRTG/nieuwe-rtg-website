/* RTG School Partner: het oefenbedrijf. U zet een verzonnen zaak klaar, kiest
   het nieuws per week en leest waarom leerlingen iets kozen.

   De lijst staat op naam en nooit op geld. Er komt geen cijfer uit; wie wil
   beoordelen, zet er een inleveropdracht naast.

   Zelfde SPart-patroon; app.js roept SPart.oefenbedrijf() aan. */
window.SPart = window.SPart || {};
window.SPart.oefenbedrijf = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var q = function (id) { return document.getElementById(id); };
  var PAD = '/school/oefenbedrijf/', KEUZES = null, KINDEREN = [];
  if (!q('obVorm')) return;
  function geld(c) { return (c < 0 ? 'min ' : '') + new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format(Math.abs(c) / 100); }
  var FASE = { beslissen: 'beslist over week ', rekenen: 'rekent week ', wacht: 'wacht op week ', geldop: 'geld op voor week ' };
  function stand(s) { return s.fase === 'klaar' ? 'alle weken gespeeld' : FASE[s.fase] + s.week + (s.fase === 'rekenen' ? ' na' : ''); }

  function vorm() {
    q('obVorm').innerHTML =
      '<input class="veld h-mb50" id="obTitel" maxlength="80" placeholder="Titel" aria-label="Titel van de oefening">' +
      '<textarea class="ds-schoolschrijf veld h-mb50" id="obUitleg" rows="3" maxlength="2000" placeholder="Wat wilt u dat de klas ervan leert? (mag leeg)" aria-label="Uitleg"></textarea>' +
      '<div class="rij"><label class="stil">Soort zaak <select class="veld" id="obSoort">' + KEUZES.soorten.map(function (s) { return '<option value="' + s.id + '">' + esc(s.naam) + '</option>'; }).join('') + '</select></label>' +
      '<label class="stil">Weken <input class="veld" id="obWeken" type="number" min="' + KEUZES.minWeken + '" max="' + KEUZES.maxWeken + '" value="6"></label>' +
      '<label class="stil">Startgeld in euro <input class="veld" id="obStart" type="number" min="500" max="10000" step="50"></label></div>' +
      '<p class="stil" id="obOver"></p>' +
      '<details class="h-mt50"><summary class="stil">Nieuws per week kiezen</summary><p class="stil">Leerlingen lezen het nieuws voordat ze beslissen. Elk bedrijf krijgt hetzelfde nieuws.</p><div id="obNieuws"></div></details>' +
      '<details class="h-mt50"><summary class="stil">In groepen laten werken</summary><p class="stil">Geef leerlingen in dezelfde groep hetzelfde nummer. Leeg is alleen.</p>' +
      KINDEREN.map(function (l) { return '<label class="item"><span>' + esc(l.naam) + '</span><input class="veld h-kolom9" type="number" min="1" max="20" data-obgroep="' + esc(l.sleutel) + '"></label>'; }).join('') + '</details>' +
      '<div class="rij h-mt50"><button class="knop p" id="obMaak" type="button">Zet het oefenbedrijf klaar</button></div>';
    function soort() { var s = KEUZES.soorten.find(function (x) { return x.id === q('obSoort').value; }); q('obOver').textContent = s.over; q('obStart').value = s.startCenten / 100; }
    function nieuws() {
      var was = {}, n = Math.min(KEUZES.maxWeken, Math.max(0, Number(q('obWeken').value) || 0)), uit = '';
      document.querySelectorAll('[data-obnieuws]').forEach(function (v) { was[v.dataset.obnieuws] = v.value; });
      for (var w = 1; w <= n; w++) uit += '<label class="item"><span>Week ' + w + '</span><select class="veld" data-obnieuws="' + w + '"><option value="">Gewone week</option>' +
        KEUZES.nieuws.map(function (x) { return '<option value="' + x.id + '"' + (was[w] === x.id ? ' selected' : '') + '>' + esc(x.naam) + '</option>'; }).join('') + '</select></label>';
      q('obNieuws').innerHTML = uit + KEUZES.nieuws.map(function (x) { return '<p class="stil"><b>' + esc(x.naam) + '.</b> ' + esc(x.tekst) + '</p>'; }).join('');
    }
    q('obSoort').addEventListener('change', soort); q('obWeken').addEventListener('input', nieuws); soort(); nieuws();
    q('obMaak').addEventListener('click', function () {
      var groepen = {}, n = {};
      document.querySelectorAll('[data-obgroep]').forEach(function (v) { if (v.value) (groepen[v.value] = groepen[v.value] || []).push(v.dataset.obgroep); });
      document.querySelectorAll('[data-obnieuws]').forEach(function (v) { if (v.value) n[v.dataset.obnieuws] = v.value; });
      kl(PAD + 'maak', { titel: q('obTitel').value, uitleg: q('obUitleg').value, soort: q('obSoort').value, weken: Number(q('obWeken').value), startCenten: Math.round(Number(q('obStart').value) * 100),
        nieuws: n, groepen: Object.keys(groepen).map(function (x) { return groepen[x]; }) }).then(function (r) {
        if (r.body.error) return meld(r.body.error);
        meld('Het oefenbedrijf staat klaar.'); vorm(); lijst();
      });
    });
  }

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
    return '<div class="h-my40">' + (b.weken.length ? b.weken.map(function (w) {
      var u = w.uitslag, k = w.keuze;
      return '<p><b>Week ' + w.week + '.</b> Prijs ' + geld(k.prijs) + ', ' + k.inkoop + ' ingekocht, ' + k.uren + ' uur, ' + esc(g.reclame.find(function (x) { return x.id === k.reclame; }).naam.toLowerCase()) + '.<br>' +
        '<span class="stil">Reden: ' + esc(w.waarom) + '</span><br>' + u.klanten + ' klanten, ' + u.verkocht + ' verkocht, ' + u.gemist + ' gemist, ' + u.over + ' over. ' +
        (w.winst == null ? 'De leerling rekent de winst nog uit.' : (w.winst < 0 ? 'Verlies ' : 'Winst ') + geld(Math.abs(w.winst)) + ', kas ' + geld(w.kasNa) + '.') + '</p>';
    }).join('') : '<p class="stil">Nog geen week gespeeld.</p>') + (b.terugblik ? '<p><b>Terugblik.</b> ' + esc(b.terugblik) + '</p>' : '') + '</div>';
  }

  function klik(attr, doe) { q('obLijst').querySelectorAll('[data-' + attr + ']').forEach(function (b) { b.addEventListener('click', function () { doe(b.getAttribute('data-' + attr).split('|')); }); }); }
  function daarna(pad, body, tekst) { kl(PAD + pad, body).then(function (r) { meld(r.body.error || tekst || r.body.uitleg); lijst(); }); }
  function lijst() {
    return kl(PAD + 'lijst').then(function (r) {
      if (r.body.error) return meld(r.body.error);
      KEUZES = r.body.keuzes;
      q('obLijst').innerHTML = r.body.oefeningen.map(kaart).join('') || '<p class="stil">Nog geen oefenbedrijf.</p>';
      klik('oblees', function (d) {
        kl(PAD + 'bedrijf', { oefeningId: d[0], bedrijfId: d[1] }).then(function (x) { if (x.body.error) return meld(x.body.error); q('obLijst').querySelector('[data-obdossier="' + d.join('|') + '"]').innerHTML = dossier(x.body); });
      });
      klik('obleen', function (d) { daarna('leen', { oefeningId: d[0], bedrijfId: d[1], centen: Math.round(Number(q('obLijst').querySelector('[data-obbedrag="' + d.join('|') + '"]').value) * 100) }); });
      klik('obstatus', function (d) { daarna('stel', { oefeningId: d[0], status: d[1] }, d[1] === 'open' ? 'De oefening is weer open.' : 'De oefening is gesloten. De klas kan alles nog lezen.'); });
      klik('obweg', function (d) {
        var bezig = Number(d[1]);
        if (!window.confirm(bezig ? 'Er zijn ' + bezig + ' bedrijven. Al het werk van de leerlingen gaat weg en komt niet terug. Doorgaan?' : 'Deze oefening weghalen?')) return;
        daarna('weg', { oefeningId: d[0], zeker: true }, 'De oefening is weg.');
      });
      q('obLijst').querySelectorAll('[data-obopen]').forEach(function (s) { s.addEventListener('change', function () { daarna('stel', { oefeningId: s.dataset.obopen, open: Number(s.value) }, 'De klas kan spelen tot en met week ' + s.value + '.'); }); });
    });
  }

  kl('/school/klas').then(function (r) {
    if (r.body.error) return;
    KINDEREN = r.body.leerlingen || [];
    return lijst().then(function () {
      if (KEUZES && (!q('obTitel') || q('obVorm').dataset.klas !== r.body.code)) { vorm(); q('obVorm').dataset.klas = r.body.code; }
    });
  });
};
