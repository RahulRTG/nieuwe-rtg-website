/* RTG Airport, de verkoop: een vlucht met stoelen en prijs in de verkoop
   zetten en zien wat er verkocht is. Reizigers staan er op codenaam; een order
   wijzigen doet het lid zelf, op een voorstel dat hij gezien heeft. */
(function (w) {
  'use strict';
  w.RTGLuchtVerkoop = function (L) {
    var R = w.RTGWerk, $ = R.$, esc = R.esc, item = R.item, api = L.api, stap = L.stap;
    var euro = function (c) { return '€ ' + (c / 100).toFixed(2).replace('.', ','); };
    var ELDERS = w.RTGLuchtElders(L, function () { laad(); }), VERKOOP = null, BORD = [];
    /* Staat de vlucht al in de verkoop, dan begint het formulier met wat er staat;
       opslaan verandert dan alleen wat u zelf verandert. */
    function vul() {
      if (!$('#vkVlucht')) return;   // intussen een ander scherm
      var id = $('#vkVlucht').value, v = (VERKOOP || []).find(function (x) { return x.id === id; }), o = v ? v.opzet : {}, p = o.aankomst || o.vertrek || {};
      var zet = function (n, x) { $('#vk' + n).value = x == null ? '' : x; };
      zet('Stoelen', v ? v.stoelen : 180); zet('Prijs', v ? (v.prijs / 100).toFixed(2).replace('.', ',') : ''); zet('Uit', p.plaats); zet('Plek', p.label);
      zet('Duur', p.minuten); zet('Punt', p.lat == null ? '' : p.lat + ', ' + p.lng); zet('Zone', p.zone); ELDERS.vul('vk', o);
    }
    /* Vluchten van het bord en de aansluitingen elders. Wat gekozen was blijft gekozen; staat
       dat er niet meer bij, dan hoort het formulier bij de vlucht die er nu staat. */
    function keuzes() {
      var was = $('#vkVlucht').value, elders = (VERKOOP || []).filter(function (v) { return v.soort === 'elders'; });
      $('#vkVlucht').innerHTML = BORD.concat(elders).map(function (v) {
        return '<option value="' + esc(v.id) + '" data-soort="' + esc(v.soort) + '"' + (v.id === was ? ' selected' : '') + '>' + (v.soort === 'aankomst' ? 'Aankomst · ' : v.soort === 'elders' ? 'Aansluiting · ' : '') + esc(v.nummer + ' · ' + (v.soort === 'elders' ? v.van + ' → ' + v.naar : v.bestemming)) + ' · ' + L.dag(v.datum) + ' ' + esc(v.tijd) + '</option>'; }).join('');
      if ($('#vkVlucht').value !== was) vul();
    }
    function vluchten() {
      return stap(api('/api/lucht/bord', { vanaf: $('#vkVanaf').value }).then(function (r) {
        if (!$('#vkVlucht')) return;
        BORD = r.vluchten.filter(function (v) { return ['gepland', 'inchecken', 'onderweg'].indexOf(v.status) >= 0; });
        keuzes();
        $('#vkMeer').textContent = r.meer ? 'Er staan nog ' + r.meer + ' vluchten later. Kies een latere dag om ze te zien.' : '';
      }));
    }
    function verkoop() {
      $('#app').innerHTML = L.kopStuk('Verkoop') +
        L.uitleg('Oefenversie: er wordt niets afgerekend en er gaat geen ticket uit. Een stoel kan maar een keer worden verkocht.', 'Vlucht in de verkoop', '<div class="ds-veldgroep">' +
          L.veld('Vluchten vanaf (leeg is vandaag)', '<input class="ds-invoer" id="vkVanaf" type="date">') +
          L.veld('Vlucht', '<select class="ds-invoer" id="vkVlucht"></select>') +
          L.veld('Aantal stoelen', '<input class="ds-invoer" id="vkStoelen" type="number" min="1" max="900" value="180">') +
          L.veld('Prijs per stoel in euro', '<input class="ds-invoer" id="vkPrijs" inputmode="decimal" placeholder="129,00">') +
          L.veld('Vertrekt uit (alleen bij een aankomst)', '<input class="ds-invoer" id="vkUit" placeholder="Porto">') +
          L.veld('Naam van die luchthaven', '<input class="ds-invoer" id="vkPlek" placeholder="Luchthaven Porto">') +
          L.veld('Reisduur in minuten', '<input class="ds-invoer" id="vkDuur" type="number" min="10" max="1440">') +
          L.veld('Plek: breedte, lengte', '<input class="ds-invoer" id="vkPunt" placeholder="41.24, -8.68">') +
          L.veld('Tijdzone van die plek (leeg is Nederlandse tijd)', '<input class="ds-invoer" id="vkZone" placeholder="Europe/Lisbon">') + ELDERS.afspraken('vk') + '</div><p class="ds-meta" id="vkMeer"></p>' +
          '<button class="ds-knop ds-knop--primair ds-taak__actie" type="button" id="vkZet" data-ds-actie="Zet in de verkoop">Zet in de verkoop</button>') +
        ELDERS.html() + '<ul class="ds-lijst" id="vkLijst"></ul><div class="ds-collectie__kop"><h3 class="ds-kaart__titel">Orders</h3></div><ul class="ds-lijst" id="orLijst"></ul>' + L.aiBlok('Bijv. welke vlucht vraagt aandacht?');
      L.koppelBasis(); ELDERS.koppel();
      $('#vkVlucht').addEventListener('change', vul);
      $('#vkVanaf').addEventListener('change', vluchten);
      $('#vkZet').addEventListener('click', function () {
        if (!VERKOOP) return L.meld('De verkoop is nog niet geladen. Probeer het zo opnieuw.');
        var prijs = $('#vkPrijs').value.trim().replace(',', '.');
        if (!/^\d+(\.\d{1,2})?$/.test(prijs)) return L.meld('Vul een prijs in, bijvoorbeeld 129,00.');
        /* Weten we waar en wanneer hij landt, dan kan het lid zijn vervoer erbij boeken.
           Een veld dat leeg meegaat, vervalt. */
        var punt = L.punt($('#vkPunt').value), zone = $('#vkZone').value.trim() || undefined, aankomst = null, soort = ($('#vkVlucht').selectedOptions[0] || { dataset: {} }).dataset.soort, komt = soort === 'aankomst', vertrek = soort === 'elders' ? undefined : null; // waar een aansluiting vertrekt ligt vast
        if ($('#vkPlek').value.trim() || $('#vkPunt').value.trim() || $('#vkDuur').value || (komt && $('#vkUit').value.trim())) {
          if (!punt) return L.meld('Vul de plek in als breedte, lengte.');
          if (komt) vertrek = { plaats: $('#vkUit').value.trim(), label: $('#vkPlek').value.trim(), minuten: Number($('#vkDuur').value), lat: punt[0], lng: punt[1], zone: zone };
          else aankomst = { label: $('#vkPlek').value.trim(), minuten: Number($('#vkDuur').value), lat: punt[0], lng: punt[1], zone: zone };
        }
        stap(api('/api/lucht/verkoop/zet', Object.assign(ELDERS.lees('vk'), { aankomst: aankomst, vertrek: vertrek, id: $('#vkVlucht').value, stoelen: Number($('#vkStoelen').value), prijs: Math.round(Number(prijs) * 100) }))
          .then(function () { L.meld('In de verkoop.'); return laad(); }));   // wat u intussen typte, blijft staan
      });
      Promise.all([vluchten(), laad()]).then(vul);
    }
    function laad() {
      return stap(api('/api/lucht/orders', {}).then(function (r) {
        if (!$('#vkVlucht')) return;
        VERKOOP = r.verkoop; keuzes();
        $('#vkLijst').innerHTML = r.verkoop.length ? r.verkoop.map(function (v) {
          /* Wat niet over ons bord loopt, stuurt u hier bij: een vertraging of een annulering. */
          var el = v.soort === 'elders' ? '<button class="ds-knop ds-knop--stil" type="button" data-el-ver="' + esc(v.id) + '">Vertraging</button><button class="ds-knop ds-knop--stil" type="button" data-el-ann="' + esc(v.id) + '">Annuleer</button>' : '';
          return item({ aandacht: !!v.vertraging, kop: esc(v.nummer + ' · ' + (v.van || '?') + ' → ' + v.naar), meta: L.dag(v.datum) + ' ' + esc(v.tijd) + ' · ' + euro(v.prijs) + (v.vertraging ? ' · +' + v.vertraging + ' min' : ''), acties: el, stand: v.bezet + ' van ' + v.stoelen + ' vergeven' });
        }).join('') : R.leegRegel('Er staat nog geen vlucht in de verkoop.');
        L.klik('#vkLijst', '[data-el-ver]', function (b) {
          var m = w.prompt('Hoeveel minuten later vertrekt hij? Geef dit alleen door als hij nog niet weg is. Met een min ervoor gaat er af.', '30'); if (!m) return;
          var reden = w.prompt('Reden:', ''); if (reden === null) return;
          stap(api('/api/lucht/vlucht/vertraag', { id: b.dataset.elVer, minuten: m, reden: reden }).then(L.gedaan('Vertraging doorgegeven.')).then(laad));
        });
        L.klik('#vkLijst', '[data-el-ann]', function (b) {
          var v = r.verkoop.find(function (x) { return x.id === b.dataset.elAnn; });
          if (!w.confirm(v.nummer + ' naar ' + v.naar + ' op ' + L.dag(v.datum) + ' om ' + v.tijd + ' annuleren? Reizigers krijgen bericht.')) return;
          stap(api('/api/lucht/vlucht/status', { id: b.dataset.elAnn, status: 'geannuleerd' }).then(L.gedaan('Geannuleerd.')).then(laad));
        });
        $('#orLijst').innerHTML = r.orders.length ? r.orders.map(function (o) {
          return item({ aandacht: o.status !== 'actief' && o.status !== 'geannuleerd', kop: esc(o.codenaam), meta: esc(o.vlucht) + ' · ' + L.dag(o.datum) + ' · ' + o.reizigers + ' reiziger(s) · ' + euro(o.totaal), stand: esc(o.status.replace('-', ' ')) });
        }).join('') : R.leegRegel('Nog geen orders.');
        L.zetUit('vluchtorders', ['order', 'reiziger', 'vlucht', 'datum', 'reizigers', 'totaal in centen', 'status'],
          r.orders.map(function (o) { return [o.id, o.codenaam, o.vlucht, o.datum, o.reizigers, o.totaal, o.status]; }));
      }));
    }
    return { verkoop: verkoop };
  };
}(window));
