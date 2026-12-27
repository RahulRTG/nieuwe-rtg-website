(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, M = window.RTGWerkModules;
  const $ = id => document.getElementById(id);
  let filter = {}, ronde = 0;
  K.bijSessiewissel(() => { filter = {}; ++ronde; });
  async function laad() {
    const geldig = C.binding(), nummer = ++ronde;
    $('mLijst').textContent = 'Overdrachten laden…'; $('mExtra').textContent = '';
    try {
      const r = await K.api('/api/bedrijf/overdracht/beeld', filter);
      if (!geldig() || !r.isActueel() || nummer !== ronde) return;
      if (!r.body.ok) throw new Error(r.body.error || 'De overdrachten konden niet worden gelezen.');
      $('mLijst').innerHTML = window.RTGWorkOverdrachtUI.teken(r.body);
      $('mExtra').innerHTML = window.RTGWorkOverdrachtUI.aandacht(r.body);
    } catch (err) { if (geldig() && nummer === ronde) $('mLijst').textContent = err.message; }
  }
  $('mLijst').addEventListener('submit', async ev => {
    const f = ev.target;
    if (f.matches('[data-overdracht-filter]')) {
      ev.preventDefault(); filter = Object.fromEntries(new FormData(f)); await laad(); return;
    }
    if (!f.matches('[data-overdracht]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), uit = f.querySelector('[data-overdracht-uit]');
    const b = { ...Object.fromEntries(new FormData(f)), handeling: f.dataset.overdracht, taakId: f.dataset.taak,
      overdrachtId: f.dataset.overdrachtId, versie: Number(f.dataset.versie), bron: f.dataset.bron,
      akkoord: f.elements.akkoord.checked, capaciteit: !!f.elements.capaciteit?.checked, getest: !!f.elements.getest?.checked };
    if (f.dataset.confirmationDigest) b.confirmationDigest = f.dataset.confirmationDigest;
    const afdruk = JSON.stringify(b);
    if (f._afdruk !== afdruk) { f._afdruk = afdruk; f._idem = crypto.randomUUID(); }
    f.dataset.bezig = '1';
    try {
      const r = await K.api('/api/bedrijf/overdracht/wijzig', { ...b, idem: f._idem });
      if (!geldig() || !r.isActueel() || !f.isConnected) return;
      if (!r.body.ok) throw new Error(r.body.error || 'De overdracht kon niet worden verwerkt.');
      K.meld('Overdracht bijgewerkt.'); await laad();
    } catch (err) { if (geldig() && f.isConnected) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  $('mLijst').addEventListener('click', async ev => {
    const p = ev.target.closest('[data-overdracht-pagina]');
    if (p) { filter[p.dataset.overdrachtPagina] = Number(p.dataset.offset); await laad(); return; }
    const a = ev.target.closest('[data-overdracht-artikel]'); if (!a) return;
    const geldig = C.binding(), uit = a.parentElement.querySelector('[data-overdracht-kennis]');
    try {
      const r = await K.api('/api/bedrijf/kennis/lees', { artikelId: a.dataset.overdrachtArtikel });
      if (!geldig() || !r.isActueel() || !a.isConnected) return;
      uit.textContent = r.body.ok ? r.body.artikel.tekst : r.body.error;
    } catch (_) { if (geldig() && a.isConnected) uit.textContent = 'De werkinstructie kon niet worden geladen.'; }
  });
  M.MODULES.continuiteit = { titel: 'Afwezigheid en overdracht', laad };
})();
