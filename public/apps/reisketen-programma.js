/* Samenstellen in de bestaande offerte. Inspiratie is geen aanbod: codes,
   prijzen, rechten en beschikbaarheid worden nooit uit een sjabloon ingevuld. */
(function (w) {
  'use strict';
  var rollen = ['hotel', 'appartement', 'dmc', 'concierge', 'taxi', 'activiteit', 'local', 'wijnhuis', 'warenhuis', 'kapper', 'restaurant', 'overig'];
  var sjablonen = [
    { naam: 'Jubileum: een persoonlijk verblijf', rollen: ['hotel', 'concierge', 'warenhuis', 'kapper', 'taxi', 'restaurant', 'local'] },
    { naam: 'Terroir: ontmoeten, proeven en leren', rollen: ['appartement', 'taxi', 'wijnhuis', 'local', 'restaurant'] },
    { naam: 'De stad van een local', rollen: ['hotel', 'local', 'activiteit', 'restaurant'] },
    { naam: 'DMC: een verzorgde groepsdag', rollen: ['dmc', 'taxi', 'activiteit', 'concierge', 'restaurant'] }
  ];
  function node(tag, tekst) { var n = document.createElement(tag); if (tekst != null) n.textContent = tekst; return n; }
  function veld(host, naam, label, waarde, type, opties) {
    var l = node('label'), el = node(opties ? 'select' : 'input'); l.className = 'ds-veldlabel'; el.className = 'ds-invoer';
    el.name = naam; if (!opties) el.type = type || 'text';
    if (opties) opties.forEach(function (s) { var o = node('option', s); o.value = s; el.appendChild(o); });
    el.value = waarde == null ? '' : waarde; el.required = true;
    if (type === 'number') { el.min = '0'; el.max = '10000000'; el.step = '1'; }
    l.append(node('span', label), el); host.appendChild(l); return el;
  }
  function soort(rol) { return ['hotel', 'appartement'].includes(rol) ? 'verblijf' : rol === 'taxi' ? 'vervoer' : ['local', 'activiteit', 'wijnhuis'].includes(rol) ? 'activiteit' : 'dienst'; }
  function maak(form, o, reis, vervang) {
    var vak = node('section'); vak.className = 'ds-velden'; form.appendChild(vak);
    vak.appendChild(node('h4', 'Maak van losse diensten één ervaring'));
    var label = node('label'), aan = node('input'); aan.type = 'checkbox'; aan.checked = !!o.programma;
    label.append(aan, document.createTextNode(' Programma met persoonlijke planning en kostenraming')); vak.appendChild(label);
    var inhoud = node('div'); inhoud.className = 'ds-velden'; vak.appendChild(inhoud);
    var p = o.programma || {}, k = p.kosten || {}, hergebruikVan = p.hergebruikVan;
    var naam = veld(inhoud, 'programmanaam', 'Naam van de ervaring (zichtbaar voor de reiziger)', p.naam); naam.maxLength = 120;
    inhoud.appendChild(node('p', 'Dagen zijn relatief aan de reisdata in de voorwaarden. Tijden zijn lokale bestemmingstijden. Plan bij een verblijf het ontvangst- of incheckmoment, niet de hele overnachting. Geen live capaciteitscontrole.'));
    var minuten = veld(inhoud, 'voorbereidingMinuten', 'Geraamde voorbereiding (minuten, alleen voor verkoper)', k.voorbereidingMinuten, 'number');
    var uur = veld(inhoud, 'uurkostenCenten', 'Interne uurkosten (eurocenten)', k.uurkostenCenten, 'number');
    var overig = veld(inhoud, 'overigeCenten', 'Overige directe kosten (eurocenten)', k.overigeCenten, 'number');
    var raming = node('p'); raming.setAttribute('role', 'status'); inhoud.appendChild(raming);
    function reken() {
      var verkoop = 0, inkoop = 0, geldig = [minuten, uur, overig].every(function (el) { return el.value !== '' && el.validity.valid; });
      form.querySelectorAll('[data-onderdeel]').forEach(function (rij) {
        var prijs = rij.querySelector('[name="centen"]'), kost = rij.querySelector('[name="verschuldigdCenten"]');
        if (prijs.value === '' || kost.value === '' || !prijs.validity.valid || !kost.validity.valid) geldig = false;
        verkoop += Number(prijs.value); inkoop += Number(kost.value);
      });
      var bijdrage = verkoop - inkoop - Math.round(Number(minuten.value) * Number(uur.value) / 60) - Number(overig.value);
      raming.textContent = geldig ? 'Voorlopige bijdrage: € ' + (bijdrage / 100).toFixed(2) +
        (bijdrage < 0 ? ': de opgegeven kosten zijn hoger dan de verkoop.' : '.') +
        ' Alleen voor de verkoper; vóór belastingen, overhead, restituties en betaalfees. De server controleert bij aanbieden.' :
        'Vul de verkoop-, aanbieders- en voorbereidingskosten in om de voorlopige bijdrage te zien.';
    }
    form.addEventListener('input', reken);
    var keuze = node('select'); keuze.className = 'ds-invoer'; keuze.setAttribute('aria-label', 'Inspiratie of geëvalueerde structuur'); inhoud.appendChild(keuze);
    var bronnen = sjablonen.concat((reis.hergebruikOpties || []).map(function (b, i) {
      return { naam: 'Eigen geëvalueerde structuur ' + (i + 1) + ' · ' + b.les, momenten: b.momenten, hergebruikVan: b.hergebruikVan };
    }));
    bronnen.forEach(function (s, i) { var opt = node('option', s.naam); opt.value = String(i); keuze.appendChild(opt); });
    var toestemming = node('input'); toestemming.type = 'checkbox';
    var tl = node('label'); tl.append(toestemming, document.createTextNode(' Vervang mijn huidige onderdelen door deze lege structuur.')); inhoud.appendChild(tl);
    var toepassen = node('button', 'Structuur gebruiken'); toepassen.type = 'button'; toepassen.className = 'ds-knop ds-knop--stil'; inhoud.appendChild(toepassen);
    var melding = node('p'); melding.setAttribute('role', 'status'); inhoud.appendChild(melding);
    toepassen.addEventListener('click', function () {
      if (!toestemming.checked) { melding.textContent = 'Bevestig eerst dat uw huidige onderdelen mogen worden vervangen.'; return; }
      var bron = bronnen[Number(keuze.value)];
      hergebruikVan = bron.hergebruikVan;
      var ms = bron.momenten || bron.rollen.map(function (r, i) { return { rol: r, dag: 1, tijd: String(9 + i * 2).padStart(2, '0') + ':00', duurMinuten: 60, bufferMinuten: 30 }; });
      naam.value = bron.momenten ? 'Mijn persoonlijke programma' : bron.naam;
      vervang(ms.map(function (m) { return { id: 'deel-' + crypto.randomUUID(), wat: m.rol, soort: soort(m.rol), moment: m }; }));
      toestemming.checked = false; form._gewijzigd = true; toon();
      melding.textContent = 'Structuur klaar. Beoordeel de verbeterkeuze en vul zelf de persoonlijke invulling, aanbieders, productreferenties, prijzen en voorwaarden in.';
    });
    function toon() {
      reken();
      inhoud.hidden = !aan.checked;
      inhoud.toggleAttribute('data-programma-uit', !aan.checked);
      inhoud.querySelectorAll('input,select,button').forEach(function (el) { el.disabled = !aan.checked; });
      form.querySelectorAll('[data-programmamoment]').forEach(function (el) {
        el.hidden = !aan.checked; el.toggleAttribute('data-programma-uit', !aan.checked);
        el.querySelectorAll('input,select').forEach(function (v) { v.disabled = !aan.checked; });
      });
    }
    aan.addEventListener('change', function () { form._gewijzigd = true; toon(); });
    function regel(rij, deel) {
      var m = deel && (deel.moment || (p.momenten || []).find(function (x) { return x.id === deel.id; })) || {};
      var groep = node('div'); groep.className = 'ds-velden'; groep.dataset.programmamoment = ''; rij.appendChild(groep);
      veld(groep, 'programmaRol', 'Bijdrage aan de ervaring', m.rol || 'overig', null, rollen);
      var dag = veld(groep, 'dag', 'Reisdag (1-90)', m.dag, 'number'); dag.min = '1'; dag.max = '90';
      veld(groep, 'tijd', 'Lokale starttijd', m.tijd, 'time');
      var duur = veld(groep, 'duurMinuten', 'Duur van dit moment (minuten)', m.duurMinuten, 'number'); duur.min = '1'; duur.max = '1440';
      var buffer = veld(groep, 'bufferMinuten', 'Overstaptijd na dit moment (minuten)', m.bufferMinuten, 'number'); buffer.max = '1440';
    }
    function lees() {
      if (!aan.checked) return undefined;
      return { naam: naam.value, ...(hergebruikVan ? { hergebruikVan: hergebruikVan } : {}), kosten: { voorbereidingMinuten: minuten.value, uurkostenCenten: uur.value, overigeCenten: overig.value },
        momenten: Array.from(form.querySelectorAll('[data-onderdeel]')).map(function (rij) {
          var v = function (n) { return rij.querySelector('[name="' + n + '"]').value; };
          return { id: rij.dataset.onderdeel, rol: v('programmaRol'), dag: v('dag'), tijd: v('tijd'), duurMinuten: v('duurMinuten'), bufferMinuten: v('bufferMinuten') };
        }) };
    }
    return { regel: regel, lees: lees, toon: toon };
  }
  function normaliseer(p) {
    if (!p) return undefined;
    return { naam: p.naam.trim(), ...(p.hergebruikVan ? { hergebruikVan: p.hergebruikVan } : {}), kosten: { voorbereidingMinuten: Number(p.kosten.voorbereidingMinuten), uurkostenCenten: Number(p.kosten.uurkostenCenten), overigeCenten: Number(p.kosten.overigeCenten) },
      momenten: p.momenten.map(function (m) { return { id: m.id, rol: m.rol, dag: Number(m.dag), tijd: m.tijd, duurMinuten: Number(m.duurMinuten), bufferMinuten: Number(m.bufferMinuten) }; }).sort(function (a, b) { return a.dag - b.dag || a.tijd.localeCompare(b.tijd); }) };
  }
  w.RTGReisprogramma = { maak: maak, normaliseer: normaliseer };
})(window);
