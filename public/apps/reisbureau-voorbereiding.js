/* Hervatten via een bron-ID. Geen reisgegevens in de URL of een tweede store.
   Een catalogusreis wordt bewust gekozen; de wens bewijst geen beschikbaarheid. */
(function (w, d) {
  'use strict';
  w.RTGReisVoorbereiding = function (api) {
    const id = new URLSearchParams(location.search).get('voorbereiding');
    let reis = null;
    function tekst(vak, tekst) { const p = d.createElement('p'); p.className = 'ds-meta'; p.textContent = tekst; vak.appendChild(p); }
    function terug(vak) {
      const a = d.createElement('a'); a.className = 'ds-knop ds-knop--stil';
      a.href = '/apps/reisboek.html'; a.search = '?reis=' + encodeURIComponent(id); a.textContent = 'Terug naar mijn voorbereiding'; vak.appendChild(a);
    }
    function spreek() {
      if (reis && w.RTGAdaptief) w.RTGAdaptief.context({ bron: 'reisbureau-voorbereiding', titel: 'Reisvoorbereiding vergelijken',
        object: { soort: 'reisboek', id: reis.id, label: 'Eigen reisvoorbereiding' } });
    }
    async function laad() {
      if (!id) return true;
      const vak = d.getElementById('reisVoorbereiding'); vak.hidden = false; vak.replaceChildren();
      try {
        if (!/^[a-f0-9]{8}$/.test(id)) throw new Error('Ongeldige voorbereiding.');
        const bron = await api('/api/member/rechterhand/reisboek');
        if (!Array.isArray(bron.reizen)) throw new Error('Uw reisboek kon niet worden gelezen.');
        reis = bron.reizen.find(r => r.id === id);
        if (!reis) throw new Error('Deze voorbereiding staat niet meer in uw eigen reisboek.');
        d.title = reis.naam + ' · Reisbureau';
        const h = d.createElement('h2'); h.className = 'ds-kaart__titel'; h.textContent = reis.naam; vak.appendChild(h);
        const v = reis.voorbereiding && reis.voorbereiding.waarden || {};
        tekst(vak, [reis.bestemming, v.reizigers && v.reizigers + ' reizigers', v.dagen && v.dagen + ' ' + v.duureenheid,
          v.budgetPP != null && 'Maximaal € ' + v.budgetPP + ' per persoon'].filter(Boolean).join(' · '));
        tekst(vak, 'Kies zelf een reis uit het actuele aanbod. We nemen het aantal reizigers mee als het binnen 1 tot 20 valt. Uw documenten en privénotities blijven in uw reisboek.');
        terug(vak); spreek(); return true;
      } catch (e) {
        reis = null; tekst(vak, e.message + ' Er wordt geen aanvraag vanuit deze voorbereiding klaargezet.'); terug(vak);
        const a = d.createElement('a'); a.className = 'ds-knop ds-knop--stil'; a.href = '/apps/reisbureau.html'; a.textContent = 'Bekijk al mijn aanvragen'; vak.appendChild(a);
        const b = d.createElement('button'); b.type = 'button'; b.className = 'ds-knop ds-knop--stil'; b.textContent = 'Opnieuw laden'; b.onclick = () => location.reload(); vak.appendChild(b);
        return false;
      }
    }
    function vergelijk(aanbod) {
      const vak = d.getElementById('rVoorbereiding'); vak.replaceChildren(); vak.hidden = !reis;
      if (!reis) return;
      const v = reis.voorbereiding && reis.voorbereiding.waarden || {};
      tekst(vak, 'Uw wens: ' + (reis.bestemming || 'bestemming nog open') + '. Gekozen aanbod: ' + aanbod.bestemming + '.');
      if (reis.bestemming && reis.bestemming.toLocaleLowerCase() !== String(aanbod.bestemming).toLocaleLowerCase())
        tekst(vak, 'De bestemming wijkt af van uw voorbereiding. Beoordeel zelf of deze reis bij uw wens past.');
      if (v.budgetPP != null) tekst(vak, aanbod.prijs > v.budgetPP
        ? 'De richtprijs ligt € ' + (aanbod.prijs - v.budgetPP) + ' per persoon boven uw budget.'
        : 'De richtprijs ligt binnen uw opgegeven budget; de definitieve prijs en beschikbaarheid zijn nog niet bevestigd.');
      tekst(vak, 'Reisduur en vertrekdatum moeten nog worden afgestemd. Bij versturen koppelen we de aanvraag aan deze voorbereiding.');
      spreek();
    }
    return { laad, vergelijk, scope: () => id ? 'widget-reisboek-' + (/^[a-f0-9]{8}$/.test(id) ? id : 'ongeldig') : '', id: () => reis && reis.id,
      personen: () => { const n = reis && reis.voorbereiding && reis.voorbereiding.waarden.reizigers; return Number.isInteger(n) && n >= 1 && n <= 20 ? n : null; } };
  };
})(window, document);
