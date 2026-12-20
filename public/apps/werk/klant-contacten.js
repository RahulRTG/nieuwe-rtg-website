(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc, lijst = document.getElementById('mLijst');
  function rij(c = {}) {
    return '<fieldset data-klant-contact><legend>Contactpersoon</legend>' + [['naam', 'Naam contactpersoon', 60], ['rol', 'Rol contactpersoon', 40], ['email', 'E-mailadres contactpersoon', 80], ['telefoon', 'Telefoon contactpersoon', 24]]
      .map(([k, label, max]) => '<label>' + label + '<input class="veld" data-contact-veld="' + k + '" maxlength="' + max + '" value="' + e(c[k] || '') + '"' + (k === 'naam' ? ' required' : '') + '></label>').join('') +
      '<button class="knop" type="button" data-contact-weg>Contactpersoon verwijderen</button></fieldset>';
  }
  async function laad() {
    const geldig = C.binding(), r = await K.api('/api/bedrijf/klant');
    if (!geldig() || !r.isActueel()) return;
    if (!r.body.klanten) { lijst.textContent = r.body.error || 'Klanten niet beschikbaar.'; return; }
    lijst.innerHTML = r.body.klanten.map(k => '<details><summary>' + e(k.naam) + '</summary><p>' + e(k.branche || '') + '</p><p>' + e((k.producten || []).join(', ') || 'Nog geen producten') + '</p>' +
      '<button class="knop" type="button" data-contact-open="' + e(k.id) + '">Contactpersonen beheren</button><div data-contact-paneel></div></details>').join('') || '<p>Nog geen klanten.</p>';
  }
  lijst.addEventListener('click', async ev => {
    const knop = ev.target.closest('[data-contact-open]');
    if (knop) {
      if (knop.disabled) return;
      const geldig = C.binding(), uit = knop.nextElementSibling; knop.disabled = true;
      try {
        const r = await K.api('/api/bedrijf/klant/contacten/beeld', { klantId: knop.dataset.contactOpen });
        if (!geldig() || !r.isActueel() || !uit.isConnected) return;
        if (!r.body.ok) throw Error(r.body.error);
        uit.innerHTML = '<form data-contact-form="' + e(r.body.klantId) + '" data-versie="' + e(r.body.versie) + '"><div data-contact-rijen>' + r.body.contacten.map(rij).join('') +
          '</div><button class="knop" type="button" data-contact-toe>Contactpersoon toevoegen</button><button class="knop" type="submit">Contactpersonen opslaan</button><p role="status" data-contact-uit></p></form>';
      } catch (err) { if (geldig() && uit.isConnected) uit.textContent = err.message; }
      finally { knop.disabled = false; }
      return;
    }
    const actie = ev.target.closest('[data-contact-toe],[data-contact-weg]'); if (!actie) return;
    const f = actie.closest('[data-contact-form]'); if (!f || f.dataset.bezig) return;
    if (actie.hasAttribute('data-contact-toe')) {
      if (f.querySelectorAll('[data-klant-contact]').length >= 20) { K.meld('Maximaal twintig contactpersonen.'); return; }
      f.querySelector('[data-contact-rijen]').insertAdjacentHTML('beforeend', rij());
    } else actie.closest('[data-klant-contact]').remove();
  });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-contact-form]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), uit = f.querySelector('[data-contact-uit]');
    const b = { klantId: f.dataset.contactForm, versie: f.dataset.versie, contacten: [...f.querySelectorAll('[data-klant-contact]')].map(r =>
      Object.fromEntries([...r.querySelectorAll('[data-contact-veld]')].map(el => [el.dataset.contactVeld, el.value]))) };
    const afdruk = JSON.stringify(b);
    if (f._afdruk !== afdruk) { f._idem = crypto.randomUUID(); f._afdruk = afdruk; }
    f.dataset.bezig = '1';
    try {
      const r = await K.api('/api/bedrijf/klant/contacten/zet', { ...b, idem: f._idem });
      if (!geldig() || !r.isActueel() || !f.isConnected) return;
      if (!r.body.ok) throw Error(r.body.error);
      f.dataset.versie = r.body.versie; f._idem = null; f._afdruk = null;
      uit.textContent = 'Contactpersonen opgeslagen.';
    } catch (err) { if (geldig() && f.isConnected) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  window.RTGWorkKlantContacten = { laad };
})();
