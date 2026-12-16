(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc;
  const voorbeelden = new WeakMap();
  const geld = n => window.RTGWorkOndernemenUI.geld(Math.round(n * 100), { valuta: 'EUR', decimalen: 2 });
  function formulier(p) {
    if (!p.geld) return '';
    if (p.factuurRef) return '<button class="knop" type="button" data-on-factuur-pdf="' + e(p.id) + '">Factuur downloaden</button><span data-on-pdf-uit role="status"></span><details><summary>Ontvangsten en betwisting</summary><button class="knop" type="button" data-on-debiteur="' + e(p.id) + '">Factuurafwikkeling openen</button><div data-on-debiteur-beeld></div></details>';
    if (p.geld.valuta !== 'EUR' || !['bevestigd','ingepland','uitgevoerd','afgerond'].includes(p.stand)) return '';
    return '<details><summary>Factuur maken</summary><p>De verkoper volgt uw gekoppelde entiteit en zaak. Uw gekoppelde eigenaarsaccount bevestigt de boeking.</p>' +
      '<form data-on-factuur="' + e(p.id) + '"><label>Omschrijving<input class="veld" name="omschrijving" maxlength="120" value="' + e(p.naam) + '" required></label>' +
      '<p>Geaccepteerd totaal inclusief btw: ' + e(geld(p.geld.afgesprokenMinor / 100)) + '</p>' +
      '<input type="hidden" name="bedrag" value="' + p.geld.afgesprokenMinor + '">' +
      ((p.taken.factureerbaar || []).length ? '<fieldset><legend>Goedgekeurde uren bij deze factuur voegen</legend>' + p.taken.factureerbaar.map(r => '<label><input type="checkbox" name="urenIds" value="' + e(r.id) + '"> ' + e(r.datum) + ' · ' + e(r.minuten) + ' minuten · ' + e(r.omschrijving) + '</label>').join('') + '</fieldset>' : '') +
      '<label>Uw btw-percentage<input class="veld" type="number" name="btw" min="0" max="100" step="0.01" required></label>' +
      '<label>Betaaltermijn in dagen<input class="veld" type="number" name="betaaltermijn" min="1" max="365" value="14" required></label>' +
      '<button class="knop" type="submit">Factuurvoorbeeld controleren</button><div data-on-factuur-uit role="status" aria-live="polite"></div></form></details>';
  }
  const lijst = document.getElementById('mLijst');
  lijst.addEventListener('input', ev => { const f = ev.target.closest('[data-on-factuur]'); if (f) { voorbeelden.delete(f); f.querySelector('[data-on-factuur-uit]').textContent = ''; } });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-factuur]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), versie = K.sessieVersie(), uit = f.querySelector('[data-on-factuur-uit]');
    const actueel = () => geldig() && versie === K.sessieVersie() && f.isConnected;
    f.dataset.bezig = '1';
    try {
      const data = new FormData(f), v = Object.fromEntries(data), body = { projectId: f.dataset.onFactuur, betaaltermijn: Number(v.betaaltermijn),
        urenIds: data.getAll('urenIds'), regels: [{ omschrijving: v.omschrijving, aantal: 1, stukMinor: Number(v.bedrag), btw: Number(v.btw) }] };
      const oud = voorbeelden.get(f), boeken = ev.submitter?.hasAttribute('data-on-factuur-boek');
      if (boeken && !oud) throw new Error('Controleer eerst opnieuw het factuurvoorbeeld.');
      const b = boeken ? { ...body, bronVersie: oud.bronVersie, idem: oud.idem, akkoord: true } : body;
      const r = await K.api(boeken ? '/api/bedrijf/ondernemen/factuur/boek' : '/api/bedrijf/ondernemen/factuur/voorbeeld', b);
      if (!actueel() || !r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'De factuur kon niet worden verwerkt.');
      if (boeken) { K.meld('Open factuur ' + r.body.factuur.nummer + ' geboekt.'); await window.RTGWerkModules.laad(); return; }
      voorbeelden.set(f, { bronVersie: r.body.bronVersie, idem: crypto.randomUUID() });
      uit.innerHTML = '<p>' + e(r.body.verkoper.naam) + ' → ' + e(r.body.klant.naam) + '</p><p>Exclusief btw ' + e(geld(r.body.subtotaal)) +
        ' · btw ' + e(geld(r.body.btwBedrag)) + ' · totaal ' + e(geld(r.body.totaal)) + '</p><p>' + e(r.body.let) +
        '</p><button class="knop" type="submit" data-on-factuur-boek>Bevestigen en factuur boeken</button>';
    } catch (err) { if (actueel()) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  lijst.addEventListener('click', async ev => {
    const k = ev.target.closest('[data-on-factuur-pdf]'); if (!k || k.disabled) return;
    const geldig = C.binding(), uit = k.nextElementSibling; k.disabled = true;
    try {
      const r = await K.api('/api/bedrijf/ondernemen/factuur/pdf', { projectId: k.dataset.onFactuurPdf,
        ...(k.dataset.onCreditPdf ? { creditnotaId: k.dataset.onCreditPdf } : {}) });
      if (!geldig() || !r.isActueel() || !k.isConnected) return;
      if (r.status !== 200 || !(r.body instanceof Blob)) throw new Error(r.body.error || 'Download niet beschikbaar.');
      const url = URL.createObjectURL(r.body), a = document.createElement('a');
      a.href = url; a.download = k.dataset.onCreditPdf ? 'creditnota.pdf' : 'factuur.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { if (geldig() && k.isConnected) uit.textContent = err.message; }
    finally { k.disabled = false; }
  });
  window.RTGWorkFactuur = { formulier };
})();
