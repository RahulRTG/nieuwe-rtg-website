(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc, voorbeelden = new WeakMap();
  const geld = n => window.RTGWorkOndernemenUI.geld(n, { valuta: 'EUR', decimalen: 2 });
  const lijst = document.getElementById('mLijst');
  function formulier(d, id) {
    const h = d.herinnering; if (!h) return '';
    return '<section data-on-herinnering-blok><h4>Betalingsherinnering</h4><p>Onbetwist vervallen: ' + e(geld(h.bedragMinor)) + '</p><p>' + e(h.let) + '</p>' +
      (h.reden ? '<p role="status">' + e(h.reden) + '</p>' : '') +
      (h.mogelijk ? '<details><summary>Herinnering voorbereiden</summary><form data-on-herinnering="' + e(id) + '">' +
      '<p>U verzendt vanuit uw eigen gekoppelde RTMail-account. Deze ingang bezorgt intern in RTMail; externe e-mail is nog niet aangesloten.</p>' +
      '<label>Klantcontact<select class="veld" name="contactIndex" aria-label="Klantcontact" required><option value="">Kies het opgeslagen klantcontact</option>' +
      (d.herinneringContacten || []).map(c => '<option value="' + c.index + '">' + e(c.naam) + ' · ' + e(c.email || 'Geen adres') + '</option>').join('') + '</select></label>' +
      '<p>Contactgegevens beheert u bij de klant.</p><label>Extra toelichting aan de klant<textarea class="veld" name="toelichting" maxlength="2000"></textarea></label>' +
      '<label>Interne reden voor herinnering<textarea class="veld" name="reden" maxlength="500" required></textarea></label>' +
      '<button class="knop" type="submit">Herinnering controleren</button><div data-on-herinnering-uit role="status" aria-live="polite"></div></form></details>' : '') +
      (h.historie.length ? '<details open><summary>Vastgelegde herinneringen</summary><ol>' + h.historie.map(r => '<li>' + e(r.at) + ' · ' + e(geld(r.bedragMinor)) +
      ' · van ' + e(r.van) + ' aan ' + e(r.naar) + '<p>RTMail-bericht ' + e(r.berichtId) + ' · intern vastgelegd; geen lees- of betaalbewijs.</p><p>' + e(r.reden) + '</p></li>').join('') + '</ol></details>' : '') + '</section>';
  }
  lijst.addEventListener('input', ev => { const f = ev.target.closest('[data-on-herinnering]'); if (f) { voorbeelden.delete(f); f.querySelector('[data-on-herinnering-uit]').textContent = ''; } });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-herinnering]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), versie = K.sessieVersie(), uit = f.querySelector('[data-on-herinnering-uit]');
    const actueel = () => geldig() && versie === K.sessieVersie() && f.isConnected;
    const b = { projectId: f.dataset.onHerinnering, contactIndex: f.elements.contactIndex.value === '' ? null : Number(f.elements.contactIndex.value),
      reden: f.elements.reden.value, toelichting: f.elements.toelichting.value };
    f.dataset.bezig = '1';
    try {
      const oud = voorbeelden.get(f), zenden = ev.submitter?.hasAttribute('data-on-herinnering-bevestig');
      if (zenden && (!oud || oud.invoer !== JSON.stringify(b))) throw new Error('Controleer eerst opnieuw de herinnering.');
      const r = await K.api(zenden ? '/api/bedrijf/ondernemen/factuur/herinnering/verstuur' : '/api/bedrijf/ondernemen/factuur/herinnering/voorbeeld',
        zenden ? { ...b, akkoord: true, bronVersie: oud.bronVersie, idem: oud.idem } : b);
      if (!actueel() || !r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Herinnering niet verwerkt.');
      if (zenden) { await window.RTGWorkDebiteuren.laad(b.projectId, f.closest('[data-on-debiteur-beeld]'), actueel); return; }
      voorbeelden.set(f, { bronVersie: r.body.bronVersie, idem: crypto.randomUUID(), invoer: JSON.stringify(b) });
      const p = r.body.plan;
      uit.innerHTML = '<p>Van: ' + e(p.van) + ' · aan: ' + e(p.naar) + '</p><p>' + e(p.onderwerp) + '</p>' +
        p.tekst.split('\n').map(l => '<p>' + e(l) + '</p>').join('') + '<p>' + e(r.body.let) + '</p>' +
        '<button class="knop" type="submit" data-on-herinnering-bevestig>Bevestigen en via RTMail verzenden</button>';
    } catch (err) { if (actueel()) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  window.RTGWorkHerinnering = { formulier };
})();
