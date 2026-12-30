/* Aanvraagstatus komt steeds van het reisbureau; Reisboek bewaart geen kopie. */
(function (w, d) {
  'use strict';
  w.RTGReisboekAanvragen = async function (vak, reis, api) {
    const link = d.createElement('a'); link.className = 'ds-knop ds-knop--primair';
    link.href = '/apps/reisbureau.html'; link.search = '?voorbereiding=' + encodeURIComponent(reis.id);
    link.textContent = 'Vergelijk aanbod en vervolg mijn aanvraag'; vak.appendChild(link);
    const stand = d.createElement('p'); stand.className = 'ds-meta'; stand.setAttribute('role', 'status');
    stand.textContent = 'Gekoppelde aanvragen controleren…'; vak.appendChild(stand);
    const knop = d.createElement('button'); knop.type = 'button'; knop.className = 'ds-knop ds-knop--stil'; knop.textContent = 'Ververs aanvraagstatus'; vak.appendChild(knop);
    async function laad() {
      knop.disabled = true;
      try {
        const bron = await api('/api/reisbureau/mijn');
        if (!vak.isConnected) return;
        if (!Array.isArray(bron.aanvragen)) throw new Error('Ongeldig antwoord');
        const rows = bron.aanvragen.filter(a => a.voorbereiding && a.voorbereiding.soort === 'reisboek' && a.voorbereiding.id === reis.id);
        stand.textContent = rows.length ? rows.map(a => a.ref + ' · ' + a.titel + ' · ' + a.status + (a.status === 'aangevraagd' ? ' (nog niet bevestigd)' : '')).join('\n')
          : 'Geen gekoppelde aanvraag gevonden in de laatste 50 aanvragen. Aanbod bekijken verstuurt niets.';
      } catch (e) { if(vak.isConnected)stand.textContent = 'Aanvraagstatus is nu niet beschikbaar. Probeer opnieuw.'; }
      finally { knop.disabled = false; }
    }
    knop.addEventListener('click', laad); await laad();
  };
})(window, document);
