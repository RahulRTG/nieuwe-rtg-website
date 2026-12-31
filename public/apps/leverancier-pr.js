/* De volle PR-kamer van de zaak (pr-plus): campagneplanner (vooruit plannen, de server
   publiceert vanzelf; leverancier-pr-planner.js), nieuwsbrief aan leden die zich
   aanmeldden, via RTMAIL (hoogstens 1 per 7 dagen), en bereik per post. Losstaand naast
   de bundel: deel 21z zet een wortel-div neer in de marketing-kamer en de
   app geeft bij het binden zijn context door. Het drukklare Persdossier
   zit in leverancier-pr-dossier.js.

   WAT U TYPT BLIJFT STAAN. De kamer ververst bij alles wat er in de zaak gebeurt, ook bij
   een teambericht. Dan worden alleen de lijsten opnieuw getekend (`teken`); de formulieren
   blijven de formulieren die er stonden, ook als de app de hele kamer opnieuw opbouwt
   (leverancier-11.js). Een formulier wordt leeg als het verstuurd is, en anders niet. */
(function(){
  'use strict';
  let ctx = null, data = null, bezig = null, nog = false;
  const T = (k, nl) => (ctx && ctx.T) ? ctx.T(k, nl) : nl;
  const esc = s => (ctx && ctx.esc) ? ctx.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // is het niet dit jaar, dan staat het jaar erbij: 30 december van volgend jaar zag er net zo uit
  const wanneer = iso => { const d = new Date(iso), ditJaar = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleString('nl-NL', { day: 'numeric', month: 'short', year: ditJaar ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' }); };
  const zeg = t => { if (ctx.toast) ctx.toast(t); };
  /* Een weggevallen verbinding meldt de browser als TypeError, met een Engelse zin. */
  const reden = (e, meer) => e instanceof TypeError ? T('pr2.stil', 'Er kwam geen antwoord van RTG. Controleer uw verbinding') + (meer || '') + '.' : e.message;
  const planner = window.RTGPrPlanner({ T, esc, wanneer, zeg, doe, formulier, campagnes: () => (data && data.campagnes) || [] });

  /* Komt er onder het laden nog een vraag, dan laadt hij daarna nog eens: wat onderweg is, kan
     van voor de wijziging zijn. Een antwoord is voor de kamer die het vroeg: wie intussen als
     een andere zaak inlogde, krijgt het niet. Lukt laden niet, dan blijft staan wat er stond,
     en staat er waarom; na een weigering (`stil`) niet, want die zin staat er al. */
  const wortel = () => document.getElementById('prPlusWortel');
  function laad(stil){
    nog = true;
    return bezig = bezig || (async () => {
      try {
        while (nog){
          nog = false;
          const kamer = wortel(), d = await ctx.api('/supplier/pr/overzicht', {}).catch(e => ({ error: reden(e) }));
          if (kamer !== wortel()) continue;
          if (d.error && data && !data.error){ if (!stil) zeg(d.error); continue; }
          data = d;
          teken();
        }
      } finally { bezig = null; }
    })();
  }

  /* Staat er iets in, of staat iemand erin? */
  const ingevuld = w => [...w.querySelectorAll('input, textarea, select')].some(f => f === document.activeElement || f.selectedIndex > 0 || (!f.options && f.value));
  /* Wat er NU in een formulier staat. `leeg` maakt het leeg, maar alleen als dat er nog precies
     staat: wie onder het versturen verder typte, houdt zijn tekst. */
  function formulier(ids){
    const velden = ids.map(id => document.getElementById(id)), was = velden.map(f => f.value);
    return { was, leeg: () => { if (velden.every((f, i) => f.value === was[i])) velden.forEach(f => { if (f.options) f.selectedIndex = 0; else f.value = ''; }); } };
  }

  function kopBrief(){
    const nb = data.nieuwsbrief || {};
    let h = '<h3>' + T('pr2.brief', 'Nieuwsbrief aan aangemelde leden') + '</h3>' +
      '<div class="tkc-who">' + T('pr2.brief.s', 'Via RTMAIL, op codenaam, alleen aan leden die zich bij uw zaak aanmeldden voor post. Volgen is geen aanmelding. Hoogstens 1 per 7 dagen, met een afmeldregel eronder.') +
      ' · ' + esc(nb.tekst || '') + '</div>';
    if (nb.laatste) h += '<div class="st-row"><span>' + esc(nb.laatste.onderwerp) + '<span class="sub">' + wanneer(nb.laatste.at) + ' · ' + esc(nb.laatste.tekst || '') + '</span></span></div>';
    if (!nb.magWeer) h += '<div class="tkc-who h-mt40">' + T('pr2.wacht', 'De volgende brief kan 7 dagen na de vorige.') + '</div>';
    return h;
  }
  const vormBrief = () => '<div id="prNbVorm"><div class="st-form h-mt50"><input class="st-in" id="prNbOnd" placeholder="' + T('pr2.onderwerp', 'Onderwerp') + '">' +
    '<textarea class="st-in s-1olxuka" id="prNbTekst" placeholder="' + T('pr2.brieftekst', 'De brief zelf') + '"></textarea>' +
    '<button class="obtn primary s-9lnaus" id="prNbGo">' + T('pr2.verstuur', 'Verstuur aan aangemelde leden') + '</button></div></div>';

  function kaartBereik(){
    const rijen = data.bereik || [];
    return '<div class="tkc"><h3>' + T('pr2.bereik', 'Bereik per bericht') + '</h3>' +
      '<div class="tkc-who">' + T('pr2.bereik.s', 'Wat uw laatste berichten losmaakten op De Salon.') + '</div>' +
      (rijen.length ? rijen.map(p => '<div class="st-row"><span class="ds-ondernemen">' + esc(p.tekst) +
        '<span class="sub">' + wanneer(p.at) + ' · ' + p.soort + '</span></span>' +
        '<span class="sub" style="text-align:right;font-variant-numeric:tabular-nums;">♥ ' + p.likes + ' · ' + p.reacties + ' ' + T('mk.reacties', 'Reacties').toLowerCase() +
        (p.claims != null ? '<br>' + p.claims + ' ' + T('mk.claims', 'geclaimd') + ' · ' + p.verzilverd + ' ' + T('mk.verzilverd', 'verzilverd') : '') +
        (p.stemmen != null ? '<br>' + p.stemmen + ' ' + T('pr2.stemmen', 'stemmen') : '') +
        '<br><button class="obtn ghost" type="button" data-postweg="' + p.id + '" aria-label="' + T('pr2.weg', 'Haal weg') + ': ' + esc(p.tekst.slice(0, 40)) + '">' + T('pr2.weg', 'Haal weg') + '</button></span></div>').join('')
        : '<div class="tkc-who">' + T('pr2.geen', 'Nog geen berichten geplaatst.') + '</div>') +
      '<button class="obtn ghost h-mt50" id="prDossier">' + T('pr2.dossier', 'Persdossier') + ' (print)</button></div>';
  }

  const deel = naam => '<div class="s-q28qmq" data-prdeel="' + naam + '"></div>';
  function teken(){
    const w = wortel();
    if (!w) return;
    if (!data){ w.innerHTML = '<div class="tkc s-1fuhja7"><h3>PR</h3><div class="tkc-who">' + T('kt.laden', 'Laden...') + '</div></div>'; return; }
    if (data.error){ w.innerHTML = '<div class="tkc s-1fuhja7"><h3>PR</h3><div class="tkc-who">' + esc(data.error) + '</div></div>'; return; }
    if (!w.querySelector('[data-prdeel]')) w.innerHTML = '<div class="tkc" style="grid-column:1/-1;">' + deel('plan') + planner.vorm() + '</div>' +
      '<div class="tkc">' + deel('brief') + vormBrief() + '</div>' + deel('bereik');
    /* Een lijst die gelijk bleef, blijft staan: ook een vraag die openstaat, met de focus op haar knop. */
    const zet = (naam, html) => { const d = w.querySelector('[data-prdeel="' + naam + '"]'); if (d.getekend !== html) d.innerHTML = d.getekend = html; };
    zet('plan', planner.lijst()); zet('brief', kopBrief()); zet('bereik', kaartBereik());
    /* Kan er deze week geen brief meer, dan gaat het formulier weg; met een brief erin blijft het staan. */
    const vorm = w.querySelector('#prNbVorm');
    vorm.hidden = !(data.nieuwsbrief || {}).magWeer && !ingevuld(vorm);
  }

  /* EEN KNOP DOET EEN DING TEGELIJK: tijdens het verzoek staat hij uit. Lukt het, dan zegt
     `gelukt` wat er gebeurde. Daarna laadt de kamer haar lijsten opnieuw, ook na een weigering:
     dan was een collega of de klok eerder, en klopt wat hier stond niet meer. Dan doet de knop
     het weer, en staat wie met het toetsenbord werkt er nog op. */
  async function doe(pad, body, gelukt, knop){
    if (knop) knop.disabled = true;
    try {
      const goed = await ctx.api(pad, body).then(d => { if (gelukt) zeg(gelukt(d)); return true; },
        e => { zeg(reden(e, T('pr2.stil.s', ' en kijk of het toch gelukt is voordat u het opnieuw doet'))); return false; });
      await laad(!goed);
      return goed;
    } finally {
      if (knop){ knop.disabled = false; if ([knop, document.body].includes(document.activeElement)) knop.focus(); }
    }
  }

  function klik(e){
    const q = sel => e.target.closest(sel);
    const brief = q('#prNbGo');
    if (brief){
      const f = formulier(['prNbOnd', 'prNbTekst']), [onderwerp, tekst] = f.was;
      if (!onderwerp.trim() || !tekst.trim()) return zeg(T('pr2.nbleeg', 'Geef de brief een onderwerp en een tekst.'));
      return doe('/supplier/pr/nieuwsbrief', { onderwerp, tekst }, d => { f.leeg(); return T('pr2.verstuurd', 'Verstuurd aan') + ' ' + d.tekst + '.'; }, brief);
    }
    const weg = q('[data-postweg]');
    if (weg){ // voorgoed, dus dezelfde knop vraagt het nog een keer
      if (weg.dataset.zeker !== '1'){ weg.dataset.zeker = '1'; weg.removeAttribute('aria-label'); weg.textContent = T('pr2.ja', 'Ja, haal weg'); return; }
      return doe('/supplier/salon/weg', { id: weg.dataset.postweg }, d => d.codesOpen ? T('pr2.wegcodes', 'De post is weg. Codes die nog open staan blijven geldig: ') + d.codesOpen + '.' : T('pr2.wegklaar', 'De post staat niet meer op De Salon.'), weg);
    }
    if (q('#prDossier') && window.RTGPersdossier) return RTGPersdossier.open(ctx, data);
    return planner.klik(e);
  }

  window.RTGZaakPR = {
    bind: function(el, c){
      ctx = c || ctx;
      const w = el.querySelector('#prPlusWortel');
      if (!w) return;
      if (!w.dataset.gebonden){ w.dataset.gebonden = '1'; w.addEventListener('click', klik); data = null; }
      if (!ingevuld(w)) w.replaceChildren(); // niets ingevuld: helemaal opnieuw, ook in een andere taal
      if (data) teken();
      laad();
    },
    /* Er gebeurde iets in de zaak: de lijsten bijwerken, en de rest laten staan. */
    ververs: function(){
      if (!wortel()) return false;
      laad();
      return true;
    }
  };
})();
