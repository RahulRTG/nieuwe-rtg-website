/* POST LEZEN IN HET HUIS -- één keer voor het lid (apps/rtmail.html) en de zaak
   (apps/leverancier-rtmail.html).

   De link-grendel stond in beide schermen apart, en dat is precies de code die niet
   uiteen mag lopen: hij besluit of een adres uit een vreemd bericht te openen is. Bij
   een niet-geverifieerd bericht is een link nooit te openen; bij een vertrouwd bericht
   alleen na een bevestiging, in een nieuw tabblad. Er wordt nooit HTML uit een bericht
   getoond. Een adres in het huis zelf (shared/huislink.js) gaat voor en opent meteen:
   anders heet een link naar RTG "buiten RTG".

   RTGPostlezer({ esc, vertrouw, klik }): `vertrouw` is de aanspreekvorm van het scherm,
   `klik(bericht, adres)` telt een geopende link als het scherm dat bijhoudt. */
(function () {
  'use strict';
  const LINK = /(?:https?:\/\/|ftp:\/\/|www\.)[^\s<>()"']+/gi;
  const teken = pad => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">' + pad + '</svg>';
  const SCHILD = teken('<path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>');
  const SLOT = teken('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');

  function tijd(iso) {
    if (!iso) return '';
    const d = new Date(iso), nu = new Date(), dag = 86400000;
    if (nu - d < dag && d.getDate() === nu.getDate()) return d.toTimeString().slice(0, 5);
    if (nu - d < 7 * dag) return ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'][d.getDay()];
    return d.getDate() + '/' + (d.getMonth() + 1);
  }
  function langTijd(iso) {
    try { return new Date(iso).toLocaleString(document.documentElement.lang || 'nl', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }
  /* Waar komt dit bericht vandaan, en is de afzender geverifieerd? */
  function bandVan(m) {
    if (m.bron === 'systeem') return { cls: 'sys', t: 'Systeem · Rahul - geverifieerd afzender' };
    if (m.vertrouwd) return { cls: 'ok', t: m.bron === 'zaak' ? 'Geverifieerde RTG-partner' : 'Geverifieerd RTG-lid' };
    return { cls: 'no', t: 'Niet-geverifieerde afzender - links en bijlagen zijn geblokkeerd' };
  }

  window.RTGPostlezer = function ({ esc, vertrouw = 'u vertrouwt', klik }) {
    const tel = (bericht, adres) => { if (klik && bericht) klik(bericht, adres); };
    function externe(tekst, vertrouwd) {
      const raw = String(tekst == null ? '' : tekst); let uit = '', last = 0;
      for (const m of raw.matchAll(LINK)) {
        const heel = m[0], u = heel.replace(/[.,;:!?)]+$/, '');
        uit += esc(raw.slice(last, m.index)) + (vertrouwd
          ? '<a href="#" class="lk ok" data-ext="' + esc(u) + '">' + esc(u) + '</a>'
          : '<span class="lk no" title="Niet-geverifieerd - geblokkeerd">' + esc(u) + '<span class="lkb">geblokkeerd</span></span>') + esc(heel.slice(u.length));
        last = m.index + heel.length;
      }
      return uit + esc(raw.slice(last));
    }
    const veiligBody = (tekst, vertrouwd) => (vertrouwd ? RTGHuislink.html(tekst, esc, 'lk ok', s => externe(s, true)) : externe(tekst, false));
    /* Een klik telt op de link zoals hij in de mail staat; zo zoekt de server hem ook op. */
    function bindLinks(root, bericht) {
      root.querySelectorAll('a.lk.ok[data-ext]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); externPoort(a.dataset.ext, bericht); }));
      root.querySelectorAll('a[data-huislink]').forEach(a => a.addEventListener('click', () => tel(bericht, a.textContent)));
    }
    function externPoort(adres, bericht) {
      const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Externe link');
      m.innerHTML = '<div class="box"><h2>Externe link</h2><p>Deze link leidt buiten RTG. RTG heeft de bestemming niet gecontroleerd - open alleen wat ' + vertrouw + '.</p><div class="url">' + esc(adres) + '</div><div class="rij2"><button id="mAnn">Annuleren</button><button class="prim" id="mOpen">Toch openen</button></div></div>';
      const weg = () => m.remove();
      document.body.appendChild(m);
      m.addEventListener('click', e => { if (e.target === m) weg(); });
      m.addEventListener('keydown', e => { if (e.key === 'Escape') weg(); });
      m.querySelector('#mAnn').addEventListener('click', weg);
      m.querySelector('#mOpen').addEventListener('click', () => { tel(bericht, adres); window.open(/^www\./i.test(adres) ? 'https://' + adres : adres, '_blank', 'noopener,noreferrer'); weg(); });
      m.querySelector('#mAnn').focus();
    }
    return { tijd, langTijd, bandVan, SCHILD, SLOT, veiligBody, bindLinks };
  };
})();
