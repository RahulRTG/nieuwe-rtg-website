  /* ---------- annuleren en terugbetalen op de zorgbalie ----------
     De regels staan in server/kern/care/annuleren.js. Het is geld van de zaak:
     alleen de manager ziet de knoppen, en de server controleert dat ook. */
  let zbUren = null;
  const zbTerug = a => !zbData.magGeld ? '' : '<div class="row s-171yguq"><button class="abtn ghost" data-zbterug="'+esc(a.ref)+'" data-zbloopt="'+(a.status === 'geboekt' ? 1 : '')+'">'+
    (a.status === 'geboekt' ? T('pd.zb.annul','Annuleer en betaal terug') : T('pd.zb.terug','Betaal terug'))+'</button></div>';
  function zbGeldKaart(){
    const n = zbData.annuleerUren, stand = { betaald: T('pd.zb.tbetaald','terugbetaald'),
      open: T('pd.zb.topen','staat nog open: vul uw saldo aan, dan gaat het vanzelf'), geen: T('pd.zb.tgeen','te laat geannuleerd, niets terug') };
    return '<div class="card"><div class="k">'+T('pd.zb.geldkop','Annuleren en terugbetalen')+'</div>'+
      '<div class="s-121iqeb">'+T('pd.zb.gelduitleg','Annuleert een gast op tijd, dan gaat het volledige bedrag vanzelf terug uit uw RTG Pay-saldo. Annuleert u zelf, dan altijd.')+'</div>'+
      (zbData.magGeld ? '<form class="row s-171yguq" id="zbTermijn"><input name="uren" class="vlin h-flex1" type="number" min="0" max="168" step="1" inputmode="numeric" required value="'+esc(String(zbUren == null ? n : zbUren))+'" aria-label="'+T('pd.zb.uren','Uren van tevoren met geld terug')+'"><button class="abtn">'+T('pd.zb.urenzet','Sla termijn op')+'</button></form>' : '')+
      '<div class="s-121iqeb">'+T('pd.zb.urennu','Nu: geld terug tot')+' '+n+' '+T('pd.zb.urennu2','uur van tevoren. Een nieuwe termijn geldt alleen voor nieuwe boekingen.')+'</div>'+
      (zbData.terug || []).map(t => '<div class="task"><div class="t"><b class="s-167v99s">'+esc(t.datum)+' · '+esc(t.tijd)+' · '+eur(t.centen / 100)+'</b><span>'+esc(t.codenaam || '')+' · '+stand[t.status]+'</span></div>'+
        (t.status === 'geen' && zbData.magGeld ? '<button class="abtn ghost" data-zbterug="'+esc(t.ref)+'">'+T('pd.zb.terug','Betaal terug')+'</button>' : '')+'</div>').join('')+'</div>';
  }
  function koppelZbGeld(wrap){
    wrap.querySelectorAll('[data-zbterug]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(b.dataset.zbloopt ? T('pd.zb.vraag1','Deze afspraak annuleren? De gast krijgt alles terug uit uw saldo.') : T('pd.zb.vraag2','Het volledige bedrag terugbetalen uit uw saldo?'))) return;
      b.disabled = true;
      try {
        const r = await API.call('/supplier/care/terugbetaal', { ref: b.dataset.zbterug }), t = r.teruggave;
        toast(!t ? T('pd.zb.isweg','Geannuleerd.') : t.status === 'betaald' ? T('pd.zb.isterug','Terugbetaald aan de gast.') : T('pd.zb.wacht','Uw saldo is te laag. Vul het aan; daarna gaat het vanzelf.'));
      } catch(e){ toast(e.message); }
      laadZorgbalie();
    }));
    const f = wrap.querySelector('#zbTermijn');
    if (!f) return;
    f.addEventListener('input', () => { zbUren = f.elements.uren.value; }); // een live verversing wist niet wat u typt
    f.addEventListener('submit', async e => {
      e.preventDefault();
      try { await API.call('/supplier/care/termijn', { uren: Number(f.elements.uren.value) }); zbUren = null; toast(T('pd.zb.urenklaar','Opgeslagen voor nieuwe boekingen.')); laadZorgbalie(); }
      catch(err){ toast(err.message); }
    });
  }
