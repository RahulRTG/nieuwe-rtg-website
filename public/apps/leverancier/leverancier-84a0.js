  /* RTG ETEN: DE WEG TERUG op de orderkaart. De heenweg (aannemen tot geleverd)
     staat in ./leverancier-84.js; hier staat wat er kan als een bestelling niet
     gewoon doorloopt. Welke knop er mag staan, zegt de server mee in de order;
     hij beslist bij de tik opnieuw. */
  function etenLusHtml(o){
    if (o.bron !== 'horecarekening') return '';
    const id = esc(o.rekeningId), a = o.acties || {}, uit = [];
    const knop = (doe, tekst, soort) => '<button class="obtn'+(soort?' '+soort:'')+'" data-eten-lus="'+doe+'" data-eten-rekening="'+id+'">'+esc(tekst)+'</button>';
    if (o.gestopt){
      const g = o.gestopt;
      uit.push('<p class="eten-perfect"><b>'+esc(T('eten.gestopt','Niet doorgegaan'))+'</b> · '+esc(g.reden || '')+(g.terugCenten?' · '+etenBedrag(g.terugCenten)+' '+esc(T('eten.terug','terugbetaald')):'')+'</p>');
      if (g.geldNogBezig) uit.push('<div class="eten-alert">'+esc(T('eten.geldnog','Het geld is nog niet terug bij de gast.'))+'</div>'+knop('weiger', T('eten.afmaken','Teruggave afmaken'), 'primary'));
      return uit.join('');
    }
    if (o.wachtOpZaak) uit.push('<div class="eten-alert">'+esc(T('eten.wacht','De gast heeft betaald en wacht op uw antwoord.'))+'</div>');
    if (a.weigeren) uit.push(knop('weiger', T('eten.weiger','Weigeren'), 'warn'));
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
      }
    };
    el.querySelectorAll('[data-eten-lus]').forEach(b => b.addEventListener('click', () => {
      const o = orders().find(x => x.rekeningId === b.dataset.etenRekening), taak = taken[b.dataset.etenLus];
      if (o && taak) taak(b, o);
    }));
  }

