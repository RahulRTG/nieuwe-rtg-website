  /* SHARED ASSETS: een lid vraagt een ticket aan of wil zijn geld terug, en daar
     beslist een mens over. Een aanvraag beoordeelt u op naam; de server weigert de
     gedeelde kantoorcode en uw eigen aanvraag. Lukt een uitbetaling niet, dan
     blijft het verzoek hier staan. Een terugkoop vraagt altijd meer dan een mens, elk
     met een eigen passkey; de laatste tekent bij RTG Rekening. */
  const metPasskey = (pad, body) => {
    const kaal = (p, b) => call(p, b).then(d => ({ status: 200, body: d }), e => { if (e.status === 401 && e.data) return { status: 401, body: e.data }; throw e; });
    return RTGZwaar.metVinger(x => kaal(pad, { ...body, ...x }), () => call(pad+'/opties', body))
      .then(r => { if (r.status >= 400) throw new Error(r.body.error); return r.body; });
  };
  async function laadSharedAssets(){
    const el = $('#sharedAssets'); if (!el) return;
    let a, o, risico = {}, opNaam = true;
    try { a = (await call('/office/asset/aanvragen')).aanvragen; o = (await call('/office/asset/overzicht')).objecten; }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    // de gedeelde code ziet de lijst wel, maar beslist er niet over
    try { (await call('/office/asset/terugkoop/risico/open')).open.forEach(x => { risico[x.verzoekId] = x.voornemen; }); } catch(e){ opNaam = false; }
    const geld = n => new Intl.NumberFormat(document.documentElement.lang || undefined, { style:'currency', currency:'EUR', maximumFractionDigits:0 }).format(n);
    const terug = o.flatMap(x => x.terugkoopOpen.map(v => ({ ...v, naam: x.naam, taxatie: x.taxatie })));
    const tel = $('#saTel'); if (tel) tel.textContent = (a.length + terug.length) || '';
    const rij = (id, kop, wie, uitleg, knoppen) => '<div class="vrow" data-sa="'+escHtml(id)+'"><div class="vi"><div class="nm">'+escHtml(kop)+' <span class="bij">· '+escHtml(wie||'-')+'</span></div><div class="uitleg">'+uitleg+'</div></div>'+knoppen+'</div>';
    el.innerHTML = a.map(x => rij(x.id, x.assetNaam, x.codenaam,
        T('bo.sa.vraagt','Vraagt aan')+': '+x.aantal+'× '+escHtml(x.smaak === 'asset' ? 'Asset' : 'Access')+' · '+geld(x.totaal)+' · '+timeAgo(x.at),
        '<button class="vbtn ok" data-sadoe="goedgekeurd">'+T('bo.sa.goed','Keur goed')+'</button><button class="vbtn no" data-sadoe="afgewezen">'+T('bo.sa.af','Wijs af')+'</button>')).join('')+
      terug.map(v => rij(v.id, v.naam, v.codenaam,
        T('bo.sa.terug','Wil zijn ticket terug verkopen')+' · '+geld(v.waarde)+(v.uiterlijk ? ' · '+T('bo.sa.uiterlijk','uiterlijk')+' '+escHtml(v.uiterlijk) : '')+
        (v.betaald ? '<br>'+T('bo.sa.kocht','Betaalde er zelf voor')+' '+geld(v.betaald) : '')+
        (v.taxatie ? ' · '+T('bo.sa.taxatie','laatste taxatie')+' '+timeAgo(v.taxatie.at) : '')+
        (v.bezwaar ? '<br><b>'+escHtml(v.bezwaar)+'</b>' : '')+
        (risico[v.id] ? '<br>'+T('bo.sa.risicouitleg','Een collega vroeg deze uitbetaling aan. Zij is niet terug te draaien. Neem jij het risico, dan tekent daarna een derde collega.') : ''),
        !opNaam ? '' : (risico[v.id] ? '<button class="vbtn ok" data-sadoe="risico">'+T('bo.sa.risico','Neem het risico')+'</button>'
          : v.bezwaar ? '' : '<button class="vbtn ok" data-sadoe="uit">'+T('bo.sa.betaal','Betaal uit')+'</button>')+
          '<button class="vbtn no" data-sadoe="uit-nee">'+T('bo.sa.af','Wijs af')+'</button>')).join('')+
      (a.length || terug.length ? '' : '<div class="empty">'+T('bo.sa.leeg','Geen open aanvragen of terugkopen.')+'</div>')+
      '<p class="uitleg">'+o.map(x => escHtml(x.naam)+': '+x.verkocht+' '+T('bo.sa.verkocht','tickets verkocht')+', '+x.wachtenden+' '+T('bo.sa.wacht','op de wachtlijst')+', '+T('bo.sa.kas','poolkas')+' '+geld(x.kas)).join('<br>')+'</p>';
    el.querySelectorAll('[data-sadoe]').forEach(b => b.addEventListener('click', async () => {
      const id = b.closest('.vrow').dataset.sa, doe = b.dataset.sadoe;
      let reden;
      if (doe === 'afgewezen'){ reden = prompt(T('bo.sa.waarom','Waarom wijst u deze aanvraag af? De reden blijft bij de aanvraag bewaard.')); if (!reden || !reden.trim()) return; }
      if (doe === 'uit-nee'){ reden = prompt(T('bo.sa.waaromterug','Waarom betaalt RTG deze terugkoop niet uit? Het lid leest deze reden en houdt zijn ticket.')); if (!reden || !reden.trim()) return; }
      if (doe === 'risico'){ reden = prompt(T('bo.sa.waaromrisico','Wat heb je nagekeken, en waarom mag dit bedrag eruit?')); if (!reden || !reden.trim()) return; }
      if (doe === 'uit' && !confirm(T('bo.sa.zeker2','Deze uitbetaling klaarzetten? Er beweegt pas geld als je collega\'s ook tekenen.'))) return;
      b.disabled = true;
      try {
        if (doe === 'uit' || doe === 'risico') {
          const r = doe === 'uit' ? await metPasskey('/office/asset/terugkoop', { verzoekId: id, besluit: 'uitbetalen' })
            : await metPasskey('/office/asset/terugkoop/risico', { voornemen: risico[id], reden });
          alert(r.wachtOpRisico ? T('bo.sa.eerstrisico','Klaargezet. Een andere collega neemt hier eerst het risico; daarna tekent een derde. Er is nog niets betaald.')
            : T('bo.sa.tekent','Klaargezet. Een andere collega tekent nu bij Kantoren, RTG Rekening. Er is nog niets betaald.'));
        } else if (doe === 'uit-nee') await call('/office/asset/terugkoop', { verzoekId: id, besluit: 'afgewezen', reden });
        else await call('/office/asset/aanvraag/beslis', { id, besluit: doe, reden });
      }
      catch(e){ alert(e.message); }
      laadSharedAssets();
    }));
  }
