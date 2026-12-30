    const tab = active ? active.tab : 'home';
    // inhoud opnieuw ophalen in de nieuwe taal (facturen, reis, menu's)
    if (changed && API.live){ try { applyState((await API.call('/state')).state); } catch (e) {} }
    renderAll();
    renderBell();
    if (changed) openTab(tab);
  });

  /* ---------- PWA ---------- */

  /* WAAROM HIER NIETS EXTRA'S STAAT.

     Na de uitrol van 28 augustus 2026 zag de eigenaar nog de oude schil. Er
     stonden hier kort twee toevoegingen; allebei weer weg. Een reload() op
     controllerchange sloot de lade halverwege (grammatica.e2e.js liep in zijn
     tijdslimiet) -- een pagina die zichzelf onder je handen herlaadt is een
     echte bijwerking. En registration.update() voegt niets toe: sw.js komt met
     `cache-control: no-cache`, dus de browser hervalideert hem AL bij elke
     navigatie; de 24-uursregel geldt alleen voor een cachebare worker. Hij
     schaadde wel -- met die regel erin zakte de toegankelijkheidskeuring twee
     rondes op twee VERSCHILLENDE toetsen, terwijl die taak op andere takken 7
     van de 7 groen stond. Een extra netwerkronde in elk opstartpad verschuift
     precies zulke timing. */
  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')){
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', doLogout);

  /* ---------- AVG: inzage en vergetelheid ---------- */
  /* MIJN KOPPELINGEN (RTG Link, LINK.md stap 6). Hij hoort in deze la en niet bij
     de contactpin: dit gaat niet over je adres maar over wat er met je codes is
     gebeurd -- naast inzage en vergetelheid, waar het thuishoort.

     Het scherm haalt zelf niets op en voert zelf niets uit: het krijgt `haal` en
     `doe` mee, want de weg naar de server is van de app (LAT.md regel 4). */
  const privKoppel = document.getElementById('privKoppel');
  if (privKoppel) privKoppel.addEventListener('click', () => {
    if (!API.live){ toast(T('app.priv.needlogin','Log eerst in.')); return; }
    if (!window.RTGKoppelingen){ toast(T('app.priv.koppelniet','Dit scherm is nog niet geladen.')); return; }
    RTGKoppelingen.toon(() => API.call('/link/koppelingen', {}), {
      doe: (weg, lijf) => API.call(String(weg).replace(/^\/api/, ''), lijf),
      melden: (m) => toast(m)
    });
  });

  const privExport = document.getElementById('privExport');
  if (privExport) privExport.addEventListener('click', async () => {
    if (!API.live){ toast(T('app.priv.needlogin','Log eerst in.')); return; }
    try {
      const data = await API.call('/privacy/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      ledenLinkDoel(a, URL.createObjectURL(blob));
      a.download = 'rtg-mijn-gegevens.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(T('app.priv.exported','Uw gegevens zijn gedownload als JSON.'));
    } catch(e){ toast(e.message); }
  });
  const privDelete = document.getElementById('privDelete');
  if (privDelete) privDelete.addEventListener('click', async () => {
    if (!API.live){ toast(T('app.priv.needlogin','Log eerst in.')); return; }
    if (!confirm(T('app.priv.confirm','Weet u het zeker? Dit wist uw cv, chats, likes en locatie definitief en logt u overal uit.'))) return;
    try {
      await API.call('/privacy/delete');
      try { localStorage.removeItem('rtg_member_token'); } catch(e2){}
      location.reload();
    } catch(e){ toast(e.message); }
  });

  // In Magnaat start de echte OS-schil direct op een synthetische Business
  // persona. Normaal blijft de bestaande sessieherstelroute ongewijzigd.
  if (magnaatProef) login(vastePas === 'lifestyle' ? 'lifestyle' : vastePas === 'rtg' ? 'rtg' : 'business');
  else restoreSession();
