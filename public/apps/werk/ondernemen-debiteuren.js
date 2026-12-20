(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc;
  const geld = n => window.RTGWorkOndernemenUI.geld(n, { valuta: 'EUR', decimalen: 2 });
  const lijst = document.getElementById('mLijst');
  function toon(d, id) {
    const s = d.afwikkeling;
    return '<p>Openstaand: ' + e(geld(s.openMinor)) + ' · betwist: ' + e(geld(s.betwistMinor)) + '</p><p>' + e(s.herkomst) + '</p>' +
      '<p>Gecrediteerd: ' + e(geld(s.creditMinor)) + ' · nog terug te betalen: ' + e(geld(s.terugTeBetalenMinor)) + '</p>' +
      (s.beginstand ? '<p>De ontvangst bevat een eerdere betaalnotitie van ' + e(geld(s.beginstand.ontvangenMinor)) + '; dit is geen afzonderlijk bankbewijs.</p>' : '') +
      '<ol>' + s.historie.map(r => '<li>' + e(r.soort) + ' · ' + e(geld(r.bedragMinor)) + ' · ' + e(r.reden) + ' · ' + e(r.datum || r.at.slice(0, 10)) + '</li>').join('') + '</ol>' +
      '<form data-on-afwikkeling="' + e(id) + '"><input type="hidden" name="versie" value="' + s.versie + '">' +
      '<label>Handeling<select class="veld" name="soort"><option value="ontvangst">Ontvangst opgeven</option><option value="terugbetaling">Uitgevoerde terugbetaling opgeven</option><option value="betwisting">Betwist bedrag vastleggen (0 = opgelost)</option><option value="herstel">Betaalopgave herstellen</option></select></label>' +
      '<label>Bedrag in EUR<input class="veld" name="bedrag" type="number" min="0" step="0.01"></label>' +
      '<label>Afschriftreferentie<input class="veld" name="referentie" maxlength="120"></label>' +
      '<label>Datum ontvangst of terugbetaling<input class="veld" name="datum" type="date"></label>' +
      '<label>Te herstellen betaalopgave<select class="veld" name="correctieVan"><option value="">Kies alleen bij herstel</option>' +
      s.historie.filter(r => ['ontvangst', 'terugbetaling'].includes(r.soort) && !s.historie.some(x => x.correctieVan === r.id)).map(r => '<option value="' + e(r.id) + '">' + e(r.soort) + ' · ' + e(r.referentie) + ' · ' + e(geld(r.bedragMinor)) + '</option>').join('') + '</select></label>' +
      '<label>Toelichting<textarea class="veld" name="reden" maxlength="500" required></textarea></label>' +
      '<label><input type="checkbox" name="akkoord" required> Ik heb de bron gecontroleerd en bevestig deze opgave.</label>' +
      '<button class="knop" type="submit">Opgave vastleggen</button><p role="status" data-on-afwikkeling-uit></p></form>' + window.RTGWorkCreditnota.formulier(d, id) + window.RTGWorkBankafstemming.formulier(d, id) + window.RTGWorkBetaalregeling.formulier(d, id) + window.RTGWorkHerinnering.formulier(d, id);
  }
  async function laad(id, uit, geldig, bank = {}) {
    const r = await K.api('/api/bedrijf/ondernemen/factuur/beeld', { projectId: id, ...bank });
    if (!geldig() || !r.isActueel() || !uit.isConnected) return;
    if (!r.body.ok) throw new Error(r.body.error || 'Factuur niet beschikbaar.');
    uit.innerHTML = toon(r.body, id);
  }
  lijst.addEventListener('click', async ev => {
    const knop = ev.target.closest('[data-on-debiteur]'); if (!knop || knop.disabled) return;
    const uit = knop.nextElementSibling, geldig = C.binding(); knop.disabled = true;
    try { await laad(knop.dataset.onDebiteur, uit, geldig); }
    catch (err) { if (geldig() && uit.isConnected) uit.textContent = err.message; }
    finally { knop.disabled = false; }
  });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-afwikkeling]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), uit = f.querySelector('[data-on-afwikkeling-uit]'), v = Object.fromEntries(new FormData(f));
    const b = { projectId: f.dataset.onAfwikkeling, versie: Number(v.versie), soort: v.soort, reden: v.reden,
      akkoord: f.elements.akkoord.checked, ...(v.soort === 'herstel' ? { correctieVan: v.correctieVan } : { bedragMinor: v.bedrag === '' ? null : Math.round(Number(v.bedrag) * 100) }),
      ...(['ontvangst', 'terugbetaling'].includes(v.soort) ? { datum: v.datum, referentie: v.referentie } : {}) };
    const afdruk = JSON.stringify(b);
    if (f._afdruk !== afdruk) { f._idem = crypto.randomUUID(); f._afdruk = afdruk; }
    f.dataset.bezig = '1';
    try {
      const r = await K.api('/api/bedrijf/ondernemen/factuur/afwikkelen', { ...b, idem: f._idem });
      if (!geldig() || !r.isActueel() || !f.isConnected) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Opgave niet verwerkt.');
      await laad(b.projectId, f.parentElement, geldig);
    } catch (err) { if (geldig() && f.isConnected) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  window.RTGWorkDebiteuren = { laad };
})();
