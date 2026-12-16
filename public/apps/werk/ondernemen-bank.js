(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc, voorbeelden = new WeakMap();
  const geld = n => window.RTGWorkOndernemenUI.geld(n, { valuta: 'EUR', decimalen: 2 });
  const lijst = document.getElementById('mLijst');
  function formulier(d, id) {
    const b = d.bankafstemming;
    if (!b?.beschikbaar) return '<h4>Rekeningafstemming</h4><p>' + e(b?.uitleg || b?.error || 'Rekeningbron niet beschikbaar.') + '</p>';
    const h = b.historie, opgaven = d.afwikkeling.historie.filter(r => ['ontvangst', 'terugbetaling'].includes(r.soort) &&
      !d.afwikkeling.historie.some(x => x.correctieVan === r.id) && !h.some(x => x.actief && x.opgaveId === r.id));
    const uitleg = '<p>' + e(b.uitleg) + '</p><p>Rekening: ' + e(b.iban) + ' · ' + b.aantal + ' mutaties in deze selectie.</p>';
    const einde = '<label>Toelichting afstemming<textarea class="veld" name="reden" maxlength="500" required></textarea></label>' +
      '<button class="knop" type="submit">Afstemmingsvoorbeeld controleren</button><div data-on-bank-uit role="status" aria-live="polite"></div></form>';
    const historie = h.map(k => '<li>' + e(k.boekingId) + ' · ' + e(geld(k.bedragMinor)) + ' · ' + e(k.reden) + ' · ' +
      e(k.afgestemd ? 'Afgestemd' : k.actief ? 'Verschil: ' + (!k.opgaveActueel ? 'betaalopgave gewijzigd of hersteld' : 'rekeningbron gewijzigd of onzeker') : k.soort === 'ontkoppeling' ? 'Ontkoppeling vastgelegd' : 'Ontkoppeld') +
      (k.actief ? '<details><summary>Koppeling herstellen</summary><form data-on-bank="' + e(id) + '" data-bank-soort="bank-ontkoppel" data-bank-koppeling="' + e(k.id) + '">' + einde + '</details>' : '') + '</li>').join('');
    const nieuw = opgaven.length ? '<form data-on-bank="' + e(id) + '" data-bank-soort="bank-koppel">' +
      '<label>Betaalopgave<select class="veld" name="opgaveId" aria-label="Betaalopgave" required><option value="">Kies een opgave</option>' +
      opgaven.map(r => '<option value="' + e(r.id) + '">' + e(r.soort + ' · ' + r.referentie) + ' · ' + e(geld(r.bedragMinor)) + '</option>').join('') + '</select></label>' +
      '<label>Rekeningmutatie<select class="veld" name="boekingId" aria-label="Rekeningmutatie" required><option value="">Kies een mutatie</option>' +
      b.regels.map(r => '<option value="' + e(r.id) + '"' + (!r.geldig || !r.beschikbaarMinor ? ' disabled' : '') + '>' +
        e(r.id + ' · ' + r.richting + ' · ' + geld(r.bedragMinor) + ' · beschikbaar ' + geld(r.beschikbaarMinor) + ' · ' + r.stand + ' · ' + r.tegenrekening + ' · ' + r.omschrijving) + '</option>').join('') + '</select></label>' + einde : '<p>Geen nog te koppelen betaalopgaven op deze factuur.</p>';
    const pagina = '<div>' + (b.offset > 0 ? '<button class="knop" type="button" data-on-bank-pagina="' + e(id) + '" data-offset="' + Math.max(0, b.offset - 50) + '">Vorige rekeningmutaties</button>' : '') +
      (b.volgende !== null ? '<button class="knop" type="button" data-on-bank-pagina="' + e(id) + '" data-offset="' + b.volgende + '">Volgende rekeningmutaties</button>' : '') + '</div>';
    return '<section data-on-bank-blok><h4>Rekeningafstemming</h4>' + uitleg + (historie ? '<ol>' + historie + '</ol>' : '<p>Nog geen koppelingen vastgelegd.</p>') + nieuw + pagina + '</section>';
  }
  lijst.addEventListener('input', ev => {
    const f = ev.target.closest('[data-on-bank]'); if (!f) return;
    voorbeelden.delete(f); f.querySelector('[data-on-bank-uit]').textContent = '';
  });
  lijst.addEventListener('click', async ev => {
    const k = ev.target.closest('[data-on-bank-pagina]'); if (!k || k.disabled) return;
    const geldig = C.binding(), uit = k.closest('[data-on-debiteur-beeld]'); k.disabled = true;
    try { await window.RTGWorkDebiteuren.laad(k.dataset.onBankPagina, uit, geldig, { bankOffset: Number(k.dataset.offset) }); }
    catch (err) { if (geldig() && uit.isConnected) K.meld(err.message); }
    finally { k.disabled = false; }
  });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-bank]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), versie = K.sessieVersie(), uit = f.querySelector('[data-on-bank-uit]');
    const actueel = () => geldig() && versie === K.sessieVersie() && f.isConnected;
    const b = { documentSoort: 'bankafstemming', projectId: f.dataset.onBank, soort: f.dataset.bankSoort,
      opgaveId: f.elements.opgaveId?.value, boekingId: f.elements.boekingId?.value, koppelingId: f.dataset.bankKoppeling, reden: f.elements.reden.value };
    f.dataset.bezig = '1';
    try {
      const oud = voorbeelden.get(f), boeken = ev.submitter?.hasAttribute('data-on-bank-bevestig');
      if (boeken && (!oud || oud.invoer !== JSON.stringify(b))) throw new Error('Controleer eerst opnieuw het afstemmingsvoorbeeld.');
      const r = await K.api(boeken ? '/api/bedrijf/ondernemen/factuur/afwikkelen' : '/api/bedrijf/ondernemen/factuur/voorbeeld',
        boeken ? { ...b, akkoord: true, bronVersie: oud.bronVersie, idem: oud.idem } : b);
      if (!actueel() || !r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Afstemming niet verwerkt.');
      if (boeken) { await window.RTGWorkDebiteuren.laad(b.projectId, f.closest('[data-on-debiteur-beeld]'), actueel); return; }
      voorbeelden.set(f, { bronVersie: r.body.bronVersie, idem: crypto.randomUUID(), invoer: JSON.stringify(b) });
      uit.innerHTML = '<p>' + e(r.body.plan.soort === 'bank-koppel' ? 'Koppelen' : 'Ontkoppelen') + ': ' + e(geld(r.body.plan.bedragMinor)) +
        ' · ' + e(r.body.plan.boekingId) + ' · ' + e(r.body.bank.tegenrekening || 'Bron ontbreekt') + '</p><p>' + e(r.body.let) +
        '</p><button class="knop" type="submit" data-on-bank-bevestig>Bevestigen en afstemming vastleggen</button>';
    } catch (err) { if (actueel()) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  window.RTGWorkBankafstemming = { formulier };
})();
