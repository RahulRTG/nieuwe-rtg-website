/* RTG School Partner, deel twee: de toetsenlijst met uitslagen per leerling,
   het cijfer met een tik (voorstel blijft advies) en het MO-gesprek waarin
   de leraar de vragen met antwoorden ziet en afvinkt. Draait op het gedeelde
   SPart-object uit app.js; dit bestand laadt EERST zodat app.js hem kent. */
window.SPart = window.SPart || {};
window.SPart.toetslijst = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var $ = function (s) { return document.querySelector(s); };
    kl('/school/toets/lijst').then(function (r) {
      $('#tLijst').innerHTML = (r.body.toetsen || []).map(function (t) {
        var rijen = t.leerlingen.map(function (l) {
          var st = l.becijferd ? '<span class="tag aan">becijferd</span>'
            : l.uitslag ? '<button class="knop p" data-cijfer="' + esc(t.id) + '|' + esc(l.sleutel) + '">Cijfer (voorstel ' + l.uitslag.voorstel + ')</button>'
            : t.soort === 'mo' ? '<button class="knop" data-mo="' + esc(t.id) + '|' + esc(l.sleutel) + '">MO afnemen</button>'
            : '<span class="tag">' + (l.bezig ? 'bezig' : 'nog niet gemaakt') + '</span>';
          return '<div class="item"><span>' + esc(l.naam) + (l.uitslag ? ' <span class="stil">' + l.uitslag.goed + '/' + l.uitslag.totaal + '</span>' : '') +
            (l.poging > 1 ? ' <span class="stil">poging ' + l.poging + '</span>' : '') +
            (l.aanpassing && l.aanpassing.extraMinuten ? ' <span class="stil">+' + l.aanpassing.extraMinuten + ' min</span>' : '') +
            (l.aanpassing && l.aanpassing.extraPogingen ? ' <span class="stil">+' + l.aanpassing.extraPogingen + ' poging</span>' : '') + '</span><span>' +
            (t.soort === 'mo' ? '' : '<button class="knop" data-ruimte="' + esc(t.id) + '|' + esc(l.sleutel) + '">Meer ruimte</button> ') + st + '</span></div>';
        }).join('');
        return '<div class="s-1s5ggrl"><div class="rij"><b>' + esc(t.naam) + '</b><span class="tag">' + esc(t.soort.toUpperCase()) + '</span>' +
          (t.minuten ? '<span class="tag">' + t.minuten + ' min</span>' : '') + (t.pogingen > 1 ? '<span class="tag">' + t.pogingen + ' pogingen</span>' : '') +
          (t.status === 'open' ? '<button class="knop" data-sluit="' + esc(t.id) + '">Sluit de toets</button>' : '<span class="tag">gesloten</span>') +
          '<span class="stil">' + t.doelen.map(function (d) { return esc(d.naam) + ' (' + d.vragen + ')'; }).join(' · ') + '</span></div>' + rijen + '</div>';
      }).join('') || '<p class="stil">Nog geen toetsen. Vink hierboven leerdoelen aan en zet er een klaar.</p>';
      Array.prototype.forEach.call(document.querySelectorAll('[data-sluit]'), function (b) {
        b.addEventListener('click', function () {
          /* Sluiten is definitief voor wie nog niet begonnen is; daarom eerst
             de vraag, en niet stilletjes op de eerste tik. */
          if (!window.confirm('De toets sluiten? Wie nog niet begonnen is, kan hem daarna niet meer maken.')) return;
          kl('/school/toets/sluit', { toetsId: b.dataset.sluit })
            .then(function (r2) { meld(r2.body.error || 'De toets is gesloten.'); P.toetslijst(); });
        });
      });
      /* Extra tijd of een extra poging voor een leerling. Een reden vragen we
         niet: die hoort in het zorgdossier en niet naast een toets. */
      Array.prototype.forEach.call(document.querySelectorAll('[data-ruimte]'), function (b) {
        b.addEventListener('click', function () {
          var d = b.dataset.ruimte.split('|');
          var min = window.prompt('Hoeveel extra minuten krijgt deze leerling? (0 is geen)', '0');
          if (min == null) return;
          var pog = window.prompt('Hoeveel extra pogingen? (0 is geen)', '0');
          if (pog == null) return;
          kl('/school/toets/aanpassing', { toetsId: d[0], leerling: d[1], extraMinuten: Number(min), extraPogingen: Number(pog) })
            .then(function (r2) { meld(r2.body.error || 'Vastgelegd voor deze leerling.'); P.toetslijst(); });
        });
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-cijfer]'), function (b) {
        b.addEventListener('click', function () {
          var d = b.dataset.cijfer.split('|');
          kl('/school/toets/cijfer', { toetsId: d[0], leerling: d[1] })
            .then(function (r2) { meld(r2.body.error || 'Cijfer ' + r2.body.cijfer.cijfer + ' staat in het boek.'); P.werkbank(); });
        });
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-mo]'), function (b) {
        b.addEventListener('click', function () {
          var d = b.dataset.mo.split('|');
          kl('/school/toets/mo', { toetsId: d[0], leerling: d[1] }).then(function (r2) {
            if (r2.body.error) return meld(r2.body.error);
            var tekst = r2.body.vragen.map(function (v, i) { return (i + 1) + '. ' + v.v + '\n   antwoord: ' + v.a; }).join('\n');
            var goed = window.prompt('Mondeling met ' + r2.body.naam + ':\n\n' + tekst + '\n\nHoeveel had ' + r2.body.naam + ' er goed (0-' + r2.body.vragen.length + ')?');
            if (goed == null) return;
            kl('/school/toets/mo-invoer', { toetsId: d[0], leerling: d[1], goed: Number(goed) })
              .then(function (r3) { meld(r3.body.error || 'Uitslag vastgelegd; voorstel ' + r3.body.uitslag.voorstel + '.'); P.toetslijst(); });
          });
        });
      });
    });
};
