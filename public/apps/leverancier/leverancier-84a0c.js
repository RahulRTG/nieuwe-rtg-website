  /* TUSSEN JA EN NEE BIJ EEN TAFEL: een andere tijd voorstellen, doorzetten naar
     een manager, en een bevestigde tafel toch afzeggen. De rij zelf staat in
     ./leverancier-59.js, de regels op de server (kern/ervaring/tafel-einde.js). */
  function resUitzonderTekst(r){
    if (r.status === 'tegenvoorstel') return ' · '+esc(T('res.voorstel','voorgesteld in plaats van')+' '+r.gevraagdeTijd+', '+T('res.tot','geldig tot')+' '+new Date(r.tegenvoorstel.geldigTot).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}));
    if (r.status === 'aangevraagd' && r.doorgezet) return ' · '+esc(T('res.doorgezet','manager beslist:')+' '+r.doorgezet.reden);
    return '';
  }
  function resUitzonderKnoppen(r, vandaag){
    const uit = [];
    if (r.status === 'aangevraagd'){
      uit.push('<button class="obtn js-restijd">'+T('res.anderetijd','Andere tijd')+'</button>');
      if (!r.doorgezet && !actor().manager) uit.push('<button class="obtn js-resdoor">'+T('res.doorzetten','Vraag manager')+'</button>');
    }
    if (r.status === 'bevestigd') uit.push('<button class="obtn warn js-resaf">'+T('res.annuleer','Annuleren')+'</button>');
    if (r.aanbetaling && r.aanbetaling.stand === 'behouden' && actor().manager) uit.push('<button class="obtn js-resgeld">'+T('res.geldterug','Geef bedrag terug')+'</button>');
    if (r.status === 'no-show' && vandaag) uit.push('<button class="obtn js-restoch">'+T('res.toch','Toch gekomen')+'</button>');
    return uit;
  }
  function bindResUitzonder(el, id, doe){
    const op = (klasse, fn) => { const b = el.querySelector(klasse); if (b) b.addEventListener('click', fn); };
    op('.js-restijd', () => {
      const tijd = (window.prompt(T('res.tijdp','Welke tijd kunt u wel bieden? (bijv. 21:15)')) || '').trim();
      if (!tijd) return;
      const geldigMin = Number(window.prompt(T('res.minp','Hoeveel minuten houdt u die tafel vast?'), '60')) || 60;
      doe('/supplier/reservering/tegenvoorstel', { id, tijd, geldigMin }, T('res.tijdok','Voorstel verstuurd; de gast zegt ja of nee.'));
    });
    op('.js-resdoor', () => {
      const reden = (window.prompt(T('res.doorp','Waarom moet een manager beslissen?')) || '').trim();
      if (reden) doe('/supplier/reservering/doorzetten', { id, reden }, T('res.doorok','De manager heeft bericht.'));
    });
    op('.js-resaf', () => {
      const reden = (window.prompt(T('res.afp','Waarom gaat deze tafel niet door? De gast leest dit.')) || '').trim();
      if (reden) doe('/supplier/reservering/annuleer', { id, reden }, T('res.afok','Tafel geannuleerd; de gast heeft bericht.'));
    });
    op('.js-resgeld', () => {
      const reden = (window.prompt(T('res.geldp','Waarom geeft u het vooraf betaalde bedrag terug? De gast leest dit.')) || '').trim();
      if (reden) doe('/supplier/reservering/aanbetaling/terug', { id, reden }, T('res.geldok','Het bedrag gaat terug; de gast krijgt bericht.'));
    });
    op('.js-restoch', () => doe('/supplier/reservering/komst', { id, actie:'aangekomen' }, T('res.ertoast','Welkom; de tafel staat op bezet.')));
  }

