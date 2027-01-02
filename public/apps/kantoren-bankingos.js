/* BankingOS in de kamer RTG Rekening: een overeenkomst aanbieden en afrekenen wat de
   instelling zelf heeft vastgesteld (BANKINGOS.md). Meten en goedkeuren staan hier niet,
   omdat RTG dat niet kan. Leeft naast kantoren.html en krijgt daar `api` en `meld` van. */
(function () {
  'use strict';
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
  var euro = function (c) { return new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format((c || 0) / 100); };
  var TEKST = [['naam', 'Naam van de overeenkomst'], ['scope', 'Welke processen en kosten vallen erbinnen'], ['rechtsgebied', 'Toepasselijk recht'],
    ['verificatie', 'Wie controleert onafhankelijk'], ['correctie', 'Hoe correcties verlopen'], ['geschillen', 'Hoe geschillen worden opgelost'],
    ['beeindiging', 'Hoe de overeenkomst eindigt'], ['exit', 'Uitvoer en overstap']];
  var KOPER = [['naam', 'Naam op de factuur'], ['adres', 'Adres'], ['plaats', 'Plaats'], ['btwNummer', 'Btw-nummer']];
  var veld = function (n, l, extra) { return '<label>' + esc(l) + '<input class="veld" name="' + n + '" required ' + (extra || 'maxlength="1000"') + '></label>'; };

  function kaart(o) {
    var s = o.stand, v = s.verschilCenten;
    var stand = o.geweigerd ? 'Geweigerd: ' + o.geweigerd : !o.getekend ? 'Wacht op de handtekening van de instelling'
      : 'Vastgestelde nettobesparing ' + euro(s.nettoGoedgekeurdCenten) + ' · gefactureerd ' + euro(s.gefactureerdCenten) + ' · voordeel instelling ' + euro(s.voordeelBankCenten);
    return '<div class="ds-on-opdracht"><b>' + esc(o.instelling) + '</b> · ' + esc(o.naam) + ' · ' + esc(o.bps / 100) + '% · ' + esc(o.van) + ' tot en met ' + esc(o.tot) +
      '<p>' + esc(stand) + '</p>' +
      (s.nettoOngeverifieerdCenten ? '<p>Nog niet goedgekeurd, dus geen omzet: ' + esc(euro(s.nettoOngeverifieerdCenten)) + ' nettobesparing.</p>' : '') +
      (o.geschillen ? '<p>Betwist: ' + esc(euro(s.betwistCenten)) + '. Dat deel is niet te factureren.</p>' : '') +
      (s.facturen.length ? '<p>' + s.facturen.map(function (f) { return esc(f.nummer) + ' ' + esc(euro(f.exclCenten)) + ' <button class="knop stil" type="button" data-bo-pdf="' + esc(f.id) + '" data-bo-van="' + esc(o.id) + '" aria-label="Download ' + esc(f.nummer) + '">Download</button>'; }).join(' · ') + ' (zonder btw)</p>' : '') +
      (o.getekend && v ? '<button class="knop" type="button" data-bo-reken="' + esc(o.id) + '">' + (v > 0 ? 'Factureer ' + esc(euro(v)) : 'Crediteer ' + esc(euro(-v))) + ' zonder btw</button>' : '') + '</div>';
  }
  function formulier() {
    return '<details><summary>Een overeenkomst aanbieden</summary><form class="ds-on-velden" data-bo-voorstel>' +
      veld('werkruimte', 'Werkruimtecode van de instelling', 'maxlength="20"') +
      veld('pct', 'Percentage van de nettobesparing', 'type="number" min="0.01" max="50" step="0.01"') +
      veld('van', 'Eerste maand', 'type="month"') + veld('tot', 'Laatste maand', 'type="month"') +
      '<label>Maximum vergoeding in EUR (leeg is geen maximum)<input class="veld" name="max" type="number" min="1" step="0.01"></label>' +
      '<label>Afrekenen per<select class="veld" name="facturatie"><option value="kwartaal">Kwartaal</option><option value="maand">Maand</option><option value="jaar">Jaar</option></select></label>' +
      TEKST.map(function (x) { return veld(x[0], x[1]); }).join('') + KOPER.map(function (x) { return veld('koper.' + x[0], x[1], 'maxlength="120"'); }).join('') +
      '<button class="knop" type="submit">Aanbieden</button></form><p class="stil">Er is geen veld voor een licentie, startbedrag of minimum. Die bestaan niet.</p></details>';
  }
  function laad(api, meld, bewaar) {
    var vak = document.getElementById('bankingosKamer'); if (!vak) return Promise.resolve();
    var opnieuw = function () { return laad(api, meld, bewaar); };
    return api('bankingos').then(function (r) {
      vak.innerHTML = (r.overeenkomsten.length ? r.overeenkomsten.map(kaart).join('') : '<p class="stil">Nog geen instelling aangesloten.</p>') + formulier();
      vak.querySelectorAll('[data-bo-reken]').forEach(function (b) {
        b.addEventListener('click', function () {
          var o = r.overeenkomsten.find(function (x) { return x.id === b.dataset.boReken; }); b.disabled = true;
          api('bankingos/afrekenen', { werkruimte: o.werkruimte, id: o.id, gezienCenten: o.stand.verschilCenten }).then(function (u) {
            meld(u.geboekt ? (u.soort === 'factuur' ? 'Factuur ' : 'Creditnota ') + u.nummer + ' staat vast.' : u.let); return opnieuw();
          }).catch(function (e) { b.disabled = false; meld(e.message); });
        });
      });
      vak.querySelectorAll('[data-bo-pdf]').forEach(function (b) {
        b.addEventListener('click', function () {
          var o = r.overeenkomsten.find(function (x) { return x.id === b.dataset.boVan; }); b.disabled = true;
          bewaar('bankingos/factuur', { werkruimte: o.werkruimte, id: o.id, factuurId: b.dataset.boPdf }, b.getAttribute('aria-label').replace('Download ', '') + '.pdf')
            .catch(function (e) { meld(e.message); }).then(function () { b.disabled = false; });
        });
      });
      vak.querySelector('[data-bo-voorstel]').addEventListener('submit', function (ev) {
        ev.preventDefault(); var f = ev.target, d = Object.fromEntries(new FormData(f)), knop = f.querySelector('button');
        var v = { bps: Math.round(Number(d.pct) * 100), van: d.van, tot: d.tot, facturatie: d.facturatie, modules: ['afstemming', 'kostenanalyse'],
          maxVergoedingCenten: d.max ? Math.round(Number(d.max) * 100) : null, koper: { land: 'NL' } };
        TEKST.forEach(function (x) { v[x[0]] = d[x[0]]; }); KOPER.forEach(function (x) { v.koper[x[0]] = d['koper.' + x[0]]; });
        knop.disabled = true;
        api('bankingos/voorstel', { werkruimte: d.werkruimte, voorwaarden: v }).then(function () { meld('Aangeboden. De instelling tekent in haar eigen werkruimte.'); return opnieuw(); })
          .catch(function (e) { knop.disabled = false; meld(e.message); });
      });
    }).catch(function (e) { vak.textContent = e.message; });
  }
  window.RTGBankingosKamer = { laad: laad };
})();
