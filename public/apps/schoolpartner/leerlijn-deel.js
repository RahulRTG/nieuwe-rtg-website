/* RTG School Partner: de onderdelen van het scherm waarin een leerlijn wordt
   samengesteld: een blok, een les, wat na te kijken is en het besluit. Hoort bij
   ./leerlijn-bouw.js, dat de stand bijhoudt; hier wordt alleen getekend.
   `x` draagt lijn, doelen, lessen (uit de open klas), directie en esc. */
window.SPart = window.SPart || {};
(function () {
  'use strict';
  var SOORT = { uitleg: 'Uitleg', link: 'Link', doel: 'Leerdoel', opdracht: 'Opdracht', casus: 'Praktijkcasus' };

  function opties(x, gekozen) {
    var groepen = {}, esc = x.esc;
    x.doelen.forEach(function (d) { if (gekozen.indexOf(d.id) < 0) (groepen[d.vak + ', ' + d.jaar] = groepen[d.vak + ', ' + d.jaar] || []).push(d); });
    return '<option value="">Kies een leerdoel van RTG</option>' + Object.keys(groepen).map(function (g) {
      return '<optgroup label="' + esc(g) + '">' + groepen[g].map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.naam) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
  }
  function les(x, id, i, j) {
    var l = x.lijn.inhoud[id], esc = x.esc;
    return '<div class="item"><details><summary><b>' + esc(l.titel) + '</b> <span class="stil">van ' + esc(l.door) + '</span></summary>' + (l.intro ? '<p class="stil">' + esc(l.intro) + '</p>' : '') +
      l.stukken.map(function (s) {
        return '<div class="ds-inhoud-my40"><b>' + esc(s.titel) + '</b> <span class="stil">' + SOORT[s.soort] + (s.gebruik ? ', van ' + esc(s.gebruik.houder) : '') + '</span>' +
          (s.tekst ? '<div class="ds-schooltekst">' + esc(s.tekst) + '</div>' : '') + (s.url ? '<div><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.url) + '</a></div>' : '') + (s.casus ? window.SPart.lescasus.lezen(s) : '') + '</div>';
      }).join('') + '</details><span>' + (j ? '<button class="knop" type="button" data-lesop="' + i + '|' + j + '">Hoger</button> ' : '') +
      '<button class="knop" type="button" data-lesweg="' + i + '|' + j + '">Haal eruit</button></span></div>';
  }
  function blok(x, b, i) {
    var esc = x.esc, naamVan = {}, LESSEN = x.lessen;
    x.doelen.forEach(function (d) { naamVan[d.id] = d.naam; });
    var n = 'Blok ' + (i + 1);
    return '<div class="ds-inhoud-mt60" data-blok="' + i + '"><div class="kop">' + n + '</div>' +
      '<div class="ds-inhoud-my40"><label class="stil">Titel<input class="veld vol" data-v="titel" maxlength="100" aria-label="' + n + ', titel" value="' + esc(b.titel) + '"></label></div>' +
      '<div class="ds-inhoud-my40"><label class="stil">Weken (mag leeg) <input class="veld ds-inhoud-kolom9" data-v="weken" type="number" min="1" max="52" aria-label="' + n + ', weken" value="' + esc(b.weken || '') + '"></label></div>' +
      '<div class="ds-inhoud-my40"><label class="stil">Waar gaat dit blok over? (mag leeg)<textarea class="ds-schoolschrijf veld" data-v="tekst" rows="2" maxlength="600">' + esc(b.tekst) + '</textarea></label></div>' +
      b.doelen.map(function (d) { return '<div class="item"><span>' + esc(naamVan[d] || d) + ' <span class="stil">leerdoel</span></span><button class="knop" type="button" data-doelweg="' + i + '|' + esc(d) + '">Haal eruit</button></div>'; }).join('') +
      '<select class="veld vol ds-inhoud-mt50" data-doel="' + i + '" aria-label="' + n + ', leerdoel toevoegen">' + opties(x, b.doelen) + '</select>' +
      '<div class="ds-inhoud-my40"><label class="stil">Eigen doelen, een per regel (mag leeg)<textarea class="ds-schoolschrijf veld" data-v="eigen" rows="2">' + esc(b.eigen.join('\n')) + '</textarea></label></div>' +
      '<div class="kop ds-inhoud-mt50">Lessen</div>' + (b.lessen.map(function (id, j) { return les(x, id, i, j); }).join('') || '<p class="stil">Nog geen les in dit blok.</p>') +
      (LESSEN.length ? '<div class="rij ds-inhoud-mt50"><select class="veld vol" data-lesuit="' + i + '" aria-label="' + n + ', les uit deze klas">' + LESSEN.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.titel) + '</option>'; }).join('') + '</select>' +
        '<button class="knop" type="button" data-lesbij="' + i + '">Zet deze les in het blok</button></div>' : '') +
      '<div class="rij ds-inhoud-mt50">' + (i ? '<button class="knop" type="button" data-blokop="' + i + '">Blok hoger</button>' : '') + '<button class="knop" type="button" data-blokweg="' + i + '">Verwijder dit blok</button></div></div>';
  }
  function nakijken(x) {
    if (!x.lijn) return '';
    var n = x.lijn.nakijken, esc = x.esc;
    return '<div class="kop ds-inhoud-mt60">Nakijken voor het vaststellen</div>' +
      (n.punten.map(function (p) { return '<div class="item"><span>' + esc(p.tekst) + '</span></div>'; }).join('') || '<p class="stil">Elk blok heeft een les, en elk gekozen leerdoel komt in een les terug.</p>') +
      (n.verondersteld.length ? '<p class="stil">Deze voorkennis zit er niet in; ga na of de klas die al heeft: ' + esc(n.verondersteld.join(', ')) + '.</p>' : '') +
      (n.kerndoelen ? '<p class="stil">De gekozen leerdoelen raken kerndoel ' + esc(n.kerndoelen.eisen.join(', ')) + '. Of ze die ook dekken, beoordeelt uw school.</p>' : '') +
      (n.eigen ? '<p class="stil">' + n.eigen + (n.eigen === 1 ? ' eigen doel. RTG heeft daar' : ' eigen doelen. RTG heeft daar') + ' geen oefeningen of toetsvragen bij.</p>' : '');
  }
  function besluit(x) {
    var lijn = x.lijn, esc = x.esc;
    if (!lijn) return '';
    var s = lijn.stand, uit = '';
    if (x.directie) {
      if (s === 'concept' || s === 'gewijzigd') uit += '<button class="knop p" type="button" data-stand="vastgesteld">Stel ' + (lijn.versie ? 'versie ' + (lijn.versie + 1) : 'deze leerlijn') + ' vast</button>';
      if (s === 'gesloten') uit += '<button class="knop" type="button" data-stand="open">Open weer voor klassen</button>';
      else if (lijn.versie) uit += '<button class="knop" type="button" data-stand="gesloten">Sluit voor nieuwe klassen</button>';
    }
    if (lijn.magWeg) uit += '<button class="knop" type="button" data-stand="weg">Verwijder dit concept</button>';
    return (uit ? '<div class="rij ds-inhoud-mt50">' + uit + '</div>' : '') + (!x.directie && (s === 'concept' || s === 'gewijzigd') ? '<p class="stil">De directie stelt hem vast. Pas daarna kan een klas ermee werken.</p>' : '') +
      (lijn.versies.length ? '<details class="ds-inhoud-mt50"><summary class="stil">Eerdere vaststellingen (' + lijn.versies.length + ')</summary>' + lijn.versies.map(function (v) {
        return '<div class="stil">Versie ' + v.versie + ', ' + esc(v.at.slice(0, 10)) + ': ' + v.blokken + (v.blokken === 1 ? ' blok, ' : ' blokken, ') + v.lessen + (v.lessen === 1 ? ' les' : ' lessen') + '</div>'; }).join('') + '</details>' : '');
  }

  window.SPart.leerlijnDeel = { blok: blok, nakijken: nakijken, besluit: besluit };
})();
