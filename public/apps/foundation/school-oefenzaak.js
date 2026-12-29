/* RTF School, gezinskant: hulpstukken van het oefenbedrijf. Hoort bij
   ./school-oefenbedrijf.js: bedragen lezen en schrijven, en een gespeelde week
   navertellen in gewone zinnen. */
(function () {
  'use strict';
  function el(soort, tekst, klasse) {
    var e = document.createElement(soort);
    if (tekst != null) e.textContent = tekst;
    if (klasse) e.className = klasse;
    return e;
  }
  function geld(c) { return new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format(c / 100); }
  /* 1.651,38 en 1651.38 zijn hetzelfde bedrag; iets anders is geen bedrag. */
  function leesBedrag(tekst) {
    var t = String(tekst).replace(/[\s€]/g, '').replace('\u2212', '-');
    if (t.indexOf(',') >= 0 || /^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    return /^-?\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
  }
  function rij(naam, waarde, vet) {
    var r = el('div', null, 'rij'); r.appendChild(el('span', naam, 'mid')); r.appendChild(el(vet ? 'b' : 'span', waarde)); return r;
  }
  function knop(tekst, doe, klasse) { var b = el('button', tekst, klasse || 'knop mini'); b.type = 'button'; b.addEventListener('click', doe); return b; }
  function veld(naam, id, waarde, soort) {
    var l = el('label', naam, 'mini'), v = el(soort || 'input', null, 'veld'); v.id = id; v.dataset.veld = id.split('-').pop();
    if (!soort) v.autocomplete = 'off';
    if (waarde != null) v.value = waarde;
    l.htmlFor = id; return { label: l, v: v };
  }
  function hoeveel(n, r) { return n + ' ' + (n === 1 ? r.wat : r.meer); }

  /* Wat er deze week gebeurde, in gewone zinnen. */
  function verhaal(w, r) {
    var u = w.uitslag, z = ['Er kwamen ' + u.klanten + ' klanten. Je verkocht ' + hoeveel(u.verkocht, r) + ' voor ' + geld(w.keuze.prijs) + '.'];
    if (u.gemist) z.push(u.gemist + ' klanten gingen weg zonder iets te kopen, want ' + (u.rem === 'uren' ? 'er waren te weinig uren werk ingeroosterd.' : 'je voorraad was op.'));
    if (u.over) z.push('Er bleven er ' + u.over + ' over. ' + (r.bederft ? 'Die heb je weggegooid.' : 'Die liggen volgende week nog op de plank.'));
    if (w.bekend.na > w.bekend.voor) z.push('Iedereen werd geholpen. Volgende week komen er iets meer klanten.');
    if (w.bekend.na < w.bekend.voor) z.push('Veel mensen gingen teleurgesteld weg. Volgende week komen er minder klanten.');
    return z.join(' ');
  }
  function somrijen(w) { return w.som.map(function (s) { return rij(s.naam, (s.centen < 0 ? 'min ' : '') + geld(Math.abs(s.centen))); }); }
  function btwzin(w, r) { return 'Klanten betaalden samen ' + geld(w.uitslag.ontvangen) + '. Daar zit ' + geld(w.uitslag.btw) + ' btw in (' + r.btw + ' procent). Die is niet van jou en ligt apart.'; }

  function vorige(b, r) {
    var weken = b.weken.filter(function (w) { return w.nagerekend; });
    if (!weken.length) return null;
    var d = el('details', null, 'mini h-mt50'); d.appendChild(el('summary', 'Je vorige weken'));
    weken.slice().reverse().forEach(function (w) {
      var v = el('div', null, 'h-my40'); v.appendChild(el('b', 'Week ' + w.week)); v.appendChild(el('div', verhaal(w, r)));
      v.appendChild(el('div', 'Jouw reden: ' + w.waarom)); somrijen(w).forEach(function (x) { v.appendChild(x); });
      v.appendChild(rij(w.winst < 0 ? 'Verlies' : 'Winst', geld(Math.abs(w.winst)), true)); v.appendChild(rij('Kas na deze week', geld(w.kasNa))); d.appendChild(v);
    });
    return d;
  }

  function kennismaking(r) {
    return [el('div', r.over + ' Dit is een oefening: de zaak, de klanten en het geld bestaan niet echt.', 'h-my40'), rij('Startgeld', geld(r.startCenten)),
      rij('Gewone verkoopprijs, met btw', geld(r.prijs)), rij('Klanten in een gewone week', String(r.klanten))];
  }
  /* Wat je vooruit betaalt, terwijl je nog typt. De server rekent het na. */
  function telling(b, r, inkoop, uren, reclame) {
    var v = b.vooruit, kosten = inkoop * v.inkoopPrijs + uren * r.loon + r.vast + v.extra + r.reclame.find(function (q) { return q.id === reclame; }).centen;
    return 'Dit betaal je vooraf: ' + geld(kosten) + ', met ' + geld(r.vast) + ' vaste kosten' + (v.extra ? ' en ' + geld(v.extra) + ' voor de reparatie' : '') + '. ' +
      (kosten > b.kas ? 'Dat is ' + geld(kosten - b.kas) + ' meer dan je hebt.' : 'Dan zit er nog ' + geld(b.kas - kosten) + ' in de kas tot de klanten betalen.');
  }
  /* Hoe het bedrijf er nu voor staat, en hoe het eindigde. */
  function nu(b, r) {
    var uit = [rij('In kas', geld(b.kas), true)];
    if (!r.bederft) uit.push(rij('Voorraad', hoeveel(b.voorraad.aantal, r)));
    uit.push(rij('Bekendheid (gewoon is 100)', String(b.bekend)), rij('Btw die je apart hebt gelegd', geld(b.btwPot)));
    if (b.lening) uit.push(rij('Geleend geld', geld(b.lening)));
    return uit;
  }
  function eind(b, r) {
    var t = b.totaal, uit = [rij(t.winst < 0 ? 'Verlies over alle weken' : 'Winst over alle weken', geld(Math.abs(t.winst)), true), rij('In kas', geld(b.kas)), rij('Btw die je nog moet betalen', geld(b.btwPot))];
    if (b.voorraad.aantal) uit.push(rij('Voorraad: ' + hoeveel(b.voorraad.aantal, r), geld(b.voorraad.waarde)));
    if (b.lening) uit.push(rij('Geleend geld dat je terug moet betalen', geld(b.lening)));
    return uit;
  }
  window.SchoolZaak = { kennismaking: kennismaking, telling: telling, nu: nu, eind: eind, el: el, geld: geld, leesBedrag: leesBedrag, rij: rij, knop: knop, veld: veld, hoeveel: hoeveel, verhaal: verhaal, somrijen: somrijen, btwzin: btwzin, vorige: vorige };
})();
