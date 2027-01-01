/* Producten bij een Salon-bericht van een zaak: hoe de kijker ze ziet (html) en hoe de zaak
   ze kiest (zet, gekozen). Prijs, voorraad en de bestelplek komen van de server
   (server/kern/salon/producten.js); hier is geen mandje. */
(function(){
  'use strict';
  const T = (k, v) => (window.RTGi18n ? RTGi18n.t(k, v) : v);
  const geld = c => (Number(c) / 100).toLocaleString(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' });
  const prijs = p => (p.centen ? geld(p.centen) + (p.eenheid ? ' · ' + p.eenheid : '') : T('salp.geenprijs', 'Prijs op aanvraag'));
  const KNOP = { gerecht: ['salp.bestel', 'Bestellen'], oogst: ['salp.bestel', 'Bestellen'], dienst: ['salp.boek', 'Boeken'], artikel: ['salp.bekijk', 'Bekijk in de winkel'] };

  function regel(p, esc, knop, rij){
    if (p.stand === 'weg') return '<p class="' + rij + '" data-salonproduct="weg">' + T('salp.weg', 'Dit product is er niet meer.') + '</p>';
    const kop = '<b>' + esc(p.naam) + '</b><br>' + esc(prijs(p));
    if (p.stand === 'uitverkocht' || !p.pagina) return '<p class="' + rij + '" data-salonproduct="uitverkocht">' + kop + ' · ' + T('salp.uit', 'Uitverkocht') + '</p>';
    return '<p class="' + rij + '" data-salonproduct="' + esc(p.id) + '">' + kop + '<br><a class="' + knop + '" href="' + esc(p.pagina) + '">' + T(...(p.online ? KNOP.oogst : KNOP[p.soort])) + '</a></p>';
  }
  function html(post, esc, klas){
    const lijst = post.producten || [], k = klas || {};
    if (!lijst.length) return '';
    return '<div class="' + (k.vak || '') + '" data-salonproducten><p class="' + (k.klein || '') + '">' + T('salp.zakelijk', 'Zakelijk bericht. Dit verkoopt') + ' ' + esc(post.author) + ':</p>' +
      lijst.map(p => regel(p, esc, k.knop || '', k.rij || 'h-mt80')).join('') + '</div>';
  }

  /* De kant van de zaak. De keuze blijft staan als het scherm zich opnieuw tekent. */
  let aanbod = null, max = 6, keuze = [];
  const sleutel = p => p.soort + ':' + p.id;
  function zet(vak, api, esc, meld){
    if (!vak) return;
    const teken = () => {
      if (!aanbod){ vak.innerHTML = '<button type="button" class="obtn" data-salp="open">' + T('salp.hang', 'Producten toevoegen') + '</button>'; return; }
      vak.innerHTML = aanbod.length
        ? '<fieldset><legend class="tkc-who">' + T('salp.kies', 'Kies uw producten') + ' (' + keuze.length + ' ' + T('salp.van', 'van') + ' ' + max + ')</legend>' + aanbod.map(p =>
            '<label class="st-row"><span>' + esc(p.naam) + '<span class="sub">' + esc(prijs(p)) + (p.uitverkocht ? ' · ' + T('salp.uit', 'Uitverkocht') : '') + '</span></span>' +
            '<input type="checkbox" data-salp="' + esc(sleutel(p)) + '"' + (keuze.includes(sleutel(p)) ? ' checked' : '') + '></label>').join('') + '</fieldset>'
        : '<p class="tkc-who">' + T('salp.leeg', 'U heeft nog geen producten in RTG staan.') + '</p>';
    };
    vak.onclick = async e => {
      const b = e.target.closest('[data-salp="open"]'); if (!b) return;
      b.disabled = true;
      try { const r = await api('/supplier/salon/producten', {}); aanbod = r.producten; max = r.max; teken(); }
      catch(x){ meld(x.message); b.disabled = false; }
    };
    vak.onchange = e => {
      const s = e.target.dataset.salp; if (!s) return;
      if (e.target.checked && keuze.length >= max){ e.target.checked = false; meld(T('salp.vol', 'Meer producten passen niet bij een bericht:') + ' ' + max + '.'); return; }
      keuze = e.target.checked ? [...keuze, s] : keuze.filter(x => x !== s);
      const kop = vak.querySelector('legend'); if (kop) kop.textContent = T('salp.kies', 'Kies uw producten') + ' (' + keuze.length + ' ' + T('salp.van', 'van') + ' ' + max + ')';
    };
    teken();
  }
  const gekozen = () => (aanbod || []).filter(p => keuze.includes(sleutel(p))).map(p => ({ soort: p.soort, id: p.id }));
  const wis = () => { keuze = []; aanbod = null; };
  window.RTGSalonProducten = { html, zet, gekozen, wis };
})();
