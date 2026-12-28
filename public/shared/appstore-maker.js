(function () {
  'use strict';
  function teken(a, esc) {
    return '<div class="rij"><button class="knop stil" type="button" data-werk="' + esc(a.sleutel) + '">Project openen</button>' +
      '<button class="knop stil" type="button" data-export="' + esc(a.sleutel) + '">Eigen bron exporteren</button>' +
      (a.project ? '<button class="knop stil" type="button" data-wis-project="' + esc(a.sleutel) + '">Concept wissen</button>' : '') +
      '<button class="knop stil" type="button" data-deel="' + esc(a.sleutel) + '">Privétoegang beheren</button>' +
      '<button class="knop stil" type="button" data-samen="' + esc(a.sleutel) + '">Gedeelde inhoud beheren</button>' +
      '<button class="knop stil" type="button" data-feedback="' + esc(a.sleutel) + '">Gebruikersfeedback</button></div>' +
      '<div data-maker-vak="' + esc(a.sleutel) + '" hidden></div>';
  }
  function bind(c) {
    const { api, P, esc, meld, apps, laadWerk } = c;
    const vakVan = sleutel => [...document.querySelectorAll('[data-maker-vak]')].find(v => v.dataset.makerVak === sleutel);
    async function lees(sleutel) { return (await api(P('/project/lees'), { sleutel })).werk; }
    document.querySelectorAll('[data-werk]').forEach(b => b.addEventListener('click', async () => {
      try { laadWerk(await lees(b.dataset.werk)); meld('Eigen project geladen.'); }
      catch (e) { meld(e.message); }
    }));
    document.querySelectorAll('[data-wis-project]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Dit eigen concept wissen? Een gepubliceerde versie en haar historie blijven bestaan. Exporteer eerst wat je wilt bewaren.')) return;
      try { const a = apps.find(a => a.sleutel === b.dataset.wisProject); await api(P('/project/wis'), { sleutel: a.sleutel, revisie: a.project.revisie }); await c.herlaad(); meld('Concept gewist.'); }
      catch (e) { meld(e.message); }
    }));
    document.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', async () => {
      try {
        const werk = await lees(b.dataset.export);
        const url = URL.createObjectURL(new Blob([JSON.stringify({ formaat: 'rtg-project-1', ...werk }, null, 2)], { type: 'application/json' }));
        const exportAnker = document.createElement('a'); exportAnker.href = url; exportAnker.download = b.dataset.export + '.rtg.json'; exportAnker.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (e) { meld(e.message); }
    }));
    async function deel(sleutel, link) {
      const vak = vakVan(sleutel); vak.hidden = false;
      try {
        const d = await api(P('/toegang'), { sleutel });
        vak.innerHTML = '<h4>Privétoegang</h4><p>Een uitnodiging geeft toegang tot deze app, geen toegang tot broncode of andere projecten. De ontvanger kiest zelf de installatie en machtigingen.</p>' +
          (link ? '<label>Deel deze eenmalige uitnodiging met de bedoelde ontvanger<input class="veld vol" readonly value="' + esc(link) + '"></label>' : '') +
          '<form data-uitnodiging><label>Herkenbaar label<input class="veld" name="label" maxlength="60" required></label>' +
          '<label>Dagen toegang<input class="veld" name="dagen" type="number" min="1" max="365" value="30" required></label>' +
          '<button class="knop" type="submit">Uitnodiging maken</button></form>' +
          d.rechten.map(r => '<p>' + esc(r.label) + ' · ' + (r.actief ? (r.aanvaard ? 'aanvaard' : 'wacht op aanvaarden') : 'beëindigd') +
            ' · tot ' + esc(r.tot.slice(0, 10)) + (r.actief ? ' <button class="knop stil" type="button" data-intrek="' + esc(r.id) + '">Intrekken</button>' : '') + '</p>').join('');
        const form = vak.querySelector('form');
        form.addEventListener('submit', async e => {
          e.preventDefault();
          try {
            const r = await api(P('/toegang/uitnodigen'), { sleutel, label: form.elements.label.value, dagen: Number(form.elements.dagen.value) });
            await deel(sleutel, location.origin + '/apps/mall.html#app-uitnodiging=' + encodeURIComponent(sleutel + ':' + r.code));
          } catch (f) { meld(f.message); }
        });
        vak.querySelectorAll('[data-intrek]').forEach(b => b.addEventListener('click', async () => {
          try { await api(P('/toegang/intrekken'), { sleutel, id: b.dataset.intrek }); await deel(sleutel); }
          catch (e) { meld(e.message); }
        }));
      } catch (e) { vak.textContent = e.message; }
    }
    document.querySelectorAll('[data-deel]').forEach(b => b.addEventListener('click', () => deel(b.dataset.deel)));
    document.querySelectorAll('[data-samen]').forEach(b => b.addEventListener('click', () => {
      const sleutel = b.dataset.samen; window.RTGAppstoreSamen.beheer(vakVan(sleutel), { api, sleutel, prefix: P(''), esc, meld });
    }));
    document.querySelectorAll('[data-feedback]').forEach(b => b.addEventListener('click', () => {
      const sleutel = b.dataset.feedback, a = apps.find(x => x.sleutel === sleutel);
      window.RTGAppstoreFeedback.open(vakVan(sleutel), { api, esc, sleutel, uitgever: P(''), versies: a.versies, meld });
    }));
  }
  window.RTGAppstoreMaker = { teken, bind };
})();
