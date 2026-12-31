/* BERICHTEN AAN MIJZELF: rooster gewijzigd, verlof beslist, uren nagekeken. De
   server bewaart ze in de bel van de zaak en geeft ze alleen aan mij
   (opzet/leveranciersmeldingen.js, `medewerkers`). Ze staan onder de ochtendkaart tot ik
   ze wegtik. Staat tussen twee hele functies, net als personeel-03c.js. */
  function toonBerichten(){
    const mijn = ((state && state.notifications) || []).filter(n => n.persoonlijk && !n.read);
    if (!mijn.length) return;
    $('#todayWrap').firstElementChild.insertAdjacentHTML('afterend', '<div class="card" id="pdBerichten" data-fx-open><div class="k">' + T('pd.bericht.kop', 'Voor jou') + ' (' + mijn.length + ')</div>' +
      mijn.slice(0, 8).map(n => '<div class="task"><div class="t"><b>' + esc(n.title) + '</b><span>' + esc(n.body) + '</span><span>' + timeAgo(n.at) + '</span></div></div>').join('') +
      '<button class="abtn ghost h-mt50" id="pdBerichtenGezien">' + T('pd.bericht.gezien', 'Gelezen') + '</button></div>');
    $('#pdBerichtenGezien').addEventListener('click', async () => {
      try { await API.call('/supplier/notifications/read', { ids: mijn.map(n => n.id) }); await refresh(); }
      catch(e){ toast(e.message); }
    });
  }
/* VERGETEN UIT TE KLOKKEN: ik geef zelf mijn eindtijd door, een manager kijkt hem
   na (routes/staff/klok-herstel.js). Een dienst die nog loopt en korter dan twaalf
   uur duurt, is gewoon mijn dienst en staat hier niet. */
  function toonKlokherstel(){
    const lijst = ((zaken && zaken.herstel) || []).filter(e => e.stand !== 'open' || Date.now() - new Date(e.in) > 12 * 3600000);
    if (!lijst.length) return;
    const op = iso => new Date(iso).toLocaleString(document.documentElement.lang || undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const zet = iso => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
    $('#todayWrap').firstElementChild.insertAdjacentHTML('afterend', '<div class="card" id="pdKlokherstel" data-fx-open><div class="k">' + T('pd.herstel.kop', 'Vergeten uit te klokken?') + '</div>' + lijst.map(e =>
      '<div class="task"><div class="t"><b>' + T('pd.herstel.van', 'Ingeklokt op') + ' ' + op(e.in) + '</b><span>' + (e.stand === 'wacht' ? T('pd.herstel.wacht', 'Doorgegeven') + ': ' + op(e.out) + '. ' + T('pd.herstel.wacht2', 'Je manager kijkt dit na.')
        : e.stand === 'afgewezen' ? T('pd.herstel.nee', 'Afgekeurd') + ': ' + esc(e.reden || '') : T('pd.herstel.open', 'Je bent nog niet uitgeklokt.')) + '</span></div></div>' +
      '<label class="s">' + T('pd.herstel.eind', 'Hoe laat was je klaar?') + '<input class="veld" type="datetime-local" data-herstel="' + esc(e.id) + '" value="' + zet(e.out || e.in) + '"></label>' +
      '<button class="abtn h-mt50" data-herstelzet="' + esc(e.id) + '">' + (e.stand === 'wacht' ? T('pd.herstel.wijzig', 'Wijzig eindtijd') : T('pd.herstel.geef', 'Geef eindtijd door')) + '</button>').join('') + '</div>');
    document.querySelectorAll('[data-herstelzet]').forEach(b => b.addEventListener('click', async () => {
      const uit = new Date($('[data-herstel="' + b.dataset.herstelzet + '"]').value);
      if (isNaN(uit)) return toast(T('pd.herstel.leeg', 'Vul een datum en tijd in.'));
      b.disabled = true;
      try { await API.call('/staff/klok/voorstel', { id: b.dataset.herstelzet, uit: uit.toISOString() });
        toast(T('pd.herstel.klaar', 'Doorgegeven. Je manager kijkt het na.')); await refresh(); }
      catch(e){ b.disabled = false; toast(e.message); }
    }));
  }
