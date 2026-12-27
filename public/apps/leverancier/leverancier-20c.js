    /* Vakwerk Pro, tweede laag: vaste afspraken, wachtlijst, beoordelingen
       en de team-capaciteit -- ook dit elders betaalde functies. */
    if (kantoorSec === 'vandaag' && vakData && !vakData.error && vakPro && vakPro.ok){
      /* Offertes: de vraag van een klant, uw prijs en waar het op wacht. Vrije
         tekst van een klant gaat altijd door vpEsc. */
      const vpEsc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      const vpOff = (vakPro.offertes || []).filter(o => ['aangevraagd','aangeboden'].includes(o.status));
      if (vpOff.length) html += '<div class="tkc h-volbreed"><h3>'+T('vp.offertes','Offertes')+' ('+vpOff.length+')</h3>'+
        '<div class="tkc-who h-mt0">'+T('vp.offertes.s','Geef een prijs of wijs af. Pas na akkoord van de klant staat de afspraak in uw agenda.')+'</div>'+
        vpOff.map(o =>
          '<div class="st-row"><span>'+vpEsc(o.omschrijving)+'<span class="sub">'+vpEsc(o.klant)+(o.wens?' · '+vpEsc(o.wens):'')+
            (o.budget?' · '+T('vp.budget','budget')+' '+eur(o.budget):'')+(o.indicatie?' · '+T('vp.indicatie','uw indicatie')+' '+eur(o.indicatie):'')+'</span></span>'+
            (o.status==='aangeboden'?'<span class="acts"><b class="s-i5p02d">'+eur(o.prijs)+'</b><span class="sub">'+T('vp.wachtklant','wacht op de klant')+'</span></span>':'')+'</div>'+
          (o.status==='aangevraagd'?'<div class="row-gap"><input class="st-in" type="number" min="1" step="0.01" data-vpprijs="'+o.id+'" value="'+(o.indicatie||'')+'" placeholder="'+T('vp.prijs','Prijs')+'" aria-label="'+T('vp.prijsl','Prijs in euro')+'"></div>'+
            '<div class="row-gap"><input class="st-in h-flex1" maxlength="200" data-vptoel="'+o.id+'" placeholder="'+T('vp.toel','Toelichting')+'" aria-label="'+T('vp.toel','Toelichting')+'"></div>'+
            '<div class="row-gap"><button class="obtn primary" data-vpbied="'+o.id+'">'+T('vp.bied','Stuur prijs')+'</button><button class="obtn warn" data-vpwei="'+o.id+'">'+T('vp.wijsaf','Wijs af')+'</button></div>':'')).join('')+'</div>';
      // vaste afspraken: het ritme per klant; de motor plant, u bevestigt
      if ((vakPro.ritmes || []).length) html += '<div class="tkc h-volbreed"><h3>'+T('vp.ritmes','Vaste afspraken')+' ('+vakPro.ritmes.length+')</h3>'+
        '<div class="tkc-who h-mt0">'+T('vp.ritmes.s','Terugkerende klussen: de app plant telkens de volgende afspraak als aanvraag in; u bevestigt gewoon. Stoppen kan door beide kanten.')+'</div>'+
        vakPro.ritmes.map(r =>
          '<div class="st-row"><span>'+r.klant+'<span class="sub">'+r.dienst+' · '+(r.intervalWeken===1?T('vp.elkeweek','elke week'):T('vp.elke','elke')+' '+r.intervalWeken+' '+T('vp.weken','weken'))+' · '+r.tijd+' · '+T('vp.laatst','laatst')+' '+r.laatst+'</span></span>'+
          '<span class="acts"><button class="obtn warn" data-vprstop="'+r.id+'">'+T('vp.stop','Stop')+'</button></span></div>').join('')+'</div>';
      // de wachtlijst: wie wacht op een plek; uitnodigen is een seintje, geen boeking
      if ((vakPro.wachtlijst || []).length) html += '<div class="tkc h-volbreed"><h3>'+T('vp.wacht','Wachtlijst')+' ('+vakPro.wachtlijst.length+')</h3>'+
        '<div class="tkc-who h-mt0">'+T('vp.wacht.s','Bij een geweigerde of vrijgevallen afspraak krijgt de eerste wachtende vanzelf bericht; uitnodigen kan ook met de hand. Het lid boekt altijd zelf.')+'</div>'+
        vakPro.wachtlijst.map(w =>
          '<div class="st-row"><span>'+w.klant+'<span class="sub">'+w.datum+(w.dienst?' · '+w.dienst:'')+'</span></span>'+
          '<span class="acts">'+(w.uitgenodigd?'<span class="sub">'+T('vp.uitgenodigd','uitgenodigd')+'</span>':'<button class="obtn" data-vpwnodig="'+w.id+'">'+T('vp.nodig','Nodig uit')+'</button>')+'</span></div>').join('')+'</div>';
      // beoordelingen: het gemiddelde en de laatste woorden van klanten
      if (vakPro.beoordelingen && vakPro.beoordelingen.score) html += '<div class="tkc h-volbreed"><h3>'+T('vp.reviews','Beoordelingen')+' · ✶ '+vakPro.beoordelingen.score.score+' ('+vakPro.beoordelingen.score.aantal+')</h3>'+
        vakPro.beoordelingen.recent.map(r =>
          '<div class="st-row"><span>✶ '+r.sterren+' · '+r.klant+'<span class="sub">'+r.dienst+(r.tekst?' · "'+r.tekst+'"':'')+' · '+r.datum+'</span></span></div>').join('')+'</div>';
      // team-capaciteit: zoveel vaklieden tegelijk, zoveel boekingen naast elkaar
      if (vakUren) html += '<div class="tkc h-volbreed"><h3>'+T('vp.cap','Team-capaciteit')+'</h3>'+
        '<div class="tkc-who h-mt0">'+T('vp.cap.s','Hoeveel vaklieden werken er tegelijk? Zoveel boekingen mogen elkaar overlappen in de tijdvakken (1 = eenmanszaak).')+'</div>'+
        '<div class="row-gap"><input class="st-in" id="vpCap" type="number" min="1" max="20" value="'+(vakUren.capaciteit||1)+'" style="width:5.5rem;">'+
        '<button class="obtn" id="vpCapZet">'+T('vp.bewaar','Bewaar')+'</button></div></div>';
    }
