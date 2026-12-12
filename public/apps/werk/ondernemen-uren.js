(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc, lijst = document.getElementById('mLijst');
  function velden(r, datum) {
    return '<label>Werkdatum<input class="veld" type="date" name="datum" value="' + e(r?.datum || datum) + '" required></label>' +
      '<label>Minuten<input class="veld" type="number" name="minuten" min="1" max="1440" value="' + e(r?.minuten || '') + '" required></label>' +
      '<label>Uitgevoerd werk<textarea class="veld" name="omschrijving" maxlength="500" required>' + e(r?.omschrijving || '') + '</textarea></label>' +
      '<label><input type="checkbox" name="factureerbaar"' + (r?.factureerbaar ? ' checked' : '') + '> Factureerbare tijd</label>';
  }
  function formulier(r, t, d) {
    const attrs = ' data-taak="' + e(t.id) + '" data-regel="' + e(r.id) + '" data-versie="' + r.versie + '"';
    return (r.magCorrigeren ? '<details><summary>Uren corrigeren</summary><form data-on-uren="correctie"' + attrs + '>' + velden(r, d.vandaag) +
      '<label>Reden correctie<textarea class="veld" name="reden" required maxlength="500"></textarea></label><button class="knop" type="submit">Correctie indienen</button><p role="status" data-on-uren-uit></p></form></details>' : '') +
      (r.magBeoordelen ? '<form data-on-uren="beoordeling"' + attrs + '><label>Motivering<textarea class="veld" name="reden" required maxlength="500"></textarea></label>' +
        '<button class="knop" type="submit" value="goedkeuren">Uren goedkeuren</button> <button class="knop" type="submit" value="afwijzen">Uren afwijzen</button><p role="status" data-on-uren-uit></p></form>' : '');
  }
  function teken(d) {
    return '<p>' + e(d.let) + '</p>' + (d.magSchrijven && d.taken.length ? '<form data-on-uren="schrijf"><label>Taak<select class="veld" name="taakId">' +
      d.taken.map(t => '<option value="' + e(t.id) + '">' + e(t.titel) + '</option>').join('') + '</select></label>' + velden(null, d.vandaag) +
      '<button class="knop" type="submit">Uren indienen</button><p role="status" data-on-uren-uit></p></form>' : '<p>Maak eerst een taak bij deze opdracht of vraag projectrechten.</p>') +
      d.taken.map(t => '<h4>' + e(t.titel) + '</h4>' + t.regels.map(r => '<article><p>' + e(r.datum) + ' · ' + e(r.wie) + ' · ' +
      e(r.minuten ?? Math.round(r.uren * 60)) + ' minuten · ' + e(r.status || 'Historische registratie') + '</p><p>' + e(r.omschrijving || '') + '</p>' +
      (r.factuurRef ? '<p>Opgenomen in factuur ' + e(r.factuurRef) + '.</p>' : '') +
      (r.historie?.length ? '<details><summary>Correctiehistorie · ' + r.historie.length + '</summary><ol>' + r.historie.map(h => '<li>' + e(h.minuten) +
        ' minuten · ' + e(h.status) + ' · ' + e(h.reden) + ' · ' + e(h.gewijzigdOp) + '</li>').join('') + '</ol></details>' : '') + formulier(r, t, d) + '</article>').join('')).join('');
  }
  lijst.addEventListener('click', async ev => {
    const knop = ev.target.closest('[data-on-uren-open]'); if (!knop || knop.disabled) return;
    const geldig = C.binding(), uit = knop.nextElementSibling; knop.disabled = true;
    try {
      const r = await K.api('/api/bedrijf/uren/beeld', { projectId: knop.dataset.onUrenOpen });
      if (!geldig() || !r.isActueel() || !uit.isConnected) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Uren niet beschikbaar.');
      uit.innerHTML = teken(r.body);
    } catch (err) { if (geldig() && uit.isConnected) uit.textContent = err.message; }
    finally { knop.disabled = false; }
  });
  lijst.addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-uren]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), uit = f.querySelector('[data-on-uren-uit]'), v = Object.fromEntries(new FormData(f));
    const nieuw = f.dataset.onUren === 'schrijf', correctie = f.dataset.onUren === 'correctie';
    const b = { taakId: v.taakId || f.dataset.taak,
      ...(!nieuw ? { regelId: f.dataset.regel, versie: Number(f.dataset.versie), handeling: correctie ? 'correctie' : ev.submitter.value, reden: v.reden } : {}),
      ...(nieuw || correctie ? { minuten: Number(v.minuten), datum: v.datum, omschrijving: v.omschrijving, factureerbaar: f.elements.factureerbaar.checked } : {}) };
    const afdruk = JSON.stringify(b);
    if (f._afdruk !== afdruk) { f._idem = crypto.randomUUID(); f._afdruk = afdruk; }
    f.dataset.bezig = '1';
    try {
      const r = await K.api('/api/bedrijf/uren/' + (nieuw ? 'schrijf' : 'wijzig'), { ...b, idem: f._idem });
      if (!geldig() || !r.isActueel() || !f.isConnected) return;
      if (!r.body.ok) throw new Error(r.body.error || 'Uren niet verwerkt.');
      K.meld('Urenregistratie bijgewerkt.'); await window.RTGWerkModules.laad();
    } catch (err) { if (geldig() && f.isConnected) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
})();
