  /* RTG ETEN: DE WEG TERUG op de orderkaart. De heenweg (aannemen tot geleverd)
     staat in ./leverancier-84.js; hier staat wat er kan als een bestelling niet
     gewoon doorloopt. Welke knop er mag staan, zegt de server mee in de order;
     hij beslist bij de tik opnieuw. */
  function etenLusHtml(o){
    if (o.bron !== 'horecarekening') return '';
    const id = esc(o.rekeningId), a = o.acties || {}, uit = [];
    const knop = (doe, tekst, soort) => '<button class="obtn'+(soort?' '+soort:'')+'" data-eten-lus="'+doe+'" data-eten-rekening="'+id+'">'+esc(tekst)+'</button>';
    if (o.zakelijk) uit.push('<p class="eten-perfect"><b>'+esc(T('eten.zakelijk','Op factuur naar'))+' '+esc(o.zakelijk.bedrijf)+'</b> · '+esc(o.zakelijk.factuur || T('eten.zakelijk.nog','de factuur gaat vanzelf bij het afronden; niets afrekenen'))+'</p>');
    if (o.gestopt){
      const g = o.gestopt;
      uit.push('<p class="eten-perfect"><b>'+esc(T('eten.gestopt','Niet doorgegaan'))+'</b> · '+esc(g.reden || '')+(g.terugCenten?' · '+etenBedrag(g.terugCenten)+' '+esc(T('eten.terug','terugbetaald')):'')+'</p>');
      if (g.geldNogBezig) uit.push('<div class="eten-alert">'+esc(T('eten.geldnog','Het geld is nog niet terug bij de gast.'))+'</div>'+knop('weiger', T('eten.afmaken','Teruggave afmaken'), 'primary'));
      return uit.join('');
    }
    if (o.wachtOpZaak) uit.push('<div class="eten-alert">'+esc(T('eten.wacht','De gast heeft betaald en wacht op uw antwoord.'))+'</div>');
    if (a.weigeren) uit.push(knop('weiger', T('eten.weiger','Weigeren'), 'warn'));
    if (o.fase === 'onderweg') uit.push(knop('nietthuis', T('bz.nietthuis','Niemand thuis')));
    if (o.fase === 'niet-thuis') uit.push('<div class="eten-alert">'+esc(T('bz.niemand','Er deed niemand open. Wat doet u met de bestelling?'))+'</div>'+
      knop('opnieuw', T('bz.opnieuw','Opnieuw bezorgen'), 'primary')+knop('geldterugthuis', o.prijs.betaald > 0 ? T('bz.geldterug','Terug naar de zaak, geld terug') : T('bz.terugzaak','Terug naar de zaak'))+
      (o.prijs.betaald > 0 ? knop('geengeld', T('bz.geengeld','Terug naar de zaak, geen geld terug'), 'warn') : ''));
    const h = o.herstel || {}, k = h.klacht;
    if (k && !k.opgelostAt){
      uit.push('<div class="eten-alert"><b>'+esc(T('eten.klacht','Klacht'))+'</b> · '+esc(k.tekst || '')+'</div>');
      if (o.zakelijk && o.zakelijk.factuur) uit.push('<p class="eten-perfect">'+esc(T('eten.zakelijk.credit','Geld terug gaat hier met een creditnota, bij Facturen.'))+'</p>');
      else (o.producten || []).filter(p => !p.gecorrigeerd).forEach(p =>
        uit.push('<button class="obtn" data-eten-lus="correctie" data-eten-rekening="'+id+'" data-eten-regel="'+esc(p.id)+'">'+esc(p.naam)+' '+esc(T('eten.eraf','van de rekening'))+'</button>'));
    }
    (h.correcties || []).filter(c => c.openCenten > 0).forEach(c =>
      uit.push('<button class="obtn primary" data-eten-lus="geldterug" data-eten-rekening="'+id+'" data-eten-regel="'+esc(c.id)+'">'+etenBedrag(c.openCenten)+' '+esc(T('eten.geldterug','teruggeven voor'))+' '+esc(c.naam)+'</button>'));
    if (k && !k.opgelostAt) uit.push(knop('klacht', T('eten.antwoord','Klacht beantwoorden'), 'primary'));
    if (k && k.opgelostAt) uit.push('<p class="eten-perfect"><b>'+esc(T('eten.klachtdicht','Klacht beantwoord'))+'</b> · '+esc(k.antwoord || '')+'</p>');
    return uit.length ? '<div class="eten-filters">'+uit.join('')+'</div>' : '';
  }

  function bindEtenLus(el){
    const orders = () => (etenWerk && etenWerk.orders) || [];
    const doe = async (b, pad, body, klaar) => {
      b.disabled = true;
      try { await API.call(pad, body); toast(klaar); }
      catch(e){ toast(e.message); b.disabled = false; }
      await laadEtenWerkblad(true);
    };
    const taken = {
      weiger(b, o){
        const reden = o.gestopt ? o.gestopt.reden : (window.prompt(T('eten.waarom','Waarom gaat deze bestelling niet door? De gast leest dit.')) || '').trim();
        if (reden) return doe(b, '/supplier/eten/weiger', { rekeningId:o.rekeningId, reden }, T('eten.geweigerd','De bestelling is gestopt en de gast heeft bericht.'));
      },
      nietthuis: (b, o) => doe(b, '/supplier/eten/niet-thuis', { rekeningId:o.rekeningId }, T('eten.nietthuisok','Genoteerd; de gast heeft bericht.')),
      opnieuw: (b, o) => doe(b, '/supplier/eten/niet-thuis/besluit', { rekeningId:o.rekeningId, besluit:'opnieuw' }, T('eten.opnieuwok','De bestelling kan opnieuw onderweg.')),
      geldterugthuis: (b, o) => doe(b, '/supplier/eten/niet-thuis/besluit', { rekeningId:o.rekeningId, besluit:'geld-terug' }, T('eten.retourok','De bestelling is gestopt en de gast heeft bericht.')),
      geengeld(b, o){
        const reden = (window.prompt(T('bz.waaromgeen','Waarom krijgt de gast geen geld terug? De gast leest dit.')) || '').trim();
        if (reden) return doe(b, '/supplier/eten/niet-thuis/besluit', { rekeningId:o.rekeningId, besluit:'geen-geld', reden }, T('eten.retourok','De bestelling is gestopt en de gast heeft bericht.'));
      },
      correctie(b, o){
        const reden = (window.prompt(T('eten.watmis','Wat ging er mis met dit gerecht? De gast leest dit.')) || '').trim();
        if (reden) return doe(b, '/supplier/horeca/rekening/regel/corrigeer', { rekeningId:o.rekeningId, regelId:b.dataset.etenRegel,
          grond:'verkeerd-bereid', reden }, T('eten.isaf','Het gerecht staat niet meer op de rekening.'));
      },
      async geldterug(b, o){
        // het geld gaat terug langs de betaling waarlangs het binnenkwam; bij twee betalingen eerst langs de eerste
        const c = o.herstel.correcties.find(x => x.id === b.dataset.etenRegel), betaling = o.herstel.betalingen.find(x => x.over > 0);
        if (!c || !betaling) return;
        const centen = Math.min(c.openCenten, betaling.over);
        if (!window.confirm(etenBedrag(centen)+' '+T('eten.zeker','teruggeven aan de gast?'))) return;
        await doe(b, '/supplier/horeca/teruggave', { rekeningId:o.rekeningId, correctieId:c.id, betalingId:betaling.id, centen,
          reden:'Klacht: '+c.reden, idem:'klacht:'+c.id+':'+betaling.id+':'+c.openCenten }, T('eten.isterug','Het geld gaat terug naar de gast.'));
      },
      klacht(b, o){
        const tekst = (window.prompt(T('eten.watzeg','Wat wilt u de gast antwoorden?')) || '').trim(); if (!tekst) return;
        const terug = o.herstel.correcties.length > 0 || !!(o.zakelijk && o.zakelijk.creditnota);
        return doe(b, '/supplier/eten/klacht', { rekeningId:o.rekeningId, antwoord:tekst, uitkomst: terug ? 'teruggave'
          : window.confirm(T('eten.opnieuw','Heeft u het gerecht opnieuw gemaakt? Kies Annuleren als u alleen uitleg geeft.')) ? 'vervangen' : 'uitleg' },
        T('eten.klachtok','De gast heeft uw antwoord.'));
      }
    };
    el.querySelectorAll('[data-eten-lus]').forEach(b => b.addEventListener('click', () => {
      const o = orders().find(x => x.rekeningId === b.dataset.etenRekening), taak = taken[b.dataset.etenLus];
      if (o && taak) taak(b, o);
    }));
  }

