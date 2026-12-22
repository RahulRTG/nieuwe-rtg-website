/* RTG Airport, de verkoop: een vlucht met stoelen en prijs in de verkoop
   zetten en zien wat er verkocht is. Reizigers staan er op codenaam; een order
   wijzigen doet het lid zelf, op een voorstel dat hij gezien heeft. */
(function (w) {
  'use strict';
  w.RTGLuchtVerkoop = function (L) {
    var R = w.RTGWerk, $ = R.$, esc = R.esc, item = R.item, api = L.api, stap = L.stap;
    var euro = function (c) { return '€ ' + (c / 100).toFixed(2).replace('.', ','); };
    var ELDERS = w.RTGLuchtElders(L, function () { laad(); });
    function verkoop() {
      $('#app').innerHTML = L.kopStuk('Verkoop') +
        L.uitleg('Oefenversie: er wordt niets afgerekend en er gaat geen ticket uit. Een stoel kan maar een keer worden verkocht.', 'Vlucht in de verkoop', '<div class="ds-veldgroep">' +
          L.veld('Vlucht', '<select class="ds-invoer" id="vkVlucht"></select>') +
          L.veld('Aantal stoelen', '<input class="ds-invoer" id="vkStoelen" type="number" min="1" max="900" value="180">') +
          L.veld('Prijs per stoel in euro', '<input class="ds-invoer" id="vkPrijs" inputmode="decimal" placeholder="129,00">') +
          L.veld('Vertrekt uit (alleen bij een aankomst)', '<input class="ds-invoer" id="vkUit" placeholder="Porto">') +
          L.veld('Naam van die luchthaven', '<input class="ds-invoer" id="vkPlek" placeholder="Luchthaven Porto">') +
          L.veld('Vluchtduur in minuten', '<input class="ds-invoer" id="vkDuur" type="number" min="10" max="1440">') +
          L.veld('Plek: breedte, lengte', '<input class="ds-invoer" id="vkPunt" placeholder="41.24, -8.68">') +
          L.veld('Tijdzone van die plek (leeg is Nederlandse tijd)', '<input class="ds-invoer" id="vkZone" placeholder="Europe/Lisbon">') + ELDERS.afspraken('vk') + '</div>' +
          '<button class="ds-knop ds-knop--primair ds-taak__actie" type="button" id="vkZet" data-ds-actie="Zet in de verkoop">Zet in de verkoop</button>') +
        ELDERS.html() + '<ul class="ds-lijst" id="vkLijst"></ul><div class="ds-collectie__kop"><h3 class="ds-kaart__titel">Orders</h3></div><ul class="ds-lijst" id="orLijst"></ul>' + L.aiBlok('Bijv. welke vlucht vraagt aandacht?');
      L.koppelBasis(); ELDERS.koppel();
      $('#vkZet').addEventListener('click', function () {
        var prijs = $('#vkPrijs').value.trim().replace(',', '.');
        if (!/^\d+(\.\d{1,2})?$/.test(prijs)) return L.meld('Vul een prijs in, bijvoorbeeld 129,00.');
        /* Weten we waar en wanneer hij landt, dan kan het lid zijn vervoer erbij boeken. */
        var punt = $('#vkPunt').value.split(',').map(Number), zone = $('#vkZone').value.trim() || undefined, aankomst, vertrek, komt = $('#vkVlucht').selectedOptions[0] && $('#vkVlucht').selectedOptions[0].dataset.soort === 'aankomst';
        if ($('#vkPlek').value.trim() || $('#vkPunt').value.trim() || $('#vkDuur').value) {
          if (punt.length !== 2 || isNaN(punt[0]) || isNaN(punt[1])) return L.meld('Vul de plek in als breedte, lengte.');
          if (komt) vertrek = { plaats: $('#vkUit').value.trim(), label: $('#vkPlek').value.trim(), minuten: Number($('#vkDuur').value), lat: punt[0], lng: punt[1], zone: zone };
          else aankomst = { label: $('#vkPlek').value.trim(), minuten: Number($('#vkDuur').value), lat: punt[0], lng: punt[1], zone: zone };
        }
        stap(api('/api/lucht/verkoop/zet', Object.assign(ELDERS.lees('vk'), { aankomst: aankomst, vertrek: vertrek, id: $('#vkVlucht').value, stoelen: Number($('#vkStoelen').value), prijs: Math.round(Number(prijs) * 100) }))
          .then(function () { L.meld('In de verkoop.'); laad(); }));
      });
      stap(api('/api/lucht/bord', {}).then(function (r) {
        $('#vkVlucht').innerHTML = r.vluchten.filter(function (v) { return ['gepland', 'inchecken', 'onderweg'].indexOf(v.status) >= 0; })
          .map(function (v) { return '<option value="' + esc(v.id) + '" data-soort="' + esc(v.soort) + '">' + (v.soort === 'aankomst' ? 'Aankomst · ' : '') + esc(v.nummer + ' · ' + v.bestemming + ' · ' + v.datum + ' ' + v.tijd) + '</option>'; }).join('');
      }));
      laad();
    }
    function laad() {
      stap(api('/api/lucht/orders', {}).then(function (r) {
        $('#vkLijst').innerHTML = r.verkoop.length ? r.verkoop.map(function (v) {
          /* Wat niet over ons bord loopt, stuurt u hier bij: een vertraging of een annulering. */
          var el = v.soort === 'elders' ? '<button class="ds-knop ds-knop--stil" type="button" data-el-ver="' + esc(v.id) + '">Vertraging</button><button class="ds-knop ds-knop--stil" type="button" data-el-ann="' + esc(v.id) + '">Annuleer</button>' : '';
          return item({ aandacht: !!v.vertraging, kop: esc(v.nummer + ' · ' + (v.van || '?') + ' → ' + v.naar), meta: esc(v.datum + ' ' + v.tijd) + ' · ' + euro(v.prijs) + (v.vertraging ? ' · +' + v.vertraging + ' min' : ''), acties: el, stand: v.bezet + ' van ' + v.stoelen + ' vergeven' });
        }).join('') : R.leegRegel('Er staat nog geen vlucht in de verkoop.');
        L.klik('#vkLijst', '[data-el-ver]', function (b) {
          var m = w.prompt('Hoeveel minuten vertraging?', '30'); if (!m) return;
          stap(api('/api/lucht/vlucht/vertraag', { id: b.dataset.elVer, minuten: m, reden: w.prompt('Reden:', '') || '' }).then(function () { L.meld('Vertraging doorgegeven.'); laad(); }));
        });
        L.klik('#vkLijst', '[data-el-ann]', function (b) {
          if (!w.confirm('Deze aansluiting annuleren? Reizigers krijgen bericht.')) return;
          stap(api('/api/lucht/vlucht/status', { id: b.dataset.elAnn, status: 'geannuleerd' }).then(function () { L.meld('Geannuleerd.'); laad(); }));
        });
        $('#orLijst').innerHTML = r.orders.length ? r.orders.map(function (o) {
          return item({ aandacht: o.status !== 'actief' && o.status !== 'geannuleerd', kop: esc(o.codenaam), meta: esc(o.vlucht + ' · ' + o.datum) + ' · ' + o.reizigers + ' reiziger(s) · ' + euro(o.totaal), stand: esc(o.status.replace('-', ' ')) });
        }).join('') : R.leegRegel('Nog geen orders.');
        L.zetUit('vluchtorders', ['order', 'reiziger', 'vlucht', 'datum', 'reizigers', 'totaal in centen', 'status'],
          r.orders.map(function (o) { return [o.id, o.codenaam, o.vlucht, o.datum, o.reizigers, o.totaal, o.status]; }));
      }));
    }
    return { verkoop: verkoop };
  };
}(window));
