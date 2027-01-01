/* De bestaande contactenlijst krijgt naamdeling; geen tweede contactengine.
   Ontsleutelde namen blijven uitsluitend tekst in dit scherm. */
(function (global) {
  'use strict';
  const lezingen = new WeakMap();
  async function toon(root, contacten, api, meld, actueel) {
    if (typeof actueel !== 'function') return;
    const lezing = {}; lezingen.set(root, lezing);
    const geldig = () => root.isConnected && lezingen.get(root) === lezing && actueel() === true;
    if (!geldig()) return;
    if (!contacten.length || !global.RTGToestel || !global.RTGNaamdeling) return;
    const sessie = await api('/mijn/sessies', {});
    if (!sessie.naamScope || !geldig()) return;
    const paar = await RTGToestel.naamSleutel(sessie.naamScope);
    for (const c of contacten) {
      const rij = Array.from(root.querySelectorAll('b[data-dm]')).find(e => e.dataset.dm === c.key)?.parentElement;
      if (!rij || rij.querySelector('[data-naamdelen]')) continue;
      const knop = document.createElement('button'); knop.type = 'button'; knop.className = 'go';
      knop.dataset.naamdelen = c.key; knop.textContent = 'Deel mijn naam';
      knop.addEventListener('click', async () => {
        if (!geldig()) return;
        if (!paar) { meld('Bevestig eerst dit toestel bij Mijn RTG → Sessies voor persoonlijke naamdeling.'); return; }
        const naam = global.prompt('Welke persoonlijke naam mag dit contact zien? Deze blijft maximaal dertig dagen beschikbaar.');
        if (naam === null || !naam.trim() || !geldig()) return;
        knop.disabled = true;
        try {
          const p = await api('/member/naam/delen/bereid', { naar: c.key });
          if (!geldig()) return;
          const envelopes = {};
          for (const o of p.ontvangers || []) envelopes[o.context.toestel] = await RTGNaamdeling.versleutel(paar, o.sleutel, o.context, naam);
          if (!geldig()) return;
          await api('/member/naam/delen/activeer', { id: p.id, envelopes });
          meld('Naam versleuteld gedeeld. Intrekken kan bij Identiteit en privacy. Een al gelezen naam kan niet worden teruggehaald.');
        } catch (_) { meld('Naam niet gedeeld. Beide leden moeten een bevestigd toestel voor naamdeling hebben.'); }
        finally { knop.disabled = false; }
      });
      rij.appendChild(knop);
    }
    if (!paar || !geldig()) return;
    const ontvangen = await api('/member/naam/delen/lees', {});
    for (const r of ontvangen.namen || []) {
      const titel = Array.from(root.querySelectorAll('b[data-dm]')).find(e => e.dataset.dm === r.context.van);
      if (!titel) continue;
      try {
        const naam = await RTGNaamdeling.ontsleutel(paar, r.afzenderSleutel, r.context, r.envelop);
        if (!geldig()) return;
        // Geen dataset, globaal profiel, localStorage of server-etiket vullen.
        const span = document.createElement('span'); span.textContent = ' · ' + naam;
        span.dataset.naamPrive = 'true'; titel.appendChild(span);
      } catch (_) { meld('Een gedeelde naam kon op dit toestel niet worden geopend. Vraag het contact opnieuw te delen.'); }
    }
  }
  global.RTGNaamUI = { toon };
})(window);
