  /* DE REISVERZEKERAAR TIJDENS EEN VERSTORING (kern/reispolis.js). Een lid legt
     een andere vlucht voor; hier zegt een medewerker wat gedekt is en tot welk
     bedrag. Wat RTG niet weet staat er als onbekend, want op deze bedragen wordt
     beslist. Staat tussen twee hele functies (na 55d), zie de kop van 55e. */
  async function renderReispolis(){
    const el = $('#polReisWrap'); if (!el) return;
    if (!has('polis')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/reispolis'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const SOORT = { vlucht:T('rp.vlucht','Vlucht'), rit:T('rp.rit','Vervoer'), verblijf:T('rp.verblijf','Verblijf') };
    const STAND = { open:T('rp.open','wacht op uw antwoord'), antwoord:T('rp.antwoord','beantwoord'), gekozen:T('rp.gekozen','opgelost: het lid koos deze vlucht'), vervallen:T('rp.vervallen','niet meer actueel: de reis of de prijs is veranderd') };
    const mist = v => v.waardeMist.length ? ' · '+T('rp.mist','niet meegeteld')+': '+esc(v.waardeMist.join(', ')) : '';
    const waarde = v => v.waarde===null ? T('rp.waardeweg','De waarde van de hele reis is nu niet bekend') : (v.waardeMist.length?T('rp.waardedeel','Waarde van de reis, voor zover bekend'):T('rp.waarde','Waarde van de hele reis'))+': '+eur(v.waarde/100)+mist(v);
    const posten = o => Object.keys(SOORT).map(k=>SOORT[k]+' '+(o.kosten[k]===null?T('rp.onbekend','onbekend'):eur(o.kosten[k]/100))).join(', ');
    const minder = o => { const m = Object.keys(o.goedkoper).filter(k=>o.goedkoper[k]); return m.length ? ' · '+T('rp.minder','wordt goedkoper, niet afgetrokken')+': '+m.map(k=>SOORT[k]+' '+eur(o.goedkoper[k]/100)).join(', ') : ''; };
    const kaart = v => '<div class="'+(v.stand==='open'?'s-dbavhu':'s-q8bqou')+'" data-rpv="'+v.id+'">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(v.codenaam)+' · '+esc(v.reisnummer)+'</b><span class="sub">'+STAND[v.stand]+'</span></div>'+
      '<div class="sub">'+(v.reden==='geschrapt'?T('rp.geschrapt','De airline heeft de vlucht geschrapt.'):v.reden==='overstap-gemist'?T('rp.gemist','Het lid mist een overstap door een vertraging.'):v.reden==='terugreis-gemist'?T('rp.laat','Het lid landt te laat voor de terugreis.'):T('rp.zelf','Het lid wil een andere vlucht.'))+' '+waarde(v)+'</div>'+
      v.opties.map(o=>'<div class="sub h-mt30">'+(o.gekozen?'✓ ':'')+(o.richting==='terug'?T('rp.terug','Terug'):T('rp.heen','Heen'))+' '+esc(o.nummer||'')+' · '+esc(o.datum)+' '+esc(o.tijd)+(o.nlTijd?' ('+T('rp.nltijd','NL-tijd')+')':'')+' · '+T('rp.extra','extra kosten')+' '+eur(o.totaal/100)+' ('+posten(o)+')'+minder(o)+
        (o.zelfRegelen?' · '+o.zelfRegelen+' '+T('rp.zelfreg','keer moet het lid zelf iets verzetten; die kosten zijn onbekend'):'')+(o.vergoed===undefined?'':' · '+T('rp.vergoed','u vergoedt')+' '+eur(o.vergoed/100))+'</div>').join('')+
      [...new Set(v.opties.map(o=>o.bron))].map(b=>'<div class="sub h-mt30">'+T('rp.bron','De bedragen komen uit')+' '+esc(b)+'.</div>').join('')+
      (v.antwoord?'<div class="sub h-mt30">'+esc(v.antwoord.toelichting)+'</div>':'')+
      (v.stand==='open'?'<div class="h-mt45">'+Object.keys(SOORT).map(k=>'<label class="sub"><input type="checkbox" data-rpd="'+k+'"> '+SOORT[k]+' '+T('rp.gedekt','gedekt')+'</label> ').join('')+
        '<label class="sub"><input type="checkbox" data-rpr> '+T('rp.direct','Wij betalen de zaken rechtstreeks')+'</label></div>'+
        '<div class="row-gap h-mt45"><input class="st-in h-flex1" data-rpm type="number" min="0" step="0.01" placeholder="'+T('rp.max','Hoogste bedrag')+'" aria-label="'+T('rp.max','Hoogste bedrag')+'">'+
        '<input class="st-in h-flex2" data-rpt maxlength="240" placeholder="'+T('rp.uitleg','Uitleg voor het lid')+'" aria-label="'+T('rp.uitleg','Uitleg voor het lid')+'"><button class="abtn" data-rpja>'+T('rp.stuur','Stuur antwoord')+'</button></div>':'')+'</div>';
    /* Wat bij een andere vraag al is ingevuld blijft staan, en ook waar iemand typt. */
    const vak = id => [...el.querySelectorAll('[data-rpv]')].find(k => k.dataset.rpv === id), velden = k => k ? [...k.querySelectorAll('input')] : [], WAT = x => x.type === 'checkbox' ? 'checked' : 'value';
    const was = [...el.querySelectorAll('[data-rpv]')].map(k => [k.dataset.rpv, velden(k).map(x => x[WAT(x)])]), hier = el.contains(document.activeElement) && document.activeElement.closest('[data-rpv]'), plek = hier && [hier.dataset.rpv, velden(hier).indexOf(document.activeElement)];
    el.innerHTML = '<div class="st-sec h-mt140">'+T('rp.kop','Hulp tijdens een reis')+'</div><p class="sub">'+T('rp.sub','U antwoordt terwijl het lid nog kan kiezen. RTG beslist nooit over de dekking.')+'</p>'+
      '<div class="s-1ah2knl">'+[[d.kpi.open,T('rp.k1','vragen open')],[d.kpi.opgelost,T('rp.k2','reizen opgelost')],[eur(d.kpi.toegezegd/100),T('rp.k3','door u toegezegd')]].map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>'+
      (d.vragen.map(kaart).join('')||'<p class="sub">'+T('rp.leeg','Er zijn nu geen vragen.')+'</p>')+
      '<div class="st-sec h-mt100">'+T('rp.polissen','Gekoppelde reispolissen')+'</div><div class="row-gap" data-rpv="nodig"><input id="rpCode" class="st-in h-flex2" maxlength="60" placeholder="'+T('zp.codenaam','Codenaam van het lid')+'" aria-label="'+T('zp.codenaam','Codenaam van het lid')+'">'+
      '<input id="rpVan" class="st-in h-flex1" type="date" aria-label="'+T('rp.van','Geldig vanaf')+'"><input id="rpTot" class="st-in h-flex1" type="date" aria-label="'+T('rp.tot','Geldig tot en met')+'"><button class="abtn" id="rpNodig">'+T('rp.nodig','Nodig uit')+'</button></div>'+
      '<p class="sub h-mt30">'+T('rp.ja','Het lid moet zelf ja zeggen. Daarvoor ziet u niets.')+'</p>'+
      d.polissen.map(p=>'<div class="sub">'+esc(p.codenaam)+' · '+esc(p.van)+' '+T('rp.totm','t/m')+' '+esc(p.tot)+' · '+esc(p.status)+'</div>').join('');
    was.forEach(([id, w]) => velden(vak(id)).forEach((x, i) => { if (w[i] !== undefined) x[WAT(x)] = w[i]; }));
    if (plek && velden(vak(plek[0]))[plek[1]]) velden(vak(plek[0]))[plek[1]].focus();
    /* Is de vraag intussen veranderd (409), dan toont het scherm meteen hoe hij er
       nu voor staat. Bij een andere fout blijft staan wat er was ingevuld. */
    const stuur = async (pad, body) => { try { await API.call(pad, body); } catch(e){ toast(e.message); if (e.status !== 409 || !body.id) return; } if (!body.id) velden(vak('nodig')).forEach(x => { x.value = ''; }); renderReispolis(); };
    $('#rpNodig').addEventListener('click', () => stuur('/supplier/reispolis/uitnodigen', { codenaam: $('#rpCode').value, van: $('#rpVan').value, tot: $('#rpTot').value }));
    el.querySelectorAll('[data-rpja]').forEach(b => b.addEventListener('click', () => {
      const k = b.closest('[data-rpv]'), dekt = {}; k.querySelectorAll('[data-rpd]').forEach(x => { dekt[x.dataset.rpd] = x.checked; });
      stuur('/supplier/reispolis/antwoord', { id: k.dataset.rpv, dekt, max: Math.round(Number(k.querySelector('[data-rpm]').value) * 100), rechtstreeks: k.querySelector('[data-rpr]').checked, toelichting: k.querySelector('[data-rpt]').value });
    }));
  }
