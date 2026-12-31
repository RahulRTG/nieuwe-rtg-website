/* De vrachtkaart met etappetijdlijn, documenten en klantcode-acties. */
  /* WAT DE ONTVANGER MELDDE en het antwoord erop (kern/vracht-ontvanger.js). De ontvanger
     leest elke tekst; de knop waarop u drukt is de keus. */
  const vrConcept = {};   // wat er getypt is, blijft staan als het bord opnieuw tekent
  function vrAntwoordVorm(z, uitleg, knoppen){
    return '<form data-vrant="'+z.id+'" class="h-mt50"><label class="sub">'+uitleg+'<textarea class="st-in" rows="2" maxlength="600" required>'+esc(vrConcept[z.id]||'')+'</textarea></label>'+
      '<div class="row-gap h-mt40">'+knoppen.map(k=>'<button class="obtn'+(k[2]||'')+'" type="submit" value="'+k[0]+'">'+k[1]+'</button>').join('')+'</div></form>';
  }
  const vrSchadeOpen = z => (z.schade||[]).some(s=>!s.antwoord);
  function vrOntvanger(z){
    const w = z.weigering, sch = z.schade || [];
    return (z.ontvanger ? '<div class="sub h-mt40">'+T('vr.volgt','Ontvanger met account')+': <b>'+esc(z.ontvanger.codenaam)+'</b>'+
        (w || sch.length ? '' : ' <button class="obtn" data-vrlos="'+z.id+'">'+T('vr.los','Loskoppelen')+'</button>')+'</div>' : '')+
      (w ? '<div class="sub h-mt40"><b>'+T('vr.geweigerd','Geweigerd')+':</b> '+esc(w.reden)+(w.antwoord ? '<br><b>'+T('vr.uwantwoord','Uw antwoord')+':</b> '+esc(w.antwoord) : '')+'</div>' : '')+
      sch.map(s=>'<div class="sub h-mt40"><b>'+T('vr.schade','Schade gemeld')+':</b> '+esc(s.tekst)+(s.antwoord ? '<br><b>'+T('vr.uwantwoord','Uw antwoord')+':</b> '+esc(s.antwoord) : '')+'</div>').join('')+
      (z.status==='geweigerd' ? vrAntwoordVorm(z, T('vr.antweiger','Uw antwoord aan de ontvanger'), [['opnieuw',T('vr.opnieuw','Opnieuw aanbieden'),' primary'],['retour',T('vr.retour','Terug naar afzender')]]) : '')+
      (vrSchadeOpen(z) ? vrAntwoordVorm(z, T('vr.antschade','Uw antwoord op de schademelding'), [['schade',T('vr.stuur','Antwoord versturen'),' primary']]) : '')+
      (z.status==='aangekomen' ? '<details class="h-mt40"><summary class="sub">'+T('vr.aandedeur','Ontvanger neemt het niet aan')+'</summary>'+vrAntwoordVorm(z, T('vr.waaromniet','Waarom niet?'), [['weigering',T('vr.legvast','Weigering vastleggen')]])+'</details>' : '');
  }
  function vrOntvangerBind(el){
    const doe = async (id, wat, tekst) => {
      try { await API.call('/supplier/vracht/antwoord', { id, wat, tekst, idem:RTGIdem('vracht-antwoord') }); delete vrConcept[id]; toast(T('vr.vast','Vastgelegd.')); renderVracht(); } catch(e){ toast(e.message); }
    };
    el.querySelectorAll('[data-vrant] textarea').forEach(t => t.addEventListener('input', () => { vrConcept[t.form.dataset.vrant] = t.value; }));
    el.querySelectorAll('[data-vrant]').forEach(f => f.addEventListener('submit', async e => {
      e.preventDefault();
      const knoppen = f.querySelectorAll('button'); knoppen.forEach(k => { k.disabled = true; });
      await doe(f.dataset.vrant, e.submitter.value, f.querySelector('textarea').value.trim());
      knoppen.forEach(k => { k.disabled = false; });
    }));
    el.querySelectorAll('[data-vrlos]').forEach(b => b.addEventListener('click', () => doe(b.dataset.vrlos, 'loskoppelen')));
  }
  function vrTijdlijn(z){
    return '<div class="vr-tijdlijn">'+z.etappes.map(e => {
      const stand = e.status==='bezig' ? ' bezig' : e.status==='klaar' ? ' klaar' : '';
      return '<span title="'+escAttr(e.document)+'" class="vr-etappe'+stand+'">'+
        T('vr.mod.'+e.modaliteit, VR_MOD[e.modaliteit].label)+' · '+esc(e.van)+' → '+esc(e.naar)+(e.status==='klaar'?' · '+T('vr.et.klaar','klaar'):e.status==='bezig'?' · '+T('vr.et.nu','nu'):'')+'</span>';
    }).join('')+'</div>';
  }
  function vrKaart(z){
    const docs = z.etappes.map(e => esc(e.document)).filter((v,i,a)=>a.indexOf(v)===i).join(' · ');
    let acties = '';
