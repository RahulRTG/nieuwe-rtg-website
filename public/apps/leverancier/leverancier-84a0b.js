  /* NIEMAND THUIS, en een rit teruggeven: de knoppen op het bezorgblad van de
     zaak (./leverancier-68.js tekent de levering, dit de weg terug). */
  function bzMisluktHtml(o){
    if (o.levering !== 'bezorgen') return '';
    const knop = (doe, tekst, soort) => '<button class="obtn'+(soort?' '+soort:'')+'" data-bzmis="'+doe+'" data-ref="'+esc(o.ref)+'">'+esc(tekst)+'</button>';
    if (o.status === 'niet thuis') return '<div class="ds">'+esc(T('bz.niemand','Er deed niemand open. Wat doet u met de bestelling?'))+'</div><div class="s-d7civ9">'+
      knop('opnieuw', T('bz.opnieuw','Opnieuw bezorgen'), 'primary')+
      (actor().manager ? knop('geldterug', T('bz.geldterug','Terug naar de zaak, geld terug')) + knop('geengeld', T('bz.geengeld','Terug naar de zaak, geen geld terug'), 'warn') : '')+'</div>';
    if (o.status === 'onderweg') return '<div class="h-mt50">'+knop('nietthuis', T('bz.nietthuis','Niemand thuis'))+'</div>';
    return o.bezorger ? '<div class="h-mt50">'+knop('teruggeef', T('bz.teruggeef','Rit teruggeven'))+'</div>' : '';
  }
  function bindBzMislukt(){
    document.querySelectorAll('[data-bzmis]').forEach(k => k.addEventListener('click', async () => {
      const ref = k.dataset.ref, wat = k.dataset.bzmis;
      let pad = '/supplier/bezorg/niet-thuis/besluit', body = { ref, besluit:'opnieuw' };
      if (wat === 'nietthuis'){ pad = '/supplier/bezorg/niet-thuis'; body = { ref }; }
      if (wat === 'teruggeef'){ pad = '/supplier/bezorg/teruggeef'; body = { ref }; }
      if (wat === 'geldterug'){
        if (!window.confirm(T('bz.zekergeld','De gast krijgt het hele bedrag terug. Doorgaan?'))) return;
        pad = '/supplier/refund'; body = { ref };
      }
      if (wat === 'geengeld'){
        const reden = (window.prompt(T('bz.waaromgeen','Waarom krijgt de gast geen geld terug? De gast leest dit.')) || '').trim();
        if (!reden) return;
        body = { ref, besluit:'retour', reden };
      }
      k.disabled = true;
      try { await API.call(pad, body); toast(T('bz.misok','Bijgewerkt; de gast heeft bericht als dat nodig is.')); } catch(e){ toast(e.message); }
      await refresh(); openTab('bezorg');
    }));
  }

