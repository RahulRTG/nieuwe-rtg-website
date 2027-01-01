  /* ---- de verkoopafspraak en de commissie (server: kern/commercie/verkoopafspraak.js) ----

     Dit scherm rekent niets uit: percentages, voorbeeld en bedragen per verkoop
     komen van de server. Zelfde plek in de stroom als de btw-aangifte, dus zelfde
     scope: de kaart hangt in deel 15 en de bedrading in deel 22. */
  let vaData = null, vaBusy = false, vaMsg = '';
  async function laadAfspraak(){
    if (vaBusy) return;
    vaBusy = true;
    try { vaData = await API.call('/supplier/verkoopafspraak', {}); }
    catch(e){ vaData = { error: e.message }; }
    vaBusy = false;
    renderStation();
  }
  const vaEur = c => eur((c || 0) / 100).replace(' ', '\u00a0'); // bedrag en teken blijven op een regel
  const vaStand = s => ({ verrekend: T('va.st.in','ingehouden'), open: T('va.st.open','nog in te houden'),
    geen: T('va.st.geen','geen commissie'), 'uit-te-zoeken': T('va.st.zoek','RTG zoekt dit uit') })[s] || s;
  function vaRegel(r){
    const terug = r.terugCenten > 0 ? ' · '+T('va.terug','teruggegeven')+' '+vaEur(r.terugCenten) : '';
    const som = r.pct == null || r.commissieCenten == null ? escT(r.reden || '')
      : T('va.over','over')+' '+vaEur(r.grondslagCenten)+' '+(r.soort === 'reis' ? T('va.eigendeel','eigen deel')+' ' : '')+T('va.zonderbtw','zonder btw')+' · '+r.pct+'% = '+vaEur(r.commissieCenten)+
        (r.btwCenten ? ' + '+vaEur(r.btwCenten)+' btw' : '');
    return '<div class="st-row"><span>'+(r.soort === 'reis' ? T('va.reis','Reis')+' '+escT(r.titel || r.ref)+' · '+T('va.reisv','verkocht voor')+' '+vaEur(r.verkoopCenten) : (r.soort === 'verblijf' ? T('va.kamer','Kamer')+' ' : '')+escT(r.ref))+' · '+(r.koper === 'betaald' ? T('va.lidb','betaald lid') : r.koper === 'gratis' ? T('va.lidg','gratis lid') : T('va.lido','lid onbekend'))+
      '<span class="sub">'+som+'</span><span class="sub">'+vaStand(r.status)+terug+'</span></span><b>'+(r.inhoudingCenten == null ? '' : vaEur(r.inhoudingCenten))+'</b></div>';
  }
  function vaTarief(naam, rij, eigen){
    return '<div class="st-row"><span>'+naam+(eigen ? '<span class="sub">'+T('va.dit','dit geldt voor u')+'</span>' : '')+'</span><span>'+
      T('va.lidg','gratis lid')+' <b>'+rij.gratis+'%</b> · '+T('va.lidb','betaald lid')+' <b>'+rij.betaald+'%</b></span></div>';
  }
  /* De factuur van RTG: de gegevens die erop moeten staan, en de stukken tot nu toe. */
  function vaFactuur(f){
    const g = f.gegevens || {}, veld = (id, label, waarde, extra) => '<label class="tkc-who" for="'+id+'">'+label+'</label><input class="st-in s-7tta5" id="'+id+'" maxlength="80" value="'+escAttr(waarde || '')+'"'+(extra || '')+'>';
    const wacht = f.wachtOp === 'btw-nummer' ? T('va.f.btw','De factuur wacht op uw btw-nummer.') : f.wachtOp ? T('va.f.wacht','De factuur wacht op uw factuurgegevens.') : '';
    return '<h3>'+T('va.f.kop','Facturen van RTG')+'</h3><div class="tkc-who">'+T('va.f.uitleg','Na elke maand krijgt u een factuur voor de ingehouden commissie. Betalen is niet nodig: het bedrag is al verrekend.')+'</div>'+
      (wacht ? '<div class="tkc-who" role="status"><b>'+wacht+'</b></div>' : '')+
      f.lijst.map(x => '<div class="st-row"><span>'+escT(x.nummer)+'<span class="sub">'+(x.credit ? T('va.f.credit','creditnota') : T('va.f.factuur','factuur'))+' · '+escT(x.datum)+' · '+vaEur(Math.round(x.totaal * 100))+'</span></span>'+
        '<button class="obtn" data-vapdf="'+escAttr(x.id)+'" data-nr="'+escAttr(x.nummer)+'" aria-label="PDF '+escAttr(x.nummer)+'">PDF</button></div>').join('')+
      veld('vaNaam', T('va.f.naam','Officiële naam van uw onderneming'), g.naam, ' autocomplete="organization"')+
      veld('vaAdres', T('va.f.adres','Straat en huisnummer'), g.adres, ' autocomplete="street-address"')+
      veld('vaPlaats', T('va.f.plaats','Postcode en plaats'), g.plaats)+
      veld('vaBtw', T('va.f.btwnr','Btw-nummer (verplicht buiten Nederland)'), g.btwNummer)+
      '<button class="obtn'+(f.gegevens ? '' : ' primary')+'" id="vaGegevens">'+T('va.f.bewaar','Bewaar de factuurgegevens')+'</button>';
  }
  function afspraakKaart(){
    if (!vaData && !vaBusy) laadAfspraak();
    const kop = '<div class="tkc h-volbreed" id="vaKaart"><h3>'+T('va.kop','Verkoopafspraak en commissie')+'</h3>';
    if (!vaData) return kop+'<div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
    if (vaData.error) return kop+'<div class="tkc-who">'+escT(vaData.error)+'</div></div>';
    const d = vaData, a = d.afspraak, m = d.maand;
    let h = kop+(vaMsg ? '<div class="tkc-who" role="status">'+escT(vaMsg)+'</div>' : '');
    if (a){
      h += '<div class="st-row"><span>'+T('va.totaal','Commissie deze maand')+' ('+escT(m.maand)+')<span class="sub">'+vaEur(m.commissieCenten)+' + '+vaEur(m.btwCenten)+' btw'+
        (m.openCenten ? ' · '+T('va.waarvan','waarvan nog in te houden')+' '+vaEur(m.openCenten) : '')+'</span></span><b>'+vaEur(m.totaalCenten)+'</b></div>'+
        (m.rijen.length ? m.rijen.slice(0, 25).map(vaRegel).join('') : '<div class="tkc-who">'+T('va.leeg','Nog geen geleverde en betaalde verkoop via RTG deze maand.')+'</div>')+
        (m.aantal > 25 ? '<div class="tkc-who">'+T('va.meer','De volledige lijst staat in Boekhouding (CSV).')+'</div>' : '')+
        (a.btwBekend ? '' : '<div class="tkc-who">'+T('va.btwopen','RTG stelt eerst vast welke btw op de commissie hoort. Tot dan wordt er niets ingehouden.')+'</div>');
    } else {
      h += '<div class="tkc-who">'+T('va.nog','U heeft de nieuwe verkoopafspraak nog niet aanvaard. RTG houdt nu geen commissie in.')+'</div>';
    }
    h += vaTarief(T('va.zg','Gratis ondernemer'), d.matrix.gratis, d.verkoper === 'gratis')+
      vaTarief(T('va.zb','Betaalde ondernemer'), d.matrix.betaald, d.verkoper === 'betaald')+
      '<div class="tkc-who">'+T('va.regel','U betaalt alleen over verkopen via RTG die geleverd en betaald zijn, over het bedrag zonder btw. Fooi en bezorgkosten tellen niet mee. Uw eigen kassa valt erbuiten. Bij een terugbetaling krijgt u de commissie terug.')+'</div>'+
      '<div class="tkc-who">'+T('va.regelreis','Verkoopt u als reisbureau een reis via RTG? Dan telt alleen uw eigen deel: de verkoopprijs min wat u aan de leveranciers van die reis betaalt. Onderdelen die u zelf levert, tellen helemaal mee.')+'</div>'+
      '<div class="tkc-who">'+T('va.vb','Voorbeeld: een verkoop van')+' '+vaEur(d.voorbeeld.verkoopCenten)+' '+T('va.vb2','inclusief 21% btw')+'. '+
      d.voorbeeld.regels.map(r => r.pct+'%: '+vaEur(r.commissieCenten)+(r.btwCenten ? ' + '+vaEur(r.btwCenten)+' btw' : '')).join('; ')+'.</div>';
    if (a) h += '<div class="tkc-who">'+T('va.door','Aanvaard door')+' '+escT(a.door)+' · '+new Date(a.at).toLocaleDateString(document.documentElement.lang || undefined)+' · '+T('va.versie','versie')+' '+escT(a.versie)+'</div>'+vaFactuur(d.factuur);
    else if (!d.verkoper) h += '<div class="tkc-who">'+T('va.geenabo','Het abonnement van uw zaak is nog niet vastgelegd. Vraag RTG dat te doen; daarna kunt u de afspraak aanvaarden.')+'</div>';
    else h += '<label class="tkc-who" for="vaLand">'+T('va.land','Land van vestiging van uw onderneming')+'</label>'+
      '<select class="st-in s-7tta5" id="vaLand"><option value="">'+T('va.kies','Kies een land')+'</option>'+((finData && finData.landen) || []).map(l => '<option value="'+l.code+'">'+escT(l.naam)+'</option>').join('')+'</select>'+
      '<div class="btw-rij"><input type="checkbox" id="vaOk"><label class="tkc-who" for="vaOk">'+T('va.ok','Ik mag deze onderneming binden en ga akkoord met deze percentages voor verkopen vanaf nu.')+'</label></div>'+
      '<button class="obtn primary" id="vaGo">'+T('va.go','Aanvaard de verkoopafspraak')+'</button>';
    return h+'</div>';
  }
  function afspraakBedrading(el){
    el.querySelectorAll('[data-vapdf]').forEach(b => b.addEventListener('click', () => dlBestand('/supplier/facturen/pdf', { id: b.dataset.vapdf }, b.dataset.nr+'.pdf')));
    const bew = el.querySelector('#vaGegevens'), w = id => el.querySelector(id).value.trim();
    if (bew) bew.addEventListener('click', async () => {
      bew.disabled = true;
      try {
        vaData = await API.call('/supplier/verkoopafspraak/factuurgegevens', { naam: w('#vaNaam'), adres: w('#vaAdres'), plaats: w('#vaPlaats'), btwNummer: w('#vaBtw') });
        vaMsg = T('va.f.klaar','De factuurgegevens zijn bewaard.');
        renderStation();
      } catch(e){ bew.disabled = false; toast(e.message); }
    });
    const g = el.querySelector('#vaGo'); if (!g) return;
    g.addEventListener('click', async () => {
      if (g.disabled) return;
      if (!el.querySelector('#vaLand').value) return toast(T('va.kiesland','Kies eerst het land van vestiging.'));
      if (!el.querySelector('#vaOk').checked) return toast(T('va.vink','Zet eerst het vinkje bij uw akkoord.'));
      g.disabled = true;
      try {
        vaData = await API.call('/supplier/verkoopafspraak/aanvaard', { versie: vaData.versie, land: el.querySelector('#vaLand').value, akkoord: true });
        vaMsg = T('va.klaar','De verkoopafspraak geldt vanaf nu voor nieuwe verkopen.');
        renderStation();
      } catch(e){ g.disabled = false; toast(e.message); }
    });
  }
