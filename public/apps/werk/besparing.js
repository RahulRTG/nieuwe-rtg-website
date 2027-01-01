/* BankingOS in het Werk OS: wat de instelling heeft bespaard, waarom, en wat zij daarvoor
   betaalt (BANKINGOS.md). Dit scherm rekent niets uit: elk bedrag komt van de server, en wat
   voorlopig of betwist is staat er ook zo. */
(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, F = window.RTGWerkBesparingFormulieren, e = K.esc;
  const lijst = document.getElementById('mLijst');
  let data = null;
  async function laad() {
    const geldig = C.binding(); lijst.textContent = 'Besparingen laden…'; document.getElementById('mExtra').textContent = '';
    try {
      const r = await K.api('/api/bedrijf/bankingos/beeld', {}); if (!geldig() || !r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'De besparingen zijn niet beschikbaar.');
      data = r.body; lijst.innerHTML = data.overeenkomsten.length ? window.RTGWerkBesparingBeeld.teken(data) : '<p>Er is nog geen overeenkomst aangeboden.</p>';
    } catch (err) { if (geldig()) lijst.textContent = err.message; }
  }
  async function verstuur(soort, b) {
    const o = data.overeenkomsten.find(x => x.id === b.overeenkomstId);
    const r = await K.api('/api/bedrijf/bankingos/doe', { ...b, soort, versie: o.versie, idem: crypto.randomUUID() });
    if (!r.body.ok) throw new Error(r.body.error || 'Niet verwerkt.');
    await laad();
  }
  /* Een reden, bedrag of maand vragen in de pagina zelf, bij de knop waar het over gaat. */
  function vraag(k, b) {
    const f = document.createElement('form'); f.dataset.boVraagvorm = '';
    f.innerHTML = '<div class="ds-on-velden">' + (b.bedrag ? '<label>Bedrag in EUR<input class="veld" name="bedrag" type="number" min="0" step="0.01" required></label>' : '') + (b.maand ? '<label>Laatste maand<input class="veld" name="einde" type="month" required></label>' : '') +
      '<label>' + e(k.dataset.boVraag) + '<input class="veld" name="reden" maxlength="500" required></label></div><button class="knop" type="submit">Vastleggen</button><p role="status" data-bo-uit></p>';
    f._b = b; f._soort = k.dataset.boDoe; k.closest('.ds-on-acties, li').after(f); f.querySelector('input').focus();
  }
  lijst.addEventListener('click', async ev => {
    const erbij = ev.target.closest('[data-bo-erbij]'), k = ev.target.closest('[data-bo-doe]'), u = ev.target.closest('[data-bo-uitvoer]'), p = ev.target.closest('[data-bo-pdf]');
    if (erbij) erbij.insertAdjacentHTML('beforebegin', F.erbij(erbij.dataset.boErbij));
    if (k) {
      const b = JSON.parse(k.dataset.boB); if (k.dataset.boVraag) return vraag(k, b);
      k.disabled = true; try { await verstuur(k.dataset.boDoe, b); } catch (err) { k.disabled = false; K.meld(err.message); }
    }
    if (p) {
      const r = await K.api('/api/bedrijf/bankingos/factuur', { overeenkomstId: p.dataset.boVan, factuurId: p.dataset.boPdf });
      if (!(r.body instanceof Blob)) return K.meld(r.body.error || 'Download niet beschikbaar.');
      const url = URL.createObjectURL(r.body), a = document.createElement('a'); a.href = url; a.download = p.getAttribute('aria-label').replace('Download ', '') + '.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    if (u) {
      const r = await K.api('/api/bedrijf/bankingos/uitvoer', { overeenkomstId: u.dataset.boUitvoer }); if (!r.body.ok) return K.meld(r.body.error);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r.body.uitvoer, null, 2)], { type: 'application/json' })); a.download = 'bankingos-' + u.dataset.boUitvoer + '.json'; a.click(); URL.revokeObjectURL(a.href);
    }
  });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-bo], [data-bo-vraagvorm]')) return; ev.preventDefault(); if (f.dataset.bezig) return; f.dataset.bezig = '1';
    try {
      if (f._soort) { const { bedrag, maand, ...b } = f._b, x = f.elements; await verstuur(f._soort, { ...b, reden: x.reden.value, ...(bedrag ? { centen: Math.round(Number(x.bedrag.value) * 100) } : {}), ...(maand ? { einde: x.einde.value } : {}) }); }
      else { const p = f.closest('[data-bo-project]'); await verstuur(f.dataset.bo, { overeenkomstId: f.closest('[data-bo-overeenkomst]').dataset.boOvereenkomst, ...(p ? { projectId: p.dataset.boProject } : {}), ...(await F.lees(f)) }); }
    } catch (err) { f.querySelector('[data-bo-uit]').textContent = err.message; } finally { delete f.dataset.bezig; }
  });
  window.RTGWerkModules.MODULES.besparing = { titel: 'BankingOS: besparing en afrekening', laad };
})();
