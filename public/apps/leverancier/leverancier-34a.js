  /* ---------- de ledenprijsgarantie: wat leden bij ons lager zagen ----------
     De zaak geeft gelijk of zegt waarom niet; RTG betaalt het verschil en
     beslist als zaak en lid het niet eens zijn. Alleen de leiding reageert.
     Server: routes/member/prijsgarantie.js. */
  let prijsSup = null;
  async function laadPrijsSup(){
    if (!API.live) return;
    try { prijsSup = await API.call('/supplier/prijsgarantie', {}); }
    catch(e){ prijsSup = { meldingen: [], fout: true }; }
    tekenPrijsSup();
  }
  function tekenPrijsSup(){
    const el = $('#prijsMeldSup'); if (!el || el.contains(document.activeElement) && el.querySelector('form:not([hidden])')) return;   // wie een reden typt, houdt zijn tekst
    if (prijsSup.fout){ el.innerHTML = '<div class="card sub">'+T('pgs.fout','De prijsmeldingen van leden zijn nu niet te laden.')+'</div>'; return; }
    const rij = prijsSup.meldingen; if (!rij.length){ el.innerHTML = ''; return; }
    const mag = actor().manager;
    const stand = { ERKEND: T('pgs.erkend','u gaf gelijk, RTG zet het recht'), BETWIST: T('pgs.betwist','u bent het er niet mee eens, RTG beslist'),
      AFGEWEZEN: T('pgs.af','afgewezen door RTG'), RECHTGEZET: T('pgs.recht','rechtgezet door RTG') };
    el.innerHTML = '<div class="card"><div class="tt-h">'+T('pgs.titel','Ledenprijsgarantie')+'</div>'+
      '<p class="sub h-mt30">'+T('pgs.uitleg','Een lid betaalt via RTG nooit meer dan bij u aan de balie. Deze leden zagen bij u een lagere prijs. Het verschil betaalt RTG.')+'</p>'+
      rij.slice(0, 30).map(m => '<div class="mitem" data-pgs="'+esc(m.id)+'"><div class="h-flex1"><b>'+esc(m.omschrijving)+'</b>'+
        '<div class="ds">'+esc(m.codenaam || '')+' \u00B7 '+T('pgs.betaald','betaalde')+' '+eur(m.betaald)+' \u00B7 '+T('pgs.zag','zag')+' '+eur(m.gezien)+'</div>'+
        (m.bewijs ? '<div class="ds">'+esc(m.bewijs)+'</div>' : '')+
        (m.status !== 'GEMELD' ? '<div class="ds">'+(stand[m.status] || '')+(m.reden && m.status !== 'ERKEND' && m.status !== 'RECHTGEZET' ? ': '+esc(m.reden) : '')+'</div>'
          : !mag ? '<div class="ds">'+T('pgs.leiding','De leiding reageert hierop.')+'</div>'
          : '<div class="row-gap h-mt50"><button class="obtn primary" data-pgsja>'+T('pgs.ja','Klopt, geef gelijk')+'</button><button class="obtn" data-pgsnee>'+T('pgs.nee','Klopt niet')+'</button></div>'+
            '<form hidden><label class="sub" for="pgs-'+esc(m.id)+'">'+T('pgs.waarom','Waarom klopt dit niet? Het lid leest dit.')+'</label><input class="st-in" id="pgs-'+esc(m.id)+'" maxlength="300" required>'+
            '<button class="obtn primary h-mt50">'+T('pgs.stuur','Verstuur')+'</button></form>')+'</div></div>').join('')+'</div>';
    const doe = async (pad, body, tekst) => {
      try { await API.call('/supplier/prijsgarantie/'+pad, body); toast(tekst); el.replaceChildren(); await laadPrijsSup(); } catch(e){ toast(e.message); }
    };
    el.querySelectorAll('[data-pgs]').forEach(r => {
      const id = r.dataset.pgs, ja = r.querySelector('[data-pgsja]'), f = r.querySelector('form'); if (!ja) return;
      ja.addEventListener('click', () => doe('erken', { id }, T('pgs.klaarja','Dank u. RTG zet het verschil recht.')));
      r.querySelector('[data-pgsnee]').addEventListener('click', () => { f.hidden = false; f.querySelector('input').focus(); });
      f.addEventListener('submit', e => { e.preventDefault(); doe('betwist', { id, reden: f.querySelector('input').value }, T('pgs.klaarnee','Verstuurd. RTG kijkt ernaar.')); });
    });
  }

