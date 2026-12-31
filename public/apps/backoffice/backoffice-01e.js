  /* ---- backoffice, deel 01e: LOPENDE LIDMAATSCHAPPEN ----
     Onder de wachtrij van aanmeldingen: wat er na het akkoord nog mensenwerk is. Een termijn
     aftekenen (een bevestiging dat het geld er is, geen incasso), een lidmaatschap verlengen en
     een bewijsstuk nakijken. De server zegt wie er aandacht vraagt; hier wordt niets gerekend. */
  const lmDag = iso => iso ? new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  async function loadLidmaatschappen(el){
    let b, g, h;
    try { b = await call('/aanmelding/betalingen', { aandacht: true }); g = await call('/aanmelding/bewijs/open', {}); h = await call('/aanmelding/bewijs/herkeuring', {}); }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const stukken = (g.open || []).map(s => '<div class="vrow" data-stuk="'+escHtml(s.id)+'"><div class="vi"><div class="nm">'+escHtml(s.naam || s.vraag)+'</div>' +
      '<div class="sub">'+T('bo.lm.stuk','Bewijsstuk')+': '+escHtml([s.soort, s.nummer].filter(Boolean).join(' · '))+(s.geldigTot ? ' · '+T('bo.lm.geldig','geldig tot')+' '+lmDag(s.geldigTot) : '')+'</div></div>' +
      '<button class="vbtn ok" data-stukok>'+T('bo.lm.gezien','Gezien')+'</button><button class="vbtn no" data-stukno>'+T('bo.lm.nietgoed','Niet goed')+'</button></div>');
    const loopt = (h.herkeuring || []).map(s => '<div class="vrow"><div class="vi"><div class="nm">'+escHtml(s.naam || s.vraag)+'</div><div class="sub">' +
      (s.verlopen ? T('bo.lm.verlopen','Bewijsstuk verlopen op') : T('bo.lm.looptaf','Bewijsstuk loopt af op'))+' '+lmDag(s.geldigTot)+'</div></div></div>');
    const leden = (b.lidmaatschappen || []).map(l => {
      const t = l.termijnen.find(x => x.open);
      return '<div class="vrow" data-lid="'+escHtml(l.aanmeldingId)+'" data-einde="'+escHtml(l.contract ? l.contract.einde : '')+'"><div class="vi"><div class="nm">'+escHtml(l.naam)+' <span class="s-1caek87">· '+escHtml(l.pasNaam)+'</span></div>' +
        (l.contract ? '<div class="sub">'+T('bo.lm.tot','Loopt tot')+' '+lmDag(l.contract.einde)+'</div>' : '') +
        (t ? '<div class="sub">'+T('bo.lm.termijn','Termijn')+' '+t.maand+' · '+lmDag(t.vervalt)+(t.bedrag != null ? ' · € '+Number(t.bedrag).toLocaleString(document.documentElement.lang || undefined, { minimumFractionDigits: 2 }) : '')+'</div>' : '')+'</div>' +
        (t ? '<button class="vbtn ok" data-voldaan="'+t.maand+'">'+T('bo.lm.voldaan','Betaling ontvangen')+'</button>' : '') +
        (l.verlengen ? '<button class="vbtn" data-verleng>'+T('bo.lm.verleng','Verlengen')+'</button>' : '')+'</div>';
    });
    const alles = stukken.concat(loopt, leden);
    el.innerHTML = '<h2>'+T('bo.lm.kop','Lopende lidmaatschappen')+'</h2>' + (alles.join('') || '<div class="empty">'+T('bo.lm.leeg','Niets dat nu aandacht vraagt.')+'</div>');
    const doe = async (knop, pad, body) => {
      knop.disabled = true;
      try { await call(pad, body); } catch(e){ alert(e.message); }
      loadLidmaatschappen(el);
    };
    el.querySelectorAll('[data-stuk]').forEach(r => {
      r.querySelector('[data-stukok]').addEventListener('click', e => doe(e.currentTarget, '/aanmelding/bewijs/teken', { id: r.dataset.stuk }));
      r.querySelector('[data-stukno]').addEventListener('click', e => {
        const knop = e.currentTarget, reden = prompt(T('bo.lm.waarom','Wat is er niet goed? De aanvrager leest dit.'));
        if (reden !== null) doe(knop, '/aanmelding/bewijs/weiger', { id: r.dataset.stuk, reden });
      });
    });
    el.querySelectorAll('[data-lid]').forEach(r => {
      const v = r.querySelector('[data-voldaan]'), l = r.querySelector('[data-verleng]');
      if (v) v.addEventListener('click', () => { if (confirm(T('bo.lm.zeker','Staat deze betaling echt op de rekening? Aftekenen is niet terug te draaien.')))
        doe(v, '/aanmelding/termijn-voldaan', { id: r.dataset.lid, maand: Number(v.dataset.voldaan) }); });
      if (l) l.addEventListener('click', () => {
        const prijs = prompt(T('bo.lm.prijs','Verlengen met een nieuwe periode. Nieuw maandbedrag in euro? Laat leeg om de prijs gelijk te houden.'), '');
        if (prijs !== null) doe(l, '/aanmelding/verleng', { id: r.dataset.lid, einde: r.dataset.einde, euro: prijs.trim() ? prijs.trim().replace(',', '.') : undefined });
      });
    });
  }
