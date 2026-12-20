(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc, voorbeelden = new WeakMap();
  const geld = n => window.RTGWorkOndernemenUI.geld(n, { valuta: 'EUR', decimalen: 2 });
  const lijst = document.getElementById('mLijst');
  const standen = { geen: 'Nog geen betaalafspraak', actief: 'Actieve betaalafspraak', gestopt: 'Betaalafspraak gestopt',
    herbeoordelen: 'Betaalafspraak opnieuw beoordelen', 'afgewikkeld': 'Geen onbetwiste termijnen meer open' };
  function rij(bedrag) {
    return '<fieldset data-on-termijn><legend>Betaaltermijn</legend><label>Vervaldatum termijn<input class="veld" type="date" data-termijn-datum required></label>' +
      '<label>Termijnbedrag in EUR<input class="veld" type="number" min="0.01" step="0.01" data-termijn-bedrag value="' + (bedrag || '') + '" required></label>' +
      '<button class="knop" type="button" data-on-termijn-weg>Termijn verwijderen</button></fieldset>';
  }
  function formulier(d, id) {
    const r = d.betaalregeling, s = d.afwikkeling;
    if (!r) return '';
    const begin = '<h4>Betaalafspraken</h4><p>' + e(standen[r.stand] || r.stand) + '</p>' +
      (r.reden ? '<p role="status">' + e(r.reden) + '</p>' : '') +
      '<p>Onbetwist open: ' + e(geld(s.verwachtMinor)) + ' · apart betwist: ' + e(geld(s.betwistMinor)) + '.</p>' +
      (r.termijnen.length ? '<ol>' + r.termijnen.map(t => '<li>' + e(t.datum) + ' · resterend ' + e(geld(t.resterendMinor)) + ' van ' + e(geld(t.bedragMinor)) + '</li>').join('') + '</ol>' : '') +
      '<p>U legt het klantakkoord zelf vast. Ontvangsten verminderen de oudste termijn en credits de laatste. Een betaalopgave is geen zelfstandig bankbewijs.</p>';
    const eind = '<label>Toelichting betaalafspraak<textarea class="veld" name="reden" maxlength="500" required></textarea></label>' +
      '<button class="knop" type="submit">Betaalafspraak controleren</button><div data-on-regeling-uit role="status" aria-live="polite"></div></form>';
    const nieuw = s.verwachtMinor > 0 ? '<details><summary>Betaalafspraak vastleggen of wijzigen</summary><form data-on-regeling="' + e(id) + '" data-regeling-soort="regeling-vastleggen">' +
      '<label>Datum klantakkoord<input class="veld" type="date" name="afgesprokenOp" required></label>' +
      '<label>Waar staat het klantakkoord?<textarea class="veld" name="klantBevestiging" maxlength="500" required></textarea></label>' +
      '<div data-on-termijnen>' + rij(s.verwachtMinor / 100) + '</div><button class="knop" type="button" data-on-termijn-toe>Termijn toevoegen</button>' + eind + '</details>' : '';
    const stop = r.historie.length && r.stand !== 'gestopt' ? '<details><summary>Bestaande betaalafspraak stoppen</summary><form data-on-regeling="' + e(id) + '" data-regeling-soort="regeling-stop">' + eind + '</details>' : '';
    const historie = r.historie.length ? '<details><summary>Historie betaalafspraken</summary><ol>' + r.historie.map(h => '<li>' +
      e(h.at) + ' · ' + e(h.soort === 'regeling-stop' ? 'Gestopt' : 'Afspraak vastgelegd') + ' · ' + e(h.reden) +
      (h.klantBevestiging ? '<p>Klantakkoord op ' + e(h.afgesprokenOp) + ': ' + e(h.klantBevestiging) + '</p>' : '') +
      (h.termijnen ? '<ul>' + h.termijnen.map(t => '<li>' + e(t.datum) + ' · ' + e(geld(t.bedragMinor)) + '</li>').join('') + '</ul>' : '') + '</li>').join('') + '</ol></details>' : '';
    return '<section data-on-regeling-blok>' + begin + nieuw + stop + historie + '</section>';
  }
  function verval(f) { voorbeelden.delete(f); f.querySelector('[data-on-regeling-uit]').textContent = ''; }
  lijst.addEventListener('input', ev => { const f = ev.target.closest('[data-on-regeling]'); if (f) verval(f); });
  lijst.addEventListener('click', ev => {
    const k = ev.target.closest('[data-on-termijn-toe],[data-on-termijn-weg]'); if (!k) return;
    const f = k.closest('[data-on-regeling]'); if (!f || f.dataset.bezig) return;
    if (k.hasAttribute('data-on-termijn-toe')) {
      if (f.querySelectorAll('[data-on-termijn]').length >= 60) { K.meld('Maximaal zestig termijnen.'); return; }
      f.querySelector('[data-on-termijnen]').insertAdjacentHTML('beforeend', rij());
    } else k.closest('[data-on-termijn]').remove();
    verval(f);
  });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-regeling]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), versie = K.sessieVersie(), uit = f.querySelector('[data-on-regeling-uit]');
    const actueel = () => geldig() && versie === K.sessieVersie() && f.isConnected;
    const b = { documentSoort: 'betaalregeling', projectId: f.dataset.onRegeling, soort: f.dataset.regelingSoort,
      reden: f.elements.reden.value, afgesprokenOp: f.elements.afgesprokenOp?.value, klantBevestiging: f.elements.klantBevestiging?.value,
      termijnen: [...f.querySelectorAll('[data-on-termijn]')].map(r => ({ datum: r.querySelector('[data-termijn-datum]').value,
        bedragMinor: Math.round(Number(r.querySelector('[data-termijn-bedrag]').value) * 100) })) };
    f.dataset.bezig = '1';
    try {
      const oud = voorbeelden.get(f), boeken = ev.submitter?.hasAttribute('data-on-regeling-bevestig');
      if (boeken && (!oud || oud.invoer !== JSON.stringify(b))) throw new Error('Controleer eerst opnieuw de betaalafspraak.');
      const r = await K.api(boeken ? '/api/bedrijf/ondernemen/factuur/afwikkelen' : '/api/bedrijf/ondernemen/factuur/voorbeeld',
        boeken ? { ...b, akkoord: true, bronVersie: oud.bronVersie, idem: oud.idem } : b);
      if (!actueel() || !r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Betaalafspraak niet verwerkt.');
      if (boeken) { await window.RTGWorkDebiteuren.laad(b.projectId, f.closest('[data-on-debiteur-beeld]'), actueel); return; }
      voorbeelden.set(f, { bronVersie: r.body.bronVersie, idem: crypto.randomUUID(), invoer: JSON.stringify(b) });
      const p = r.body.plan;
      uit.innerHTML = (p.termijnen ? '<ol>' + p.termijnen.map(t => '<li>' + e(t.datum) + ' · ' + e(geld(t.bedragMinor)) + '</li>').join('') + '</ol>' : '<p>De bestaande betaalafspraak wordt gestopt.</p>') +
        '<p>' + e(r.body.let) + '</p><button class="knop" type="submit" data-on-regeling-bevestig>Bevestigen en betaalafspraak vastleggen</button>';
    } catch (err) { if (actueel()) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  window.RTGWorkBetaalregeling = { formulier };
})();
