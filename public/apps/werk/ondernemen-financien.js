(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, M = window.RTGWerkModules, e = K.esc;
  const $ = id => document.getElementById(id);
  const euro = n => window.RTGWorkOndernemenUI.geld(n === null ? null : Math.round(n * 100), { valuta: 'EUR', decimalen: 2 });
  function posten(d, naam) {
    if (!d) return '<h3>' + naam + '</h3><p>Geen verbonden bron.</p>';
    return '<h3>' + naam + '</h3><p>' + e(d.aantal) + ' open posten · ' + e(euro(d.bedrag)) + '</p><ul>' +
      (d.posten || []).map(p => '<li>' + e(p.nummer) + ' · ' + e(p.klant || p.leverancier || '') + ' · ' + e(euro(p.totaal)) +
        (p.soort === 'terugbetaling' ? ' · terugbetaling' : p.soort === 'betaaltermijn' ? ' · termijn ' + e(p.termijn) : p.soort === 'betwisting' ? ' · betwist' : '') + ' · vervalt ' + e(p.vervaldatum || 'niet bekend') + (p.regelingStand === 'herbeoordelen' ? ' · betaalafspraak opnieuw beoordelen' : '') + '</li>').join('') + '</ul><p class="stil">' + e(d.voorbehoud || '') + '</p>';
  }
  function teken(d) {
    const k = d.kas;
    return '<section class="ds-ondernemen"><h3>' + e(d.verkoper.naam) + '</h3><p>' + e(d.let) + '</p>' +
      (k ? '<h3>Kasvooruitblik · 13 weken</h3><p>' + e(k.horizonUitleg) + '</p><p>' + e(k.saldoReden || 'Beginsaldo door u opgegeven op ' + k.stand.opgegeven) + '</p>' +
      '<div class="ds-on-tabel" tabindex="0" role="region" aria-label="Kasweken; horizontaal te verschuiven"><table><caption>Bekende bewegingen in EUR</caption><thead><tr><th>Periode</th><th>Inkomend</th><th>Uitgaand</th><th>Btw opzij</th><th>Beweging</th><th>Eindsaldo</th></tr></thead><tbody>' +
      k.weken.map(w => '<tr><th>Week ' + w.week + '</th>' + [w.inkomend, w.uitgaand, w.btwReservering, w.beweging, w.eindSaldo].map(n => '<td>' + e(euro(n)) + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div><p>Onzekere achterstallige ontvangsten: ' + e(euro(k.onzeker.bedrag)) + '.</p><p>' + e(k.voorbehoud) + '</p>' +
      (!k.belastingGemeten ? '<p>De belastingbron ontbreekt; de berekening is op dat punt onvolledig.</p>' : '<p>' + e(k.belastingDekking) + '</p>') : '<p>De kasbron is nog niet beschikbaar.</p>') +
      (k?.betwist ? '<p>Betwist en buiten de verwachte ontvangsten: ' + e(euro(k.betwist)) + '.</p>' : '') +
      '<details><summary>Eigen beginsaldo vastleggen</summary><form data-on-kassaldo><label>Door u gecontroleerd saldo in EUR<input class="veld" type="number" step="0.01" name="bedrag" required></label>' +
      '<label><input type="checkbox" name="akkoord" required> Ik bevestig dit saldo voor vandaag. Dit is mijn opgave, geen bankkoppeling.</label>' +
      '<button class="knop" type="submit">Saldo vastleggen</button><p role="status" data-on-kas-uit></p></form></details></section>';
  }
  async function laad() {
    const geldig = C.binding(); $('mLijst').textContent = 'Financiën laden…'; $('mExtra').textContent = '';
    try {
      const r = await K.api('/api/bedrijf/ondernemen/financien', {});
      if (!geldig() || !r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'De financiële bron is niet beschikbaar.');
      $('mLijst').innerHTML = teken(r.body) + window.RTGWerkGrootboek.vorm(); window.RTGWerkGrootboek.bind($('mLijst'), geldig); $('mExtra').innerHTML = posten(r.body.debiteuren, 'Debiteuren') + posten(r.body.crediteuren, 'Crediteuren');
    } catch (err) { if (geldig()) $('mLijst').textContent = err.message; }
  }
  $('mLijst').addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-kassaldo]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), uit = f.querySelector('[data-on-kas-uit]');
    const b = { bedragMinor: Math.round(Number(f.elements.bedrag.value) * 100), akkoord: f.elements.akkoord.checked };
    const afdruk = JSON.stringify(b);
    if (f._afdruk !== afdruk) { f._idem = crypto.randomUUID(); f._afdruk = afdruk; }
    f.dataset.bezig = '1';
    try {
      const r = await K.api('/api/bedrijf/ondernemen/kassaldo', { ...b, idem: f._idem });
      if (!geldig() || !r.isActueel() || !f.isConnected) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Het saldo kon niet worden vastgelegd.');
      await laad();
    } catch (err) { if (geldig() && f.isConnected) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  M.MODULES.financien = { titel: 'Financiën en liquiditeit', laad };
})();
