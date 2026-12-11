(function () {
  'use strict';
  window.RTGAppstoreGegevens = function (vak, api, meld) {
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
