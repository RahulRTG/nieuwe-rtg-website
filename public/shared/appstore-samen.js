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
      if (d.media?.length) {
        const kop = document.createElement('h4'); kop.textContent = 'Mijn foto’s'; vak.append(kop);
        for (const m of d.media) {
          const el = document.createElement('section'), p = document.createElement('p'); p.textContent = (m.alt || 'Foto') + ' · ' + m.stand + (m.fout ? ' · ' + m.fout : ''); el.append(p); vak.append(el);
          if (m.stand === 'klaar') {
            actie(el, 'Foto bekijken en downloaden', async () => {
              const r = await api('/api/appstore/media/lees', { sleutel, id: m.id });
              const img = document.createElement('img'); img.src = r.dataUrl; img.alt = r.media.alt; img.width = Math.min(480, r.media.width); el.append(img);
              const a = document.createElement('a'); a.href = r.dataUrl; a.download = 'eigen-foto-' + m.id + (r.media.mime === 'image/png' ? '.png' : '.jpg'); a.textContent = 'Download mijn foto'; el.append(a);
            }, meld);
          }
          if (m.stand !== 'gewist') actie(el, m.stand === 'wissen' ? 'Wisstand opnieuw controleren' : 'Deze foto wissen', async () => {
            if (m.stand !== 'wissen' && !confirm('Deze eigen foto definitief wissen? Eerdere kopieën bij ontvangers kunnen blijven bestaan.')) return;
            await api('/api/appstore/media/wis', { sleutel, id: m.id }); await mijn(vak, c);
          }, meld);
        }
      }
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
        for (const m of b.media || []) if (m.stand === 'klaar') actie(el, 'Foto beoordelen: ' + m.alt, async () => {
          const r = await api(prefix + '/samen/media', { sleutel, id: m.id }); const beoordeelFoto = document.createElement('img'); beoordeelFoto.src = r.dataUrl; beoordeelFoto.alt = r.media.alt; beoordeelFoto.width = Math.min(480, r.media.width); el.append(beoordeelFoto);
        }, meld);
        el.querySelectorAll('[data-besluit]').forEach(knop => knop.addEventListener('click', async () => {
          try { await api(prefix + '/samen/besluit', { sleutel, id: b.id, revisie: b.revisie, besluit: knop.dataset.besluit, reden: el.querySelector('[data-redenering]').value });
            if (c.herlaad) await c.herlaad(); else await beheer(vak, c);
          } catch (e) { meld(e.message); }
        }));
      });
    } catch (e) { vak.textContent = e.message; }
  }
  function actie(el, tekst, doe, meld) { const b = document.createElement('button'); b.type = 'button'; b.className = 'knop stil'; b.textContent = tekst; b.addEventListener('click', () => Promise.resolve().then(doe).catch(e => meld(e.message))); el.append(b); }
  window.RTGAppstoreSamen = { mijn, beheer };
})();
