(function () {
  'use strict';
  async function mijn(vak, c) {
    const { api, sleutel, esc, meld } = c; vak.hidden = false;
    try {
      const d = await api('/api/appstore/samen/mijn', { sleutel });
      vak.innerHTML = '<h4>Mijn gedeelde inhoud</h4><p>Je eigen bijdragen en de uitkomsten van meldingen blijven bereikbaar nadat je stopt. Wissen verwijdert de inhoud bij RTG; ontvangers kunnen eerder een kopie hebben gemaakt.</p>' +
        (d.bijdragen.length ? d.bijdragen.map(b => '<section data-bijdrage="' + esc(b.id) + '"><p>' + esc(b.tekst || 'Inhoud gewist') + '</p><p>' + esc(b.stand) + (b.reden ? ' · ' + esc(b.reden) : '') + '</p>' +
          (b.bezwaar ? '<p>Bezwaar: ' + esc(b.bezwaar.stand) + ' · ' + esc(b.bezwaar.antwoord || b.bezwaar.reden) + '</p>' : '') +
          (b.stand !== 'gewist' ? '<button class="knop stil" type="button" data-wis>Deze bijdrage wissen</button>' : '') +
          (b.stand === 'verborgen' && !b.bezwaar ? '<label>Waarom ben je het oneens?<textarea class="veld" data-reden maxlength="1000"></textarea></label><button class="knop stil" type="button" data-bezwaar>Bezwaar indienen</button>' : '') + '</section>').join('') : '<p>Je hebt hier geen gedeelde bijdragen.</p>') +
        d.meldingen.map(m => '<p>Jouw melding: ' + esc(m.reden || 'Inhoud gewist') + ' · ' + esc(m.stand) + ' · ' + esc(m.antwoord || 'Wacht op beoordeling') + '</p>').join('') +
        d.voorstellen.map(p => '<section><p>Niet gedeeld voorstel: ' + esc(p.tekst) + '</p><button class="knop stil" type="button" data-annuleer="' + esc(p.id) + '">Dit voorstel wissen</button></section>').join('') +
        (d.blokkades.length ? '<p>Je bewaart ' + d.blokkades.length + ' blokkades voor deze app. Exporteren neemt ze mee; alle eigen inhoud wissen verwijdert ze ook.</p>' : '');
      vak.querySelectorAll('[data-annuleer]').forEach(knop => knop.addEventListener('click', async () => {
        try { await api('/api/appstore/samen/annuleer', { sleutel, id: knop.dataset.annuleer }); await mijn(vak, c); } catch (e) { meld(e.message); }
      }));
      vak.querySelectorAll('[data-bijdrage]').forEach(el => {
        const b = d.bijdragen.find(b => b.id === el.dataset.bijdrage);
        el.querySelector('[data-wis]')?.addEventListener('click', async () => {
          if (!confirm('Deze gedeelde bijdrage wissen? Dit kan niet worden teruggedraaid.')) return;
          try { await api('/api/appstore/samen/wis', { sleutel, id: b.id }); await mijn(vak, c); } catch (e) { meld(e.message); }
        });
        el.querySelector('[data-bezwaar]')?.addEventListener('click', async () => {
          try { await api('/api/appstore/samen/bezwaar', { sleutel, id: b.id, revisie: b.revisie, reden: el.querySelector('[data-reden]').value }); await mijn(vak, c); } catch (e) { meld(e.message); }
        });
      });
    } catch (e) { vak.textContent = e.message; }
  }
  async function beheer(vak, c) {
    const { api, sleutel, prefix, esc, meld } = c; vak.hidden = false;
    try {
      const d = c.data || await api(prefix + '/samen', { sleutel });
      vak.innerHTML = '<h4>Gedeelde inhoud beoordelen</h4><p>Geef een concrete reden. Een ander bevoegd mens behandelt bezwaar tegen jouw besluit.</p>' +
        (d.bijdragen.length ? d.bijdragen.map(b => '<section data-moderatie="' + esc(b.id) + '"><p>' + esc(b.tekst) + '</p><p>' + esc(b.stand) + ' · ' + esc(b.reden || '') + '</p>' +
          b.meldingen.map(m => '<p>Melding: ' + esc(m.reden) + ' · ' + esc(m.stand) + '</p>').join('') +
          (b.bezwaar ? '<p>Bezwaar: ' + esc(b.bezwaar.reden) + ' · ' + esc(b.bezwaar.stand) + '</p>' : '') +
          '<label>Uitleg van je besluit<textarea class="veld" data-redenering maxlength="1000"></textarea></label><div class="rij">' +
          '<button class="knop stil" type="button" data-besluit="verberg">Verbergen</button><button class="knop stil" type="button" data-besluit="behoud">Besluit behouden</button>' +
          (b.stand === 'verborgen' ? '<button class="knop stil" type="button" data-besluit="herstel">Herstellen</button>' : '') + '</div></section>').join('') : '<p>Er is geen gedeelde inhoud.</p>');
      vak.querySelectorAll('[data-moderatie]').forEach(el => {
        const b = d.bijdragen.find(b => b.id === el.dataset.moderatie);
        el.querySelectorAll('[data-besluit]').forEach(knop => knop.addEventListener('click', async () => {
          try { await api(prefix + '/samen/besluit', { sleutel, id: b.id, revisie: b.revisie, besluit: knop.dataset.besluit, reden: el.querySelector('[data-redenering]').value });
            if (c.herlaad) await c.herlaad(); else await beheer(vak, c);
          } catch (e) { meld(e.message); }
        }));
      });
    } catch (e) { vak.textContent = e.message; }
  }
  window.RTGAppstoreSamen = { mijn, beheer };
})();
