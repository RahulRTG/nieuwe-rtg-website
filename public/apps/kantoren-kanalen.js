/* NIEUWE KANALEN -- de wachtrij op de Ledenbalie, bij /api/office/podium en
   /api/office/theater (server/kern/kanaalbesluit.js).

   Een lid meldt een kanaal aan en ziet "wacht op goedkeuring"; hier keurt een
   medewerker het goed of weigert het. De reden van een weigering leest de maker,
   die daarna kan aanpassen en opnieuw aanmelden. Een 18+-kanaal vraagt een ander
   oordeel dan een schoolstream, dus de wereld staat er altijd bij.

   Gebruik: RTGKanalen({ api, meld, esc }).laad(element). */
window.RTGKanalen = function (o) {
  'use strict';
  const { api, meld, esc } = o;

  function regel(k) {
    const sleutel = esc(k.huis) + '|' + esc(k.id);
    const waar = k.huis === 'podium' ? 'RTG Podium · ' + (k.wereld || k.zone) : 'RTG Theater' + (k.intern ? ' · intern voor een zaak' : '');
    return '<div class="betaal-waarschuwing" data-kanaal="' + sleutel + '"><strong>' + esc(k.naam) + '</strong> · ' + esc(k.codenaam || 'onbekend') +
      '<p class="stil">' + esc(waar) + ' · ' + esc(k.genre || '') + ' · aangemeld op ' + esc(new Date(k.at).toLocaleDateString(document.documentElement.lang || undefined)) + '</p>' +
      (k.bio ? '<p class="stil">' + esc(k.bio) + '</p>' : '') +
      '<input class="veld" maxlength="300" aria-label="Reden van weigeren" placeholder="Reden bij weigeren; de maker leest dit">' +
      '<div class="taakrij"><button class="knop" type="button" data-besluit="goedgekeurd">Goedkeuren</button>' +
      '<button class="knop stil" type="button" data-besluit="geweigerd">Weigeren</button></div></div>';
  }

  async function laad(el) {
    if (!el) return;
    try {
      const [p, t] = await Promise.all([api('podium'), api('theater')]);
      const wereld = Object.fromEntries((p.wachtrijen || []).map(z => [z.zone, z.naam]));
      const rij = p.wacht.map(k => ({ ...k, huis: 'podium', wereld: wereld[k.zone] })).concat(t.wacht.map(k => ({ ...k, huis: 'theater' })))
        .sort((a, b) => String(a.at).localeCompare(String(b.at)));
      el.innerHTML = rij.length ? rij.map(regel).join('') : '<div class="leeg">Er wacht geen kanaal op goedkeuring.</div>';
      el.querySelectorAll('[data-kanaal]').forEach(kaart => kaart.querySelectorAll('button').forEach(b => b.addEventListener('click', async () => {
        const [huis, id] = kaart.dataset.kanaal.split('|');
        const knoppen = kaart.querySelectorAll('button');
        knoppen.forEach(x => { x.disabled = true; });
        try {
          await api(huis + '/beslis', { id, besluit: b.dataset.besluit, reden: kaart.querySelector('input').value });
          meld('Vastgelegd; de maker krijgt bericht.');
          laad(el);
        } catch (e) { knoppen.forEach(x => { x.disabled = false; }); meld(e.message); }
      })));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
