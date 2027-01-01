/* Presentatie van bestaande bronpanelen; geen eigen gegevens of mutaties. */
(function () {
  'use strict';
  const T = (k, nl) => window.RTGi18n ? RTGi18n.t(k, nl) : nl;
  window.RTGBackofficePanelen = { start: function () {
    const panelen = document.createElement('dialog');
    panelen.id = 'backofficePanelen'; panelen.className = 'doc-scrim';
    panelen.setAttribute('aria-label', T('bo.panels', 'Backoffice-panelen'));
    const kop = document.createElement('h2'); kop.textContent = T('bo.where', 'Waar wilt u werken?');
    const zoek = document.createElement('input'); zoek.type = 'search';
    zoek.setAttribute('aria-label', T('bo.findPanel', 'Zoek een paneel'));
    const lijst = document.createElement('nav'); lijst.className = 'ds-backoffice-panelen';
    lijst.setAttribute('aria-label', T('bo.panelList', 'Panelen'));
    /* Bij elk openen opnieuw: panelen die later laden horen ook in de lijst. */
    const vul = () => { lijst.textContent = ''; document.querySelectorAll('#app .panel h2').forEach(h => {
      const knop = document.createElement('button'); knop.type = 'button'; knop.className = 'hbtn';
      const label = (h.querySelector('[data-i18n]') || h).cloneNode(true);
      label.querySelectorAll('[aria-hidden="true"]').forEach(el => el.remove());
      knop.textContent = label.textContent.trim();
      knop.onclick = () => { panelen.close(); if (h.getAttribute('aria-expanded') === 'false') h.click(); if (!h.hasAttribute('tabindex')) h.tabIndex = -1; h.focus(); h.scrollIntoView({block:'start'}); };
      lijst.appendChild(knop);
    }); };
    vul();
    zoek.oninput = () => Array.from(lijst.children).forEach(k => { k.hidden = !k.textContent.toLocaleLowerCase().includes(zoek.value.toLocaleLowerCase()); });
    const sluit = document.createElement('button'); sluit.type = 'button'; sluit.textContent = T('bo.close', 'Sluiten'); sluit.className = 'hbtn'; sluit.onclick = () => panelen.close();
    panelen.append(kop, zoek, lijst, sluit); document.body.appendChild(panelen);
    document.querySelector('#panelenKnop').onclick = () => { zoek.value = ''; vul(); panelen.showModal(); zoek.focus(); };
    return panelen;
  } };
})();
