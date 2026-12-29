/* RTF School, gezinskant: het oefenbedrijf. Je beslist een week vooruit, ziet
   wat er gebeurde en rekent zelf je winst uit.

   Er staat geen klok en geen stand van anderen. Wat je vooruit betaalt, rekent
   dit scherm mee terwijl je typt; de server beslist of het kan. */
(function () {
  'use strict';
  var wortel = null, GEWIJZIGD = false;
  var Z = window.SchoolZaak, el = Z.el, geld = Z.geld, centen = Z.centen, rij = Z.rij, knop = Z.knop, veld = Z.veld, hoeveel = Z.hoeveel, verhaal = Z.verhaal, somrijen = Z.somrijen, btwzin = Z.btwzin, vorige = Z.vorige;

  function teken(x, o, ouder) {
    var id = 'ob-' + o.id, vak = el('div', null, 'kaart blok'), r = o.regels, b = o.bedrijf, meld = el('div', null, 'mini'), kan = !ouder && o.status === 'open';
    vak.dataset.oefening = o.id; meld.setAttribute('role', 'status');
    var kop = el('div', null, 'kop'); kop.appendChild(el('b', o.titel)); kop.appendChild(el('span', r.naam + ' · ' + r.weken + ' weken', 'sub')); vak.appendChild(kop);
    if (o.uitleg) vak.appendChild(el('div', o.uitleg, 'ds-schooltekst'));
    if (o.samen.length) vak.appendChild(el('div', 'Samen met ' + o.samen.join(', ') + '. Wie op de knop drukt, beslist voor jullie allemaal. Overleg dus eerst.', 'mini'));
    if (o.status !== 'open') vak.appendChild(el('div', 'Deze oefening is gesloten. Je kunt alles nog teruglezen.', 'mini'));

    async function stuur(pad, body, na) {
      var knoppen = vak.querySelectorAll('button'); knoppen.forEach(function (k) { k.disabled = true; });
      try {
        var uit = await gezinApi('/school/oefenbedrijf/' + pad, Object.assign({ klasCode: x.klas.code, oefeningId: o.id }, body));
        if (uit.goed === false) { knoppen.forEach(function (k) { k.disabled = false; }); meld.textContent = uit.tip; return; }
        GEWIJZIGD = false;
        var nieuw = teken(x, uit.oefening, ouder); vak.replaceWith(nieuw);
        if (na) nieuw.querySelector('[role="status"]').textContent = na(uit);
        var doel = nieuw.querySelector('[data-hier]'); if (doel) { doel.tabIndex = -1; doel.focus(); }
      } catch (e) { knoppen.forEach(function (k) { k.disabled = false; }); meld.textContent = e.message; }
    }

    function begin() {
      vak.appendChild(el('div', r.over + ' Dit is een oefening: de zaak, de klanten en het geld bestaan niet echt.', 'h-my40'));
      vak.appendChild(rij('Startgeld', geld(r.startCenten))); vak.appendChild(rij('Gewone verkoopprijs, met btw', geld(r.prijs)));
      vak.appendChild(rij('Klanten in een gewone week', String(r.klanten)));
      if (!kan) return vak.appendChild(el('div', ouder ? x.kind.naam + ' begint zelf, op het eigen profiel.' : '', 'mini'));
      var n = veld('Hoe heet je bedrijf?', id + '-naam'); n.v.maxLength = 40;
      vak.appendChild(n.label); vak.appendChild(n.v);
      vak.appendChild(knop('Begin je bedrijf', function () { stuur('begin', { naam: n.v.value }); }));
    }

    function beslis() {
      var v = b.vooruit, k = el('b', 'Week ' + v.week + ' van ' + r.weken); k.dataset.hier = ''; vak.appendChild(el('div', null, 'h-my40')).appendChild(k);
      vak.appendChild(el('div', v.nieuws ? 'Nieuws: ' + v.nieuws.tekst : 'Nieuws: een gewone week.', 'h-my35'));
      Z.nu(b, r).forEach(function (q) { vak.appendChild(q); });
      if (b.stand.fase === 'geldop') return vak.appendChild(el('div', 'Je geld is bijna op. Je hebt nog ' + geld(b.tekort) + ' nodig om open te gaan. Bespreek met je leraar wat er gebeurde; die kan je bedrijf geld lenen.', 'h-my40'));
      if (b.stand.fase === 'wacht') return vak.appendChild(el('div', 'Je leraar opent deze week nog.', 'mini'));
      if (!kan) return;
      var laatste = b.weken[b.weken.length - 1], prijs = veld('Verkoopprijs per ' + r.wat + ', met btw (gewoon is ' + geld(r.prijs) + ')', id + '-prijs', ((laatste ? laatste.keuze.prijs : r.prijs) / 100).toFixed(2).replace('.', ','));
      var inkoop = veld('Hoeveel koop je in? (' + geld(v.inkoopPrijs) + ' per ' + r.wat + ', zonder btw)', id + '-inkoop'), uren = veld('Hoeveel uur werk rooster je in? (' + geld(r.loon) + ' per uur; in een uur help je ' + (r.perUur === 1 ? '1 klant' : r.perUur + ' klanten') + ')', id + '-uren');
      prijs.v.inputMode = 'decimal'; [inkoop, uren].forEach(function (f) { f.v.type = 'number'; f.v.min = '0'; f.v.step = '1'; f.v.inputMode = 'numeric'; });
      var recl = veld('Reclame', id + '-reclame', null, 'select');
      r.reclame.forEach(function (q) { var p = el('option', q.centen ? q.naam + ': ' + geld(q.centen) + ', ' + q.meer + ' procent meer klanten' : q.naam); p.value = q.id; recl.v.appendChild(p); });
      var reden = veld('Waarom kies je dit?', id + '-waarom', null, 'textarea'); reden.v.maxLength = 400; reden.v.rows = 2;
      [prijs, inkoop, uren, recl, reden].forEach(function (f) { vak.appendChild(f.label); vak.appendChild(f.v); f.v.addEventListener('input', function () { GEWIJZIGD = true; meld.textContent = ''; tel(); }); });
      var telling = el('div', null, 'h-my35'); telling.dataset.telling = ''; vak.appendChild(telling);
      function tel() {
        var kosten = (Number(inkoop.v.value) || 0) * v.inkoopPrijs + (Number(uren.v.value) || 0) * r.loon + r.vast + v.extra + r.reclame.find(function (q) { return q.id === recl.v.value; }).centen;
        telling.textContent = 'Dit betaal je vooraf: ' + geld(kosten) + ', met ' + geld(r.vast) + ' vaste kosten' + (v.extra ? ' en ' + geld(v.extra) + ' voor de reparatie' : '') + '. ' +
          (kosten > b.kas ? 'Dat is ' + geld(kosten - b.kas) + ' meer dan je hebt.' : 'Dan zit er nog ' + geld(b.kas - kosten) + ' in de kas tot de klanten betalen.');
      }
      tel();
      vak.appendChild(knop('Speel week ' + v.week, function () {
        var c = centen(prijs.v.value);
        if (c == null) { meld.textContent = 'Schrijf de prijs als een bedrag, bijvoorbeeld 6,00.'; return prijs.v.focus(); }
        if (inkoop.v.value === '' || uren.v.value === '') { meld.textContent = 'Vul in hoeveel je inkoopt en hoeveel uur je inroostert. Nul mag ook.'; return (inkoop.v.value === '' ? inkoop : uren).v.focus(); }
        stuur('week', { week: v.week, prijs: c, inkoop: Number(inkoop.v.value), uren: Number(uren.v.value), reclame: recl.v.value, waarom: reden.v.value });
      }));
    }

    function rekenen() {
      var w = b.weken[b.weken.length - 1], k = el('b', 'Zo ging week ' + w.week); k.dataset.hier = '';
      vak.appendChild(el('div', null, 'h-my40')).appendChild(k);
      vak.appendChild(el('div', verhaal(w, r))); vak.appendChild(el('div', btwzin(w, r), 'h-my35'));
      somrijen(w).forEach(function (q) { vak.appendChild(q); });
      if (!kan) return;
      var f = veld('Hoeveel winst maakte je? Bij verlies zet je er een min voor.', id + '-winst'); f.v.placeholder = 'bijvoorbeeld 120,50';
      vak.appendChild(f.label); vak.appendChild(f.v);
      var knoppen = el('div', null, 'knoprij');
      knoppen.appendChild(knop('Kijk na', function () {
        var c = centen(f.v.value); if (c == null) { meld.textContent = 'Schrijf een bedrag, bijvoorbeeld 120,50 of -40.'; return f.v.focus(); }
        stuur('reken', { week: w.week, winstCenten: c }, function (u) { return 'Goed gerekend. ' + (u.winst < 0 ? 'Je maakte ' + geld(-u.winst) + ' verlies.' : 'Je maakte ' + geld(u.winst) + ' winst.'); });
      }));
      knoppen.appendChild(knop('Laat het antwoord zien', function () {
        stuur('reken', { week: w.week, toon: true }, function (u) { return (u.winst < 0 ? 'Het verlies was ' : 'De winst was ') + geld(Math.abs(u.winst)) + '. Kijk bij je vorige weken hoe de som gaat.'; });
      }, 'knop grijs mini'));
      vak.appendChild(knoppen);
    }

    function klaar() {
      var k = el('b', 'Alle weken zijn gespeeld'); k.dataset.hier = ''; vak.appendChild(el('div', null, 'h-my40')).appendChild(k);
      Z.eind(b, r).forEach(function (q) { vak.appendChild(q); });
      if (!kan) { if (b.terugblik) vak.appendChild(el('div', 'Terugblik: ' + b.terugblik, 'ds-schooltekst')); return; }
      var f = veld('Wat zou je een volgende keer anders doen?', id + '-terugblik', b.terugblik, 'textarea'); f.v.maxLength = 2000; f.v.rows = 4;
      f.v.addEventListener('input', function () { GEWIJZIGD = true; });
      vak.appendChild(f.label); vak.appendChild(f.v);
      vak.appendChild(knop('Bewaar je terugblik', function () { stuur('terugblik', { tekst: f.v.value }, function () { return 'Bewaard. Je leraar kan hem lezen.'; }); }));
    }

    if (!b) begin();
    else {
      vak.appendChild(el('div', b.naam, 'soort'));
      if (b.stand.fase === 'rekenen') rekenen(); else if (b.stand.fase === 'klaar') klaar(); else beslis();
      var oud = vorige(b, r); if (oud) vak.appendChild(oud);
    }
    vak.appendChild(meld);
    return vak;
  }

  async function laad() {
    if (typeof gezinApi !== 'function' || !wortel) return;
    var d; try { d = await gezinApi('/school/mijn'); } catch (e) { return; }
    var ouder = !!(d && d.ouder); wortel.textContent = '';
    for (var x of (d && d.school) || []) {
      try {
        var r = await gezinApi('/school/oefenbedrijf/mijn', ouder ? { klasCode: x.klas.code, profielId: x.kind.profielId } : { klasCode: x.klas.code });
        if (!r.oefeningen.length) continue;
        wortel.appendChild(el('div', 'Oefenbedrijf · ' + x.kind.naam + ' (' + x.klas.naam + ')', 'sec'));
        for (var o of r.oefeningen) wortel.appendChild(teken(x, o, ouder));
      } catch (e) { wortel.appendChild(el('div', 'Het oefenbedrijf van ' + x.klas.naam + ' laadt nu niet: ' + e.message, 'mini')); }
    }
  }
  window.addEventListener('beforeunload', function (e) { if (GEWIJZIGD) e.preventDefault(); });
  document.addEventListener('DOMContentLoaded', function () {
    var lijst = document.querySelector('#schoolLijst');
    if (!lijst) return;
    wortel = el('div'); wortel.id = 'schoolOefenbedrijf';
    lijst.parentNode.insertBefore(wortel, lijst.nextSibling);
    setTimeout(laad, 1100); // na laadGezin en de opdrachten
  });
})();
