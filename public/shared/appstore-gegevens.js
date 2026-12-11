(function () {
  'use strict';
  window.RTGAppstoreGegevens = function (vak, api, meld, esc) {
    vak.querySelectorAll('.asSamen').forEach(b => b.addEventListener('click', () => {
      const kaart = b.closest('[data-sleutel]');
      let inhoud = kaart.querySelector('.asSamenVak');
      if (!inhoud) { inhoud = document.createElement('div'); inhoud.className = 'asSamenVak'; kaart.append(inhoud); }
      window.RTGAppstoreSamen.mijn(inhoud, { api, meld, esc, sleutel: kaart.dataset.sleutel });
    }));
    vak.querySelectorAll('.asExport').forEach(b => b.addEventListener('click', async () => {
      try {
        const sleutel = b.closest('[data-sleutel]').dataset.sleutel;
        const r = await api('/api/appstore/eigen-inhoud', { sleutel });
        const url = URL.createObjectURL(new Blob([JSON.stringify(r.gegevens, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = sleutel + '-mijn-gegevens.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000); meld('Je eigen gegevens zijn geëxporteerd.');
      } catch (e) { meld(e.message); }
    }));
  };
})();
