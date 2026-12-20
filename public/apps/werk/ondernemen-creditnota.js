(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc, voorbeelden = new WeakMap();
  const geld = n => window.RTGWorkOndernemenUI.geld(n, { valuta: 'EUR', decimalen: 2 });
  const lijst = document.getElementById('mLijst');
  function formulier(d, id) {
    const stukken = (d.creditnotas || []).map(c => c.ontbreekt ? '<li>Een creditnota ontbreekt in de bron; controleer de administratie.</li>' :
      '<li>' + e(c.nummer) + ' · ' + e(geld(Math.round(c.totaal * 100))) + ' · ' + e(c.reden) +
      ' <button class="knop" type="button" data-on-factuur-pdf="' + e(id) + '" data-on-credit-pdf="' + e(c.id) + '">Creditnota downloaden</button><span role="status"></span></li>').join('');
    const ruimte = (d.creditruimte || []).filter(r => r.resterendMinor > 0);
    return '<h4>Creditnota’s</h4>' + (stukken ? '<ul>' + stukken + '</ul>' : '<p>Nog geen creditnota geboekt.</p>') +
      (ruimte.length ? '<details><summary>Geheel of gedeeltelijk crediteren</summary><form data-on-credit="' + e(id) + '"><p>Vul per oorspronkelijke regel het te corrigeren bedrag inclusief btw in. Laat niet te corrigeren regels op nul.</p>' +
      ruimte.map(r => '<label>' + e(r.omschrijving) + ' · maximaal ' + e(geld(r.resterendMinor)) +
        '<input class="veld" type="number" step="0.01" min="0" max="' + r.resterendMinor / 100 + '" value="0" data-credit-regel="' + r.bronRegel + '"></label>').join('') +
      '<label>Reden creditnota<textarea class="veld" name="reden" maxlength="500" required></textarea></label>' +
      '<label>Afgesproken terugbetaaldatum (als u moet terugbetalen)<input class="veld" type="date" name="terugbetaalDatum"></label>' +
      '<button class="knop" type="submit">Creditnotavoorbeeld controleren</button><div data-on-credit-uit role="status" aria-live="polite"></div></form></details>' : '<p>Alle factuurregels zijn volledig gecrediteerd.</p>');
  }
  lijst.addEventListener('input', ev => {
    const f = ev.target.closest('[data-on-credit]'); if (!f) return;
    voorbeelden.delete(f); f.querySelector('[data-on-credit-uit]').textContent = '';
  });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-credit]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), versie = K.sessieVersie(), uit = f.querySelector('[data-on-credit-uit]');
    const actueel = () => geldig() && versie === K.sessieVersie() && f.isConnected;
    const b = { documentSoort: 'creditnota', projectId: f.dataset.onCredit, reden: f.elements.reden.value,
      terugbetaalDatum: f.elements.terugbetaalDatum.value,
      creditregels: [...f.querySelectorAll('[data-credit-regel]')].map(x => ({ bronRegel: Number(x.dataset.creditRegel), bedragMinor: Math.round(Number(x.value) * 100) })).filter(x => x.bedragMinor > 0) };
    f.dataset.bezig = '1';
    try {
      const oud = voorbeelden.get(f), boeken = ev.submitter?.hasAttribute('data-on-credit-boek');
      if (boeken && (!oud || oud.invoer !== JSON.stringify(b))) throw new Error('Controleer eerst opnieuw het creditnotavoorbeeld.');
      const r = await K.api(boeken ? '/api/bedrijf/ondernemen/factuur/boek' : '/api/bedrijf/ondernemen/factuur/voorbeeld',
        boeken ? { ...b, akkoord: true, bronVersie: oud.bronVersie, idem: oud.idem } : b);
      if (!actueel() || !r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Creditnota niet verwerkt.');
      if (boeken) {
        K.meld('Creditnota ' + r.body.factuur.nummer + ' geboekt.');
        await window.RTGWorkDebiteuren.laad(b.projectId, f.closest('[data-on-debiteur-beeld]'), actueel); return;
      }
      voorbeelden.set(f, { bronVersie: r.body.bronVersie, idem: crypto.randomUUID(), invoer: JSON.stringify(b) });
      uit.innerHTML = '<p>Correctie op ' + e(r.body.origineelNummer) + ': ' + e(geld(r.body.totaalMinor)) +
        ' inclusief ' + e(geld(r.body.btwMinor)) + ' btw.</p><p>Daarna openstaand: ' + e(geld(r.body.openNaCreditMinor)) +
        ' · nog terug te betalen: ' + e(geld(r.body.terugTeBetalenMinor)) + '.</p><p>' + e(r.body.let) +
        '</p><button class="knop" type="submit" data-on-credit-boek>Bevestigen en creditnota boeken</button>';
    } catch (err) { if (actueel()) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  window.RTGWorkCreditnota = { formulier };
})();
