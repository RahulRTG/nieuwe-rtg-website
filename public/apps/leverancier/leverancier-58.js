/* alles opnieuw tekenen, en het actieve tabblad zichtbaar maken */
    renderHome(); renderOrders(); renderRides(); renderMenu(); renderPrice(); renderLocation(); renderKassa(); renderBezorg(); renderTickets(); renderVerhuur(); renderCharter(); renderVastgoed(); renderVracht(); renderGebouw(); renderGolf(); renderFitclub(); renderBeauty(); renderPetcare(); renderOpvang(); renderMarina(); renderWeddings(); renderAdvies(); renderPolis(); renderZorgpolis(); renderReispolis(); renderAlpine(); renderInrichting(); renderBoerderij(); renderCreator(); renderSamenwerking(); renderFacturen(); renderRtfMarkt(); renderRetail(); renderModeBezorg(); renderWinkelvloer(); renderZorgbalieLev(); renderVerkoop(); renderGroothandel(); renderInkoop(); renderZaakBoard(); renderBeveiliging(); renderPaspoort(); renderContracten(); renderOnbCfg(); renderRooms(); renderDorp(); renderMinibar(); renderKlussen(); renderTafels(); renderBeheer(); renderDoors(); renderGasten(); renderGChat(); laadInbox(); renderPage(); renderTeam(); renderBorden(); renderReviews(); renderRegie(); renderVoorraad(); renderMeer(); renderAIChips();
    // Zorg dat het actieve tabblad ook echt zichtbaar is: de tabbar-knop staat al
    // op 'active', maar zonder deze aanroep krijgt geen enkele .view de active-klasse
    // en blijft het overzicht leeg bij de eerste render.
    if (!document.querySelector('.view.active')){
      const knop = document.querySelector('.tabbar button.active');
      openTab(knop ? knop.dataset.tab : 'home');
    }
  }

  function actor(){ return (state && state.actor) || { name:'Beheer', role:'manager', manager:true }; }
  function renderActor(){
    const a = actor();
    $('#actorAv').textContent = initials(a.name);
    $('#actorName').textContent = a.name;
  }

  // ---- home ----
  function renderHome(){
    const open = (state.orders||[]).filter(o => !['geserveerd','geweigerd','terugbetaald'].includes(o.status));
    /* `paid` betekent sinds de tegenboeking "er IS betaald" en niet "het geld
       ligt hier". Wie hier alleen `paid` leest, telt een teruggestorte bon mee
       in "Ontvangen" -- en dat valt niemand op, want er staat gewoon een bedrag. */
    const revenue = (state.orders||[]).filter(o=>o.paid && !o.refunded).reduce((s,o)=>s+o.total,0);
    $('#homeH').textContent = T('sup.hello','Goedendag,') + ' ' + S.name.split(' ')[0] + '.';
    const rating = state.reviews && state.reviews.rating;
    $('#homeSub').textContent = tType(S.typeLabel) + (rating ? ' ·  ' + rating.score + ' (' + rating.aantal + ' reviews)' : '') + ' · ' + T('sup.connected','verbonden met RTG');
    let stat = '';
    if (has('orders')) stat += '<div class="b"><div class="l">'+T('sup.openorders','Open orders')+'</div><div class="v a">'+open.length+'</div></div>';
    if (has('rides')) stat += '<div class="b"><div class="l">'+T('tab.rides','Ritten')+'</div><div class="v a">'+(state.rides||[]).length+'</div></div>';
    if (has('bookings')) stat += '<div class="b"><div class="l">'+T('sup.bookings','Boekingen')+'</div><div class="v a">'+(state.orders||[]).length+'</div></div>';
    stat += '<div class="b"><div class="l">'+T('sup.received','Ontvangen')+'</div><div class="v g">'+eur(revenue)+'</div></div>';
    $('#homeStat').innerHTML = stat;
    let extra = '';

    // Vandaag nog doen: alles wat aandacht vraagt, met een sprong naar de juiste tab
    const todos = [];
    const unreadChats = (state.guestChats || []).reduce((n, c) => n + (c.unread || 0), 0);
    if (unreadChats) todos.push({ icon:'', txt: unreadChats + ' ' + T('todo.chats','onbeantwoord(e) gastbericht(en)'), tab:'gchat' });
    const newOrders = (state.orders || []).filter(o => o.status === 'nieuw').length;
    if (newOrders) todos.push({ icon:'', txt: newOrders + ' ' + T('todo.orders','nieuwe bestelling(en)'), tab:'orders' });
    const newRides = (state.rides || []).filter(r => r.status === 'aangevraagd').length;
    if (newRides) todos.push({ icon:'', txt: newRides + ' ' + T('todo.rides','open ritaanvraag/-vragen'), tab:'rides' });
    if (state.minibar){
      const roomsAll = (state.rooms || []).map(r => r.name);
      const notCounted = roomsAll.filter(r => !state.minibar.countedToday.includes(r));
      if (notCounted.length) todos.push({ icon:'', txt: notCounted.length + ' ' + T('todo.minibar','minibar(s) nog tellen'), tab:'minibar' });
    }
    const openRooms = Object.keys((state.pos && state.pos.openRooms) || {}).length;
    if (openRooms) todos.push({ icon:'', txt: openRooms + ' ' + T('todo.folio','open kamerrekening(en)'), tab:'kassa' });
    const dirty = (state.rooms || []).filter(r => r.hk && (r.hk.status === 'vuil')).length;
    if (dirty) todos.push({ icon:'', txt: dirty + ' ' + T('todo.dirty','kamer(s) schoon te maken'), tab:'rooms' });
    const defect = (state.rooms || []).filter(r => r.hk && r.hk.status === 'defect').length;
    if (defect) todos.push({ icon:'', txt: defect + ' ' + T('todo.defect','kamer(s) defect'), tab:'rooms' });
    const openTickets = (state.tickets || []).filter(t => t.status !== 'klaar').length;
    if (openTickets) todos.push({ icon:'', txt: openTickets + ' ' + T('todo.tickets','open klus(sen)'), tab:'klussen' });
    const newApps = (state.applications || []).filter(x => x.status === 'nieuw').length;
    if (newApps) todos.push({ icon:'', txt: newApps + ' ' + T('todo.apps','nieuwe sollicitatie(s)'), tab:'team' });
    const openRes = (state.reserveringen || []).filter(r => r.status === 'aangevraagd').length;
    if (openRes) todos.push({ icon:'', txt: openRes + ' ' + T('todo.res','open reservering(en) om te bevestigen'), tab:'orders' });
    extra += '<div class="card"><div class="tt-h">' + T('todo.h','Vandaag nog doen') + '</div>' +
      (todos.length ? todos.map(t =>
        '<button class="todo-row" data-goto="' + t.tab + '"><span>' +RTGGlyf.tekst(t.icon)+ '</span><b>' + t.txt + '</b><i>›</i></button>'
      ).join('') : '<div class="s-12fq584">✓ ' + T('todo.none','Alles is bij. Geen openstaande acties.') + '</div>') +
      (actor().manager ? '<button class="todo-row" id="homeBoek"><span></span><b>' + T('home.boek','Boekhouding, commissie en facturen van RTG') + '</b><i>›</i></button>' : '') +
      '</div>';

    // recente reviews van gasten (1-5 sterren, geplaatst na afronding)
    const recentRevs = (state.reviews && state.reviews.recent) || [];
    if (recentRevs.length){
      extra += '<div class="card"><div class="tt-h">' + T('rev.h','Recente reviews') + '</div>' +
        recentRevs.slice(0,3).map(r =>
          '<div class="s-w1gbnz"><b>' + ''.repeat(r.score) + '<span style="opacity:0.25;">' + ''.repeat(5 - r.score) + '</span></b> <span class="cn">' + r.codename + '</span>' +
          (r.tekst ? '<div class="s-1jxqkiq">' + r.tekst + '</div>' : '') + '</div>'
        ).join('') + '</div>';
    }

    const guests = (state.guests || []);
    if (guests.length){
      extra += '<div class="card s-1ms83wl"><div class="s-1ja3gvh"><span class="livedot"></span>'+T('sup.enroute','Gasten onderweg naar u')+'</div>'+
        guests.map(g => '<div class="guest-row"><span class="cn">'+g.codename+'</span>'+
          (g.arrived?'<span class="ge here">✓ '+T('sup.arrived','gearriveerd')+'</span>':(g.etaMin!=null?'<span class="ge"><b>'+g.etaMin+'</b> '+T('sup.minaway','min')+'</span>':'<span class="ge">'+T('sup.enrouteshort','onderweg')+'</span>'))+
        '</div>').join('')+'</div>';
    }
    extra += '<div class="card"><div class="s-e7z6gs">'+T('sup.yourprice','Uw prijs voor RTG-leden')+'</div>'+
      '<div class="s-de44td">'+T('sup.pricebody','U levert RTG-leden uw beste prijs; RTG brengt de gasten. Wat RTG inhoudt, staat bij Boekhouding in uw verkoopafspraak. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.')+'</div>'+
      '<button class="obtn primary h-mt80" data-goto="price">'+T('sup.newprice','Nieuwe prijs doorgeven')+'</button></div>';
    if (has('menu')) extra += '<div class="card"><div class="s-e7z6gs">'+T('sup.menu','Menukaart')+'</div><div class="s-de44td">'+(state.menu||[]).length+' '+T('sup.dishesvisible','gerechten zichtbaar voor gasten.')+'</div><button class="obtn h-mt80" data-goto="menu">'+T('sup.viewmenu','Bekijk menu')+'</button></div>';
    $('#homeExtra').innerHTML = extra;
    laadPrijsMeldingen();
    const boek = $('#homeBoek'); if (boek) boek.addEventListener('click', () => { kantoorSec = 'fin'; enterStation('kantoor'); });
    document.querySelectorAll('#content [data-goto]').forEach(b => b.addEventListener('click', ()=>openTab(b.dataset.goto)));
  }

  // ---- orders ----
  const NEXT = { 'nieuw':'in bereiding', 'in bereiding':'klaar', 'klaar':'geserveerd' };
  function pillClass(st){ return st==='nieuw'?'nieuw':st==='in bereiding'?'bereiding':(st==='klaar'||st==='geserveerd')?'klaar':''; }
  // Met het componentframework (Util.el): tekst (gast-codenaam, gerechtnamen,
  // allergie) wordt structureel als tekstknoop gezet -> altijd veilig, en elke
  // knop draagt zijn eigen handler (geen losse her-binding meer).
  function orderKaart(o){
