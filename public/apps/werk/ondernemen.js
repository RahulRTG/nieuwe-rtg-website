(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, M = window.RTGWerkModules, UI = window.RTGWorkOndernemenUI;
  const $ = id => document.getElementById(id);
  let data, filter = {}, ronde = 0;
  const concepten = new Map();
  const sleutel = f => f.dataset.onForm + '|' + f.dataset.project;
  K.bijSessiewissel(() => { data = null; filter = {}; concepten.clear(); ++ronde; });
  function openModule(id) {
    if (!M.MODULES[id]) return;
    $('mKeuze').value = id; $('tabModules').click();
  }
  const geldig = () => {
    const binding = C.binding(), r = ronde;
    return () => binding() && r === ronde && $('mKeuze').value === 'ondernemen' && !$('vModules').hidden;
  };
  async function laad() {
    ++ronde;
    const actueel = geldig(); $('mLijst').textContent = 'Ondernemerssturing laden…'; $('mExtra').textContent = ''; data = null;
    try {
      const r = await K.api('/api/bedrijf/ondernemen', filter);
      if (!actueel() || !r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Het overzicht kon niet worden geladen.');
      data = r.body; $('mLijst').innerHTML = UI.teken(data, filter); $('mExtra').innerHTML = UI.aandacht(data);
      $('mLijst').querySelectorAll('[data-on-form]').forEach(f => {
        const c = concepten.get(sleutel(f)); if (!c) return;
        for (const [k, v] of Object.entries(c.waarden)) { const el = f.elements.namedItem(k); if (el) el.value = v; }
        f.closest('details').open = true; f.closest('[data-on-project]').open = true;
      });
    } catch (err) { if (actueel()) { $('mLijst').textContent = err.message; $('mExtra').textContent = ''; } }
  }
  function onthoud(f) {
    const key = sleutel(f), waarden = Object.fromEntries(new FormData(f)), afdruk = JSON.stringify(waarden);
    const oud = concepten.get(key);
    const c = { waarden, afdruk, idem: oud?.afdruk === afdruk ? oud.idem : crypto.randomUUID() };
    concepten.set(key, c); return c;
  }
  $('mLijst').addEventListener('input', ev => { const f = ev.target.closest('[data-on-form]'); if (f) { onthoud(f); f.querySelector('[data-on-uit]').textContent = ''; } });
  $('mLijst').addEventListener('change', ev => {
    const f = ev.target.closest('[data-on-form="uitgave"]');
    if (!f || ev.target.name !== 'leveranciersTaakId') return;
    const p = data?.opdrachten.find(x => x.id === f.dataset.project);
    const l = p?.geld?.leveranciers.find(x => x.id === ev.target.value);
    if (l) { f.elements.bedrag.value = l.bedragMinor / 100; f.elements.omschrijving.value = l.titel; }
    onthoud(f);
  });
  function minor(v, decimalen) {
    if (!new RegExp('^\\d+(?:\\.\\d{1,' + Math.max(1, decimalen) + '})?$').test(v || '')) throw new Error('Gebruik een geldig bedrag.');
    const [heel, fractie = ''] = v.split('.');
    if (fractie.length > decimalen) throw new Error('Dit bedrag heeft te veel decimalen.');
    const n = Number(heel) * 10 ** decimalen + Number(fractie.padEnd(decimalen, '0'));
    if (!Number.isSafeInteger(n)) throw new Error('Dit bedrag is te groot.');
    return n;
  }
  $('mLijst').addEventListener('submit', async ev => {
    const f = ev.target;
    if (f.matches('[data-on-filter]')) {
      ev.preventDefault(); filter = { ...Object.fromEntries(new FormData(f)), offset: 0 }; await laad(); return;
    }
    if (!f.matches('[data-on-form]')) return;
    ev.preventDefault(); if (f.dataset.bezig || !data) return;
    const p = data.opdrachten.find(x => x.id === f.dataset.project); if (!p) return;
    const actueel = geldig(), uit = f.querySelector('[data-on-uit]'), knop = f.querySelector('[type=submit]');
    const c = onthoud(f), b = c.waarden;
    f.dataset.bezig = '1'; knop.disabled = true; uit.textContent = 'Bezig…';
    try {
      const soort = f.dataset.onForm;
      const body = soort === 'uitgave' ? { ...b, projectId: p.id, idem: c.idem } : {
        projectId: p.id, bronVersie: p.bronVersie, prijsMinor: minor(b.prijs, p.geld.decimalen),
        minuten: Number(b.minuten), uurtariefMinor: minor(b.uurtarief, p.geld.decimalen),
        overigeKostenMinor: minor(b.overigeKosten, p.geld.decimalen), inkoopWijzigingBp: Math.round(Number(b.inkoopPct) * 100)
      };
      if (soort === 'scenario' && b.inkoopBasis !== '') body.inkoopBasisMinor = minor(b.inkoopBasis, p.geld.decimalen);
      if (soort === 'scenario') body.milieu = window.RTGWorkMilieu.lees(f);
      const r = await K.api(soort === 'uitgave' ? '/api/bedrijf/uitgave/maak' : '/api/bedrijf/ondernemen/scenario', body);
      if (!actueel() || !r.isActueel() || !f.isConnected) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Deze handeling is niet gelukt.');
      if (soort === 'scenario') uit.innerHTML = UI.uitkomst(r.body);
      else { concepten.delete(sleutel(f)); K.meld('Uitgave ingediend: ' + r.body.uitgave.id + '.'); await laad(); }
    } catch (err) { if (actueel() && f.isConnected) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; knop.disabled = false; }
  });
  document.addEventListener('click', async ev => {
    const start = ev.target.closest('[data-on-open]'); if (start) { openModule('ondernemen'); return; }
    const k = ev.target.closest('[data-on-module],[data-on-werk],[data-on-pagina]');
    if (!k || !k.closest('#vModules') || !geldig()()) return;
    if (k.dataset.onModule) { openModule(k.dataset.onModule); return; }
    if (k.dataset.onWerk) {
      const id = k.dataset.onWerk, offset = Number(k.dataset.offset);
      C.begin(); $('tabStart').click(); await window.RTGPraktijk.open(id, offset); return;
    }
    filter.offset = Number(k.dataset.onPagina); await laad();
  });
  M.MODULES.ondernemen = { titel: 'Ondernemerssturing', laad };
})();
