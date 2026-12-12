/* Selectie uit de bestaande bronprojectie; geen prijs- of voorraadkopie. */
(function (w) {
  'use strict';
  function node(tag, tekst) { var n = document.createElement(tag); if (tekst != null) n.textContent = tekst; return n; }
  function maak(rij, deel, aanbod, form) {
    var selectie = deel && deel.catalogus || null;
    var vak = node('div'); vak.className = 'ds-velden';
    var label = node('label'), kies = node('select'); label.className = 'ds-veldlabel'; kies.className = 'ds-invoer';
    label.append(node('span', 'Bestaand aanbod bij RTG'), kies); vak.appendChild(label);
    var lijst = aanbod && aanbod.beschikbaar ? aanbod.aanbiedingen : [];
    var zoeklabel = node('label'), zoek = node('input'); zoek.type = 'search'; zoek.maxLength = 160;
    zoeklabel.className = 'ds-veldlabel'; zoek.className = 'ds-invoer';
    zoeklabel.append(node('span', 'Zoek in aanbod, aanbieder of broncode'), zoek); vak.prepend(zoeklabel);
    var typelabel = node('label'), type = node('select'); typelabel.className = 'ds-veldlabel'; type.className = 'ds-invoer';
    var alle = node('option', 'Alle brontypen'); alle.value = ''; type.appendChild(alle);
    Array.from(new Set(lijst.map(function (b) { return b.type; }))).sort().forEach(function (t) {
      var opt = node('option', t); opt.value = t; type.appendChild(opt);
    }); typelabel.append(node('span', 'Filter op brontype'), type); zoeklabel.after(typelabel);
    var telling = node('p'); telling.setAttribute('role', 'status'); vak.appendChild(telling);
    function filter() {
      var vorige = kies.value, gevonden = 0, woorden = zoek.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
      kies.replaceChildren(); var leeg = node('option', 'Kies een actuele bron'); leeg.value = ''; kies.appendChild(leeg);
      lijst.forEach(function (b, i) {
        var tekst = [b.naam, b.titel, b.type, b.supplierCode, b.id].join(' ').toLocaleLowerCase();
        if ((type.value && type.value !== b.type) || !woorden.every(function (s) { return tekst.includes(s); })) return;
        var opt = node('option', b.naam + ' · ' + b.titel + ' · ' + b.type); opt.value = String(i); kies.appendChild(opt); gevonden++;
      });
      kies.value = Array.from(kies.options).some(function (o) { return o.value === vorige; }) ? vorige : '';
      telling.textContent = gevonden + ' van ' + lijst.length + ' bronverwijzingen. Filteren bewijst geen beschikbaarheid of geschiktheid; een bestaande koppeling blijft staan.';
      if (uitleg) kies.dispatchEvent(new Event('change'));
    }
    zoek.addEventListener('input', filter); type.addEventListener('change', filter); filter();
    var uitleg = node('p', aanbod && aanbod.uitleg || 'Geen aanbodbron aangesloten.'); vak.appendChild(uitleg);
    var status = node('p'); status.setAttribute('role', 'status'); vak.appendChild(status);
    function toon() { status.textContent = selectie ? 'Geselecteerde bron: ' + selectie.id + '. Wordt opnieuw gecontroleerd bij aanbieden, akkoord en nieuwe inning. Geen reservering.' : 'Handmatige bronreferentie: nog niet gecontroleerd in de catalogus.'; }
    var gebruik = node('button', 'Bron koppelen aan dit onderdeel'); gebruik.type = 'button'; gebruik.className = 'ds-knop ds-knop--stil'; vak.appendChild(gebruik);
    kies.addEventListener('change', function () {
      var b = kies.value === '' ? null : lijst[Number(kies.value)];
      uitleg.textContent = b ? (b.prijs ? 'Prijsindicatie € ' + b.prijs.bedrag.toFixed(2) + ' ' + b.prijs.eenheid + (b.prijs.vanaf ? ' (vanaf).' : '.') : 'Prijs op aanvraag.') +
        ' Bronmelding: ' + (b.beschikbaarheid || 'beschikbaarheid niet bewezen') + '. Verkoopprijs en vergoeding worden niet overgenomen.' : aanbod && aanbod.uitleg || 'Geen selectie.';
    });
    gebruik.addEventListener('click', function () {
      var b = kies.value === '' ? null : lijst[Number(kies.value)]; if (!b) return;
      selectie = { id: b.id, hash: b.hash };
      rij.querySelector('[name="supplierCode"]').value = b.supplierCode;
      rij.querySelector('[name="productRef"]').value = b.id;
      form._gewijzigd = true; toon();
    });
    var los = node('button', 'Verder met handmatige bronreferentie'); los.type = 'button'; los.className = 'ds-knop ds-knop--stil'; vak.appendChild(los);
    los.addEventListener('click', function () { selectie = null; form._gewijzigd = true; toon(); });
    ['supplierCode', 'productRef'].forEach(function (naam) {
      rij.querySelector('[name="' + naam + '"]').addEventListener('input', function () { selectie = null; toon(); });
    });
    rij.appendChild(vak); toon();
    return function () { return selectie ? { catalogus: { id: selectie.id, hash: selectie.hash } } : {}; };
  }
  w.RTGReisBronkeuze = { maak: maak };
})(window);
