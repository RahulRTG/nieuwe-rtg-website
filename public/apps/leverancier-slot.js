/* EEN TIJDSLOT ANNULEREN, in het dagprogramma van een activiteitenzaak.

   De leiding kiest een dag, drukt bij het tijdslot, schrijft op waarom, en ziet
   voor de laatste druk om hoeveel kaartjes en euro's het gaat. De server doet het
   werk (server/kern/slotannulering.js) en zegt eerlijk wat er nog open staat; dan
   staat hier "Ga verder". Los script naast de bundel; deel 64 geeft de context. */
(function () {
  'use strict';
  const RTGSlot = window.RTGSlot = { onder, bind, dag: undefined };   // dag: door de leiding gekozen, anders vandaag
  let vorm = null;   // het tijdslot waarvan het formulier open staat

  /* De regel onder een tijdslot. */
  function onder(sl, c) {
    if (!c.manager) return sl.dicht ? '<div class="ds">' + c.T('tk2.dicht', 'Gaat niet door') + '</div>' : '';
    const id = sl.activiteitId + '|' + sl.tijd;
    if (vorm && vorm.id === id) return '<div class="ds" data-slotvorm="' + c.esc(id) + '">' +
      '<div class="field"><label>' + c.T('tk2.waarom', 'Waarom gaat het niet door? Uw gasten lezen dit.') + '</label><input data-slotreden maxlength="120" value="' + c.esc(vorm.reden || '') + '"></div>' +
      (vorm.uitleg ? '<p>' + c.esc(vorm.uitleg) + '</p>' : '') +
      '<div class="row-gap"><button class="obtn primary" data-slotdoe>' + (vorm.uitleg ? c.T('tk2.ja', 'Ja, annuleer en betaal terug') : c.T('tk2.verder', 'Verder')) + '</button>' +
      '<button class="obtn" data-slotniet>' + c.T('tk2.nee', 'Toch niet') + '</button></div></div>';
    if (sl.dicht && !sl.dicht.slot) return '<div class="ds">' + c.T('tk2.dagdicht', 'Deze dag is gesloten') + '</div>';
    if (sl.dicht && !sl.verkocht) return '<div class="ds">' + c.T('tk2.dicht', 'Gaat niet door') + (sl.dicht.reden ? ': ' + c.esc(sl.dicht.reden) : '') + '</div>';
    return '<div class="ds">' + (sl.dicht ? c.T('tk2.nogopen', 'Gaat niet door. Nog niet iedereen heeft het geld terug.') + ' ' : '') +
      '<button class="obtn" data-slotopen="' + c.esc(id) + '">' + (sl.dicht ? c.T('tk2.gaverder', 'Ga verder met terugbetalen') : c.T('tk2.annuleer', 'Tijdslot annuleren')) + '</button></div>';
  }

  /* `c`: { api, T, toast, slots, datum, teken, laad } */
  function bind(c) {
    const dag = document.getElementById('tkDag');
    if (dag) dag.addEventListener('change', () => { vorm = null; RTGSlot.dag = dag.value || undefined; c.laad(); });
    document.querySelectorAll('[data-slotopen]').forEach(k => k.addEventListener('click', () => {
      const id = k.dataset.slotopen, sl = c.slots.find(s => s.activiteitId + '|' + s.tijd === id);
      vorm = { id, sl, reden: (sl.dicht && sl.dicht.reden) || '' }; c.teken();
      const veld = document.querySelector('[data-slotreden]'); if (veld) veld.focus();
    }));
    const vak = document.querySelector('[data-slotvorm]'); if (!vak || !vorm) return;
    vak.querySelector('[data-slotreden]').addEventListener('input', e => { vorm.reden = e.target.value; });
    vak.querySelector('[data-slotniet]').addEventListener('click', () => { vorm = null; c.teken(); });
    vak.querySelector('[data-slotdoe]').addEventListener('click', async e => {
      const k = e.currentTarget; k.disabled = true;
      vorm.reden = vak.querySelector('[data-slotreden]').value.trim();
      const body = { activiteitId: vorm.sl.activiteitId, datum: c.datum, tijd: vorm.sl.tijd, reden: vorm.reden };
      try {
        if (vorm.uitleg) body.bevestig = true;
        const r = await c.api('/supplier/activiteit/annuleer', body);
        vorm = null;
        c.toast(r.open ? r.gelukt + ' ' + c.T('tk2.deels', 'terugbetaald,') + ' ' + r.open + ' ' + c.T('tk2.nog', 'nog open:') + ' ' + (r.mislukt[0] ? r.mislukt[0].reden : '')
          : c.T('tk2.klaar', 'Geannuleerd. Uw gasten hebben bericht.') + (r.aanBalie.length ? ' ' + c.T('tk2.balie', 'Geef aan de balie zelf terug:') + ' ' + r.aanBalie.map(b => b.ref).join(', ') : ''));
        await c.laad();
      } catch (x) {
        if (x.code === 'BEVESTIG' || (x.data && x.data.code === 'BEVESTIG')) { vorm.uitleg = x.message; c.teken(); return; }
        k.disabled = false; c.toast(x.message);
      }
    });
  }
})();
