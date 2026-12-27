/* De volle PR-kamer van de zaak (pr-plus): campagneplanner (vooruit plannen, de server
   publiceert vanzelf; leverancier-pr-planner.js), nieuwsbrief aan leden die zich
   aanmeldden, via RTMAIL (hoogstens 1 per 7 dagen), en bereik per post. Losstaand naast
   de bundel: deel 21z zet een wortel-div neer in de marketing-kamer en de
   app geeft bij het binden zijn context door. Het drukklare Persdossier
   zit in leverancier-pr-dossier.js. */
(function(){
  'use strict';
  let ctx = null, data = null, bezig = false;
  const T = (k, nl) => (ctx && ctx.T) ? ctx.T(k, nl) : nl;
  const esc = s => (ctx && ctx.esc) ? ctx.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wanneer = iso => { try { return new Date(iso).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch(e){ return iso; } };
  const zeg = t => { if (ctx.toast) ctx.toast(t); };
  const planner = window.RTGPrPlanner({ T, esc, wanneer, zeg, doe, campagnes: () => (data && data.campagnes) || [] });

  async function laad(){
    if (bezig || !ctx) return;
    bezig = true;
    try { data = await ctx.api('/supplier/pr/overzicht', {}); }
    catch(e){ data = { error: e.message }; }
    bezig = false;
    teken();
  }

  function kaartNieuwsbrief(){
    const nb = data.nieuwsbrief || {};
    let h = '<div class="tkc"><h3>' + T('pr2.brief', 'Nieuwsbrief aan aangemelde leden') + '</h3>' +
      '<div class="tkc-who">' + T('pr2.brief.s', 'Via RTMAIL, op codenaam, alleen aan leden die zich bij uw zaak aanmeldden voor post. Volgen is geen aanmelding. Hoogstens 1 per 7 dagen, met een afmeldregel eronder.') +
      ' · ' + esc(nb.tekst || '') + '</div>';
    if (nb.laatste) h += '<div class="st-row"><span>' + esc(nb.laatste.onderwerp) + '<span class="sub">' + wanneer(nb.laatste.at) + ' · ' + esc(nb.laatste.tekst || '') + '</span></span></div>';
    h += nb.magWeer
      ? '<div class="st-form h-mt50"><input class="st-in" id="prNbOnd" placeholder="' + T('pr2.onderwerp', 'Onderwerp') + '">' +
        '<textarea class="st-in s-1olxuka" id="prNbTekst" placeholder="' + T('pr2.brieftekst', 'De brief zelf') + '"></textarea>' +
        '<button class="obtn primary s-9lnaus" id="prNbGo">' + T('pr2.verstuur', 'Verstuur aan aangemelde leden') + '</button></div>'
      : '<div class="tkc-who h-mt40">' + T('pr2.wacht', 'De volgende brief kan 7 dagen na de vorige.') + '</div>';
    return h + '</div>';
  }

  function kaartBereik(){
    const rijen = data.bereik || [];
    return '<div class="tkc"><h3>' + T('pr2.bereik', 'Bereik per bericht') + '</h3>' +
      '<div class="tkc-who">' + T('pr2.bereik.s', 'Wat uw laatste berichten losmaakten op De Salon.') + '</div>' +
      (rijen.length ? rijen.map(p => '<div class="st-row"><span>' + esc(p.tekst) +
        '<span class="sub">' + wanneer(p.at) + ' · ' + p.soort + '</span></span>' +
        '<span class="sub" style="text-align:right;font-variant-numeric:tabular-nums;">♥ ' + p.likes + ' · ' + p.reacties + ' ' + T('mk.reacties', 'Reacties').toLowerCase() +
        (p.claims != null ? '<br>' + p.claims + ' ' + T('mk.claims', 'geclaimd') : '') +
        (p.stemmen != null ? '<br>' + p.stemmen + ' ' + T('pr2.stemmen', 'stemmen') : '') + '</span></div>').join('')
        : '<div class="tkc-who">' + T('pr2.geen', 'Nog geen berichten geplaatst.') + '</div>') +
      '<button class="obtn ghost h-mt50" id="prDossier">' + T('pr2.dossier', 'Persdossier') + ' (print)</button></div>';
  }

  function teken(){
    const w = document.getElementById('prPlusWortel');
    if (!w) return;
    if (!data){ w.innerHTML = '<div class="tkc s-1fuhja7"><h3>PR</h3><div class="tkc-who">' + T('kt.laden', 'Laden...') + '</div></div>'; return; }
    if (data.error){ w.innerHTML = '<div class="tkc s-1fuhja7"><h3>PR</h3><div class="tkc-who">' + esc(data.error) + '</div></div>'; return; }
    w.innerHTML = planner.kaart() + kaartNieuwsbrief() + kaartBereik();
  }

  /* EEN KNOP DOET EEN DING TEGELIJK: tijdens het verzoek staat hij uit. Lukt het, dan tekent de
     kamer opnieuw. Lukt het niet, dan doet de knop het weer, en staat wie met het toetsenbord
     werkt er nog op. */
  async function doe(pad, body, melding, knop){
    if (knop) knop.disabled = true;
    try {
      const d = await ctx.api(pad, body);
      if (melding) zeg(melding(d));
      data = null;
      await laad();
      return true;
    } catch(e){
      if (knop){ knop.disabled = false; if ([knop, document.body].includes(document.activeElement)) knop.focus(); }
      zeg(e.message);
      return false;
    }
  }

  function klik(e){
    const q = sel => e.target.closest(sel);
    const brief = q('#prNbGo');
    if (brief){
      const v = id => (document.getElementById(id) || {}).value || '';
      if (!v('prNbOnd').trim() || !v('prNbTekst').trim()) return zeg(T('pr2.nbleeg', 'Geef de brief een onderwerp en een tekst.'));
      return doe('/supplier/pr/nieuwsbrief', { onderwerp: v('prNbOnd'), tekst: v('prNbTekst') },
        d => T('pr2.verstuurd', 'Verstuurd aan') + ' ' + d.tekst + '.', brief);
    }
    if (q('#prDossier') && window.RTGPersdossier) return RTGPersdossier.open(ctx, data);
    return planner.klik(e);
  }

  window.RTGZaakPR = {
    bind: function(el, c){
      ctx = c || ctx;
      const w = el.querySelector('#prPlusWortel');
      if (!w) return;
      if (!w.dataset.gebonden){ w.dataset.gebonden = '1'; w.addEventListener('click', klik); }
      if (data) teken();
      laad();
    }
  };
})();
