/* RTG School Partner: "wat als" voor directie en bestuur. De server rekent met
   wat de school heeft ingevuld (server/school/watals.js) en bewaart niets. Dit
   scherm verzint dus ook geen norm: een leeg vak blijft leeg. */
window.SPart = window.SPart || {};
window.SPart.watals = function (vak, vraag, esc, meld) {
  'use strict';
  var gegevens = null, taal = document.documentElement.lang || undefined;
  var euro = function (c) { return (c / 100).toLocaleString(taal, { style: 'currency', currency: 'EUR' }); };
  var getal = function (n) { return Number(n).toLocaleString(taal); };
  var meer = function (n, een, veel) { return getal(n) + ' ' + (n === 1 ? een : veel); };
  var rij = function (links, rechts) { return '<div class="item"><span>' + links + '</span><span class="stil">' + rechts + '</span></div>'; };
  var invoer = function (id, label, hint) {
    return '<div class="ds-inhoud-mt50"><label class="stil ds-schoolveld">' + label + '<input class="veld" id="' + id + '" inputmode="decimal" autocomplete="off" placeholder="' + hint + '"></label></div>';
  };
  var kiezer = function (lijst, leeg) {
    return lijst.length ? lijst.map(function (x) {
      return '<label class="item"><span>' + esc(x.naam) + '</span><input type="checkbox" data-wakies value="' + esc(x.id) + '"></label>';
    }).join('') : '<p class="stil">' + leeg + '</p>';
  };

  function velden(soort) {
    if (soort === 'leerlingen') return invoer('waProcent', 'Verandering in procenten', 'Bijvoorbeeld 20 of -10') +
      invoer('waMax', 'Grootste klas (leerlingen)', 'Uw eigen norm, mag leeg') + invoer('waUren', 'Lesuren per docent per week', 'Uw eigen norm, mag leeg');
    if (soort === 'uitval') return '<p class="stil">Wie valt uit?</p>' + kiezer(gegevens.docenten, 'Er zijn nog geen docenten toegelaten.');
    if (soort === 'lokaal') return '<p class="stil">Welk lokaal gaat dicht?</p>' + kiezer(gegevens.lokalen.map(function (n) { return { id: n, naam: n }; }), 'Er staat nog geen lokaal in een rooster.');
    return invoer('waProcent', 'Verandering in procenten', 'Bijvoorbeeld -10');
  }

  var lesrij = function (l, rechts) { return rij('<b>' + esc(l.klas) + '</b> · ' + esc(l.dag) + ' ' + esc(l.tijd) + (l.vak ? ' · ' + esc(l.vak) : ''), rechts); };
  /* Een lange lijst staat dicht; de conclusie erboven blijft zo in beeld. */
  var lijst = function (kop, rijen) { return rijen.length ? '<details' + (rijen.length <= 6 ? ' open' : '') + '><summary>' + kop + '</summary>' + rijen.join('') + '</details>' : ''; };

  var TOON = {
    leerlingen: function (u) {
      var h = rij('Leerlingen', getal(u.leerlingen.nu) + ' wordt <b>' + getal(u.leerlingen.dan) + '</b>');
      if (u.klassenNodig !== null) h += rij('Klassen boven uw grootste klas', '<b>' + getal(u.teVol) + '</b>') +
        rij('Klassen nodig', '<b>' + getal(u.klassenNodig) + '</b>' + (u.extraKlassen ? ', dat zijn er ' + getal(u.extraKlassen) + ' bij' : ', dat past in wat u heeft'));
      if (u.extraKlassen && u.extraLesuren !== null) h += rij('Extra lesuren per week', '<b>' + getal(u.extraLesuren) + '</b> (' + getal(u.lesurenPerKlas) + ' per klas, het gemiddelde van uw roosters)');
      if (u.extraKlassen && u.extraDocenten !== null) h += rij('Extra volledige docenten', '<b>' + getal(u.extraDocenten) + '</b>');
      return h + lijst('Per klas', u.klassen.map(function (k) {
        return rij(esc(k.klas), getal(k.nu) + ' wordt ' + getal(k.dan) + (k.teVol ? ' <span class="tag aan">te vol</span>' : ''));
      }));
    },
    uitval: function (u) {
      return rij('Klassen zonder docent', '<b>' + (u.zonderDocent.map(esc).join(', ') || 'geen') + '</b>') +
        (u.deels.length ? rij('Klassen met nog een andere vaste docent', u.deels.map(esc).join(', ')) : '') +
        rij('Lesuren per week zonder docent', '<b>' + getal(u.lesuren) + '</b>') +
        (u.lessen.length ? rij('Niet op te vangen in een eerste verdeling', '<b>' + meer(u.nietOpTeVangen, 'les', 'lessen') + '</b>') : '') +
        lijst('Per les: wie heeft dat uur geen eigen klas?', u.lessen.map(function (l) { return lesrij(l, l.vrij.length ? l.vrij.map(esc).join(', ') : 'niemand'); }));
    },
    lokaal: function (u) {
      return rij('Lessen die weg moeten', '<b>' + getal(u.lessen.length) + '</b>') +
        rij('Past in een ander lokaal', '<b>' + getal(u.verplaatsbaar) + '</b>') + rij('Geen plek op dat uur', '<b>' + getal(u.zonderPlek) + '</b>') +
        lijst('Per les: waar is plek?', u.lessen.map(function (l) { return lesrij(l, l.naar ? 'naar ' + esc(l.naar) : 'geen lokaal vrij'); }));
    },
    budget: function (u) {
      return rij('Totaal', euro(u.totaal.nu) + ' wordt <b>' + euro(u.totaal.dan) + '</b>') + rij('Al uitgegeven', euro(u.totaal.besteed)) +
        rij('Budgetten met een tekort', '<b>' + getal(u.tekort) + '</b>') +
        lijst('Per budget', u.budgetten.map(function (b) {
          return rij(esc(b.naam), euro(b.nu) + ' wordt ' + euro(b.dan) + ' · ' + (b.over < 0 ? '<b>' + euro(-b.over) + ' te kort</b>' : 'nog ' + euro(b.over)));
        }));
    }
  };

  function reken() {
    var soort = vak.querySelector('#waSoort').value, w = function (id) { var e = vak.querySelector(id); return e ? e.value : ''; };
    var gekozen = Array.prototype.map.call(vak.querySelectorAll('[data-wakies]:checked'), function (x) { return x.value; });
    vraag({ soort: soort, procent: w('#waProcent'), maxPerKlas: w('#waMax'), urenPerDocent: w('#waUren'), docenten: gekozen, lokalen: gekozen }).then(function (r) {
      if (r.body.error) return meld(r.body.error);
      var uit = vak.querySelector('#waUit');
      uit.innerHTML = '<div class="kop ds-inhoud-mt60">Uitkomst</div>' + TOON[soort](r.body.uitkomst) +
        r.body.ontbreekt.map(function (t) { return '<p class="stil">' + esc(t) + '</p>'; }).join('') + '<p class="stil">' + esc(r.body.let) + '</p>';
    });
  }

  vraag({}).then(function (r) {
    if (r.body.error) { vak.remove(); return; }
    gegevens = r.body;
    vak.innerHTML = '<div class="kop">Wat als?</div>' +
      '<p class="stil">Reken een verandering door voordat u besluit. Er wordt niets gewijzigd of bewaard.</p>' +
      '<div class="rij ds-inhoud-mt60"><select class="veld" id="waSoort" aria-label="Wat verandert er?"><option value="leerlingen">Meer of minder leerlingen</option>' +
      '<option value="uitval">Docenten vallen uit</option><option value="lokaal">Een lokaal gaat dicht</option><option value="budget">Het budget verandert</option></select></div>' +
      '<div id="waVelden"></div><div class="rij ds-inhoud-mt60"><button class="knop p" id="waReken" type="button">Reken door</button></div><div id="waUit" aria-live="polite"></div>';
    var kies = vak.querySelector('#waSoort'), wissel = function () { vak.querySelector('#waVelden').innerHTML = velden(kies.value); vak.querySelector('#waUit').innerHTML = ''; };
    kies.addEventListener('change', wissel);
    vak.querySelector('#waReken').addEventListener('click', reken);
    wissel();
  });
};
