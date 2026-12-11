(function () {
  'use strict';
  let open = false;
  function dialoog(vul) {
    if (open) return Promise.reject(new Error('Rond eerst de open RTG-vraag af.'));
    open = true;
    return new Promise((resolve, reject) => {
      const d = document.createElement('dialog'); d.className = 'ds-dialoog ds-dialoog--appmedia';
      let gesloten = false;
      const sluit = waarde => { if (gesloten) return; gesloten = true; d.close(); d.remove(); open = false; resolve(waarde); };
      d.addEventListener('cancel', e => { e.preventDefault(); sluit(null); });
      try { vul(d, sluit); d.setAttribute('aria-label', d.querySelector('h2')?.textContent || 'RTG-bevestiging'); document.body.append(d); d.showModal(); }
      catch (e) { if (gesloten) return; gesloten = true; d.remove(); open = false; reject(e); }
    });
  }
  function element(naam, tekst, ouder) { const el = document.createElement(naam); el.textContent = tekst; ouder.append(el); return el; }
  function knop(tekst, ouder, doe) { const b = element('button', tekst, ouder); b.type = 'button'; b.className = 'ds-knop ds-knop--primair'; b.addEventListener('click', doe); return b; }
  async function kies() {
    const r = await dialoog((d, sluit) => {
      element('h2', 'Kies zelf een foto', d);
      element('p', 'Alleen deze foto wordt gecontroleerd en voor jou in deze app bewaard. Delen vraagt hierna een aparte bevestiging. PNG of JPEG, maximaal 4 MB. Camerametadata wordt verwijderd.', d);
      const label = element('label', 'Foto', d), bestand = document.createElement('input'); label.className = 'ds-veldlabel'; bestand.className = 'ds-invoer'; bestand.type = 'file'; bestand.accept = 'image/png,image/jpeg'; label.append(bestand);
      const beschrijving = element('label', 'Beschrijving voor mensen die het beeld niet zien', d), alt = document.createElement('textarea'); beschrijving.className = 'ds-veldlabel'; alt.maxLength = 240; alt.className = 'ds-invoer ds-invoer--tekst'; beschrijving.append(alt);
      const melding = element('p', '', d); melding.setAttribute('role', 'status');
      const bewaar = knop('Bewaren in deze app', d, async () => {
        const f = bestand.files[0];
        if (!f || f.size > 4 * 1024 * 1024 || !['image/png', 'image/jpeg'].includes(f.type) || !alt.value.trim()) { melding.textContent = 'Kies een PNG- of JPEG-foto tot 4 MB en beschrijf het beeld.'; return; }
        bewaar.disabled = true;
        try {
          const dataUrl = await new Promise((ja, nee) => { const lezer = new FileReader(); lezer.onload = () => ja(lezer.result); lezer.onerror = () => nee(new Error('Het bestand kon niet worden gelezen.')); lezer.readAsDataURL(f); });
          sluit({ dataUrl, alt: alt.value.trim(), verzoekId: crypto.randomUUID() });
        } catch (e) { melding.textContent = e.message; bewaar.disabled = false; }
      });
      knop('Annuleren', d, () => sluit(null)).className = 'ds-knop ds-knop--stil';
    });
    if (!r) throw new Error('Je hebt geen foto gekozen.');
    return r;
  }
  async function bevestig(p, lees) {
    // Ophalen vóór de vraag: nooit bevestigen op basis van een ontbrekend beeld.
    const beelden = await Promise.all(p.media.map(m => lees(m.id)));
    return dialoog((d, sluit) => {
      element('h2', 'Deze bijdrage delen via RTG', d); element('p', p.tekst, d);
      for (const b of beelden) { const img = document.createElement('img'); img.src = b.dataUrl; img.alt = b.media.alt; img.width = Math.min(480, b.media.width); d.append(img); element('p', b.media.alt, d); }
      element('p', p.publiek, d); element('p', p.let, d);
      knop('Deze tekst en foto delen', d, () => sluit(true)); knop('Niet delen', d, () => sluit(false)).className = 'ds-knop ds-knop--stil';
    });
  }
  window.RTGAppstoreMedia = { kies, bevestig };
})();
