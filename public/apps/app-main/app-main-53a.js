  /* ---------- de stand van een factuur, achter elke regel van Mijn facturen ----------
     De server rekent hem uit (server/kern/facturatie/stand.js), en de zaak en de pdf zeggen
     hetzelfde: nog te betalen, betaald, u krijgt geld terug, of verrekend met een creditnota.
     Wie direct afrekende (pin, vooraf) leest er niets bij, en een factuur van voor de
     betaalstand ook niet. */
  function factStandLid(f){
    const s = f.stand; if (!s || s.direct) return '';
    const met = (zin, n) => zin.replace('{bedrag}', '€ ' + Number(n).toLocaleString(lang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const tot = s.uiterlijk ? esc(s.uiterlijk) : '';
    if (s.wat === 'betaald') return ' · ' + T('fact.betaald','betaald');
    if (s.wat === 'verrekend') return ' · ' + T('fact.verrekend','verrekend met een creditnota');
    if (s.wat === 'terug') return ' · ' + met(T('fact.terug.u','u krijgt nog {bedrag} terug'), s.bedrag) + (tot ? ', ' + T('fact.terug.tot','uiterlijk') + ' ' + tot : '');
    return ' · ' + (s.deels ? met(T('fact.opendeel','nog {bedrag} open'), s.bedrag) : T('fact.open','open')) +
      (s.termijn ? ', ' + met(T('fact.termijn','eerstvolgende termijn {bedrag} uiterlijk'), s.termijn) + ' ' + tot : tot ? ', ' + T('fact.uiterlijk','te betalen uiterlijk') + ' ' + tot : '') +
      (s.voldaanGemeld ? ' · ' + T('fact.gemeld.u','door u als voldaan gemeld op {dag}, de verkoper boekt hem nog af').replace('{dag}', esc(s.voldaanGemeld)) : '');
  }

  /* Alles wissen (de knop staat in deel 60). Staat er nog geld van een verblijf vast, dan
     zegt de server dat eerst; pas na een tweede ja gaat het door. */
  async function wisGegevens(){
    try { await API.call('/privacy/delete'); return true; }
    catch(e){
      if ((e.data || {}).code !== 'GELD_VAST') throw e;
      const vraag = e.message + '\n\n' + T('app.priv.geldvast','Toch nu alles wissen?'), code = e.data.geldcode;
      // met een geldcode staat hij in een veld, zodat hij te kopiëren is
      if (code ? prompt(vraag, code) === null : !confirm(vraag)) return false;
      await API.call('/privacy/delete', { geldGezien: true, geldcode: code }); return true;
    }
  }
