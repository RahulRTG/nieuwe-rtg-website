  /* TWEE STAPELS WAAR EEN MENS OP HET KANTOOR WACHT: de voogdij van een jongere
     (alleen op naam) en de trainingskampen die een sportclub aanvraagt. */
  async function laadVoogdij(){
    const el = $('#voogdij'); if (!el) return;
    let open;
    try { open = (await call('/office/voogdij/open')).open; }
    catch(e){ if (!kluisDicht(el, e)) el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    el.innerHTML = open.length ? open.map(v =>
      '<div class="vrow" data-kind="'+escHtml(v.client)+'"><div class="vi"><div class="nm">'+escHtml(v.client)+'</div><div class="uitleg">'+T('bo.vg.wijst','Wijst aan als voogd')+': '+escHtml(v.voogd)+' · '+timeAgo(v.aanvaardAt||v.gevraagdAt)+'</div></div>'+
      '<button class="vbtn ok" data-vg="ja">'+T('bo.vg.ja','Bevestig')+'</button><button class="vbtn no" data-vg="nee">'+T('bo.vg.nee','Wijs af')+'</button></div>').join('')
      : '<div class="empty">'+T('bo.vg.leeg','Geen open voogdijverzoeken.')+'</div>';
    el.querySelectorAll('[data-vg]').forEach(b => b.addEventListener('click', async () => {
      const ja = b.dataset.vg === 'ja';
      const reden = prompt(ja ? T('bo.vg.stuk','Welk stuk heb je gezien waaruit het gezag blijkt? De jongere kan dit lezen.') : T('bo.vg.waarom','Waarom wijs je dit af? De jongere leest je reden.'));
      if (!reden || !reden.trim()) return;
      b.disabled = true;
      try { await call('/office/voogdij/besluit', { client: b.closest('.vrow').dataset.kind, akkoord: ja, reden: reden.trim() }); } catch(e){ alert(e.message); }
      laadVoogdij();
    }));
  }
  async function laadKampen(){
    const el = $('#kampen'); if (!el) return;
    let open;
    try { open = (await call('/office/sport/kampen')).open; }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    el.innerHTML = open.length ? open.map(k =>
      '<div class="vrow" data-kamp="'+escHtml(k.id)+'" data-club="'+escHtml(k.club)+'"><div class="vi"><div class="nm">'+escHtml(k.clubNaam)+' <span class="bij">· '+escHtml(k.team)+'</span></div><div class="uitleg">'+escHtml(k.bestemming)+' · '+escHtml(k.periode)+' · '+k.personen+' '+T('bo.km.pers','personen')+' · '+timeAgo(k.at)+'</div></div>'+
      '<button class="vbtn ok" data-km="ja">'+T('bo.km.ja','Bevestig')+'</button><button class="vbtn no" data-km="nee">'+T('bo.km.nee','Wijs af')+'</button></div>').join('')
      : '<div class="empty">'+T('bo.km.leeg','Geen open kampaanvragen.')+'</div>';
    el.querySelectorAll('[data-km]').forEach(b => b.addEventListener('click', async () => {
      const rij = b.closest('.vrow').dataset, body = { club: rij.club, id: rij.kamp, akkoord: b.dataset.km === 'ja' };
      if (body.akkoord){
        body.verblijf = (prompt(T('bo.km.waar','In welk verblijf? De club leest dit.')) || '').trim(); if (!body.verblijf) return;
        const kosten = prompt(T('bo.km.kosten','Totale kosten in euro?')); if (kosten === null) return;
        const n = Number(kosten.trim().replace(',', '.'));
        if (!kosten.trim() || !Number.isFinite(n) || n < 0){ alert(T('bo.km.getal','Vul een bedrag in, bijvoorbeeld 18000 of 18000,50.')); return; }
        body.kostenCenten = Math.round(n * 100);
      } else if (!confirm(T('bo.km.zeker','Deze aanvraag afwijzen?'))) return;
      b.disabled = true;
      try { await call('/office/sport/kamp/beslis', body); } catch(e){ alert(e.message); }
      laadKampen();
    }));
  }
