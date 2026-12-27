/* DE CAMPAGNEPLANNER VAN DE PR-KAMER (leverancier-pr.js): posten en aanbiedingen vooruit
   plannen; de server plaatst ze vanzelf (server/routes/supplier/prplus-klok.js).

   DE TEKST RAAKT NIET KWIJT. Een post die op zijn moment niet mocht (tegengehouden) staat er
   met de reden en kan opnieuw in het formulier. Zolang hij daar in staat, zegt het formulier
   dat dit zijn nieuwe versie is, met een knop om dat los te laten. Alleen dan gaat de oude
   weg, en pas als de nieuwe is ingepland. Een leeg formulier vervangt niets, en een post die
   een ander intussen weghaalde ook niet. Kwam de post van de marketingbalie, dan gaat hij
   daar terug: een post, een plek.

   WEGHALEN VRAAGT HET EEN KEER NA, zoals weggooien bij de concepten in RTMAIL
   (leverancier-rtmail-concepten.js). */
(function(){
  'use strict';
  /* Het veld geeft de tijd van de manager zonder tijdzone; de server staat elders. */
  const heelMoment = w => { const d = new Date(w); return isNaN(d) ? w : d.toISOString(); };
  const veld = id => document.getElementById(id);

  window.RTGPrPlanner = ({ T, esc, wanneer, doe, zeg, formulier, campagnes }) => {
    let vervangt = null;
    const kort = t => esc(String(t || '').slice(0, 70));
    const knop = (soort, c, tekst, meer) => '<button class="obtn' + (/^(weg|ja)$/.test(soort) ? ' warn' : '') + '" type="button" data-pr' + soort + '="' + esc(c.id) + '"' + (meer || '') + '>' + tekst + '</button>';

    /* Wat de zaak zelf typte, breekt af waar het moet (ds-ondernemen): een webadres is een lang
       woord, en duwde op een telefoon de knoppen van het scherm. */
    const span = (html, id) => '<span class="ds-ondernemen"' + (id ? ' id="' + id + '"' : '') + '>' + html + '</span>';
    /* Tekst met knoppen ernaast; op een telefoon komen de knoppen eronder. */
    const regel = (tekst, knoppen, id) => '<div class="st-row h-wrap">' + span(tekst, id) + '<span class="acts">' + knoppen + '</span></div>';

    function rij(c, kop, onder, weer){
      return '<div class="st-row">' + span(kop + '<span class="sub">' + onder + '</span>') + '<span class="acts">' +
        (weer ? knop('weer', c, T('pr2.weer.k', 'Opnieuw'), ' aria-label="' + T('pr2.weer', 'Plan opnieuw') + '"') : '') +
        knop('weg', c, '✕', ' aria-label="' + T('pr2.weg', 'Haal weg') + '"') + '</span></div>' +
        '<div data-prvraag="' + esc(c.id) + '" hidden>' + regel(T('pr2.zeker', 'Weghalen?') + ' ' +
        (c.balie ? T('pr2.zeker.b', 'De tekst staat nog op de marketingbalie.') : T('pr2.zeker.s', 'De tekst komt niet terug.')),
        knop('ja', c, T('pr2.ja', 'Ja, haal weg')) + knop('nee', c, T('pr2.nee', 'Laat staan'), ' aria-describedby="prv-' + esc(c.id) + '"'), 'prv-' + esc(c.id)) + '</div>';
    }

    function lijst(){
      const met = stand => campagnes().filter(c => c.status === stand), gepland = met('gepland');
      if (vervangt && !met('tegengehouden').some(c => c.id === vervangt)) versieVan(null);
      return '<h3>' + T('pr2.plan', 'Campagneplanner') + (gepland.length ? ' (' + gepland.length + ')' : '') + '</h3>' +
        '<div class="tkc-who">' + T('pr2.plan.s', 'Plan posts en aanbiedingen vooruit; RTG publiceert ze vanzelf op het gekozen moment en uw volgers krijgen een melding.') + '</div>' +
        met('tegengehouden').map(c => rij(c, kort(c.tekst), T('pr2.tegen', 'niet geplaatst') + ': ' + esc(c.reden) +
          (c.balie ? ' · ' + T('pr2.balie', 'neem hem terug op de marketingbalie') : ''), !c.balie && !c.photo)).join('') +
        gepland.map(c => rij(c, (c.soort === 'deal' ? '<b>' + esc(c.titel) + '</b> · ' : '') + kort(c.tekst), T('pr2.gaat', 'gaat live') + ' ' + wanneer(c.publiceerOp))).join('') +
        met('geplaatst').slice(-5).reverse().map(c => '<div class="st-row"><span class="ds-ondernemen" style="opacity:0.65;">✓ ' + kort(c.soort === 'deal' ? c.titel : c.tekst) +
          '<span class="sub">' + T('pr2.live', 'live sinds') + ' ' + wanneer(c.geplaatstOp) + '</span></span></div>').join('');
    }
    function vorm(){
      vervangt = null;
      return '<div class="st-form h-mt50">' +
        '<select class="st-in" id="prSoort"><option value="post">' + T('pr2.post', 'Salon-post') + '</option><option value="deal">' + T('pr2.deal', 'Aanbieding (alleen leden)') + '</option></select>' +
        '<input class="st-in" id="prTitel" placeholder="' + T('pr2.titel', 'Titel (bij een aanbieding)') + '">' +
        '<textarea class="st-in s-1pd764i" id="prTekst" placeholder="' + T('pr2.tekst', 'De tekst van de post of aanbieding') + '"></textarea>' +
        '<input class="st-in" id="prOp" type="datetime-local"></div><div id="prVervangt" aria-live="polite"></div>' +
        '<div class="st-form"><button class="obtn primary s-9lnaus" type="button" id="prPlanGo">' + T('pr2.inplannen', 'Plan in') + '</button></div>';
    }

    /* Wat dit formulier vervangt, of niets; het staat vlak boven de knop die het doet. Wie onder
       het versturen naar een andere kamer ging, heeft dat formulier niet meer voor zich. */
    function versieVan(c){
      vervangt = c ? c.id : null;
      const plek = veld('prVervangt');
      if (plek) plek.innerHTML = !c ? '' : regel(T('pr2.versie', 'Dit is de nieuwe versie van') + ' &ldquo;' + kort(c.titel || c.tekst).replace(/\.$/, '') + '&rdquo;. ' +
        T('pr2.versie.s', 'Plant u hem in, dan gaat de oude uit de lijst.'), knop('los', c, T('pr2.los', 'Laat de oude staan')));
    }
    function weer(id){
      const c = campagnes().find(x => x.id === id);
      if (!c) return;
      veld('prSoort').value = c.soort; veld('prTitel').value = c.titel || ''; veld('prTekst').value = c.tekst;
      veld('prOp').value = '';
      versieVan(c);
      veld('prOp').focus();
    }
    function los(){ versieVan(null); veld('prTekst').focus(); }

    async function plan(b){
      const f = formulier(['prSoort', 'prTitel', 'prTekst', 'prOp']), [soort, titel, tekst, op] = f.was;
      if (!tekst.trim() || !op) return zeg(T('pr2.leeg', 'Schrijf een tekst en kies een moment.'));
      const oud = vervangt;
      const gelukt = await doe('/supplier/pr/plan', { soort, titel, tekst, publiceerOp: heelMoment(op) }, d => {
        versieVan(null); f.leeg();
        return d.stondAl ? T('pr2.stondal', 'Deze post stond al op de planning voor dit moment.') : T('pr2.geplandok', 'Ingepland; RTG publiceert vanzelf.');
      }, b);
      if (gelukt && oud) await doe('/supplier/pr/plan/weg', { id: oud }, () => T('pr2.vervangen', 'Ingepland; de oude versie is uit de lijst.'));
    }

    function vraag(id, aan){
      const vind = soort => document.querySelector('#prPlusWortel [data-pr' + soort + '="' + id + '"]');
      vind('vraag').hidden = !aan;
      vind(aan ? 'nee' : 'weg').focus();
    }

    function klik(e){
      const q = sel => e.target.closest(sel);
      let b;
      if ((b = q('[data-prweer]'))) return weer(b.dataset.prweer);
      if (q('[data-prlos]')) return los();
      if ((b = q('[data-prweg]'))) return vraag(b.dataset.prweg, true);
      if ((b = q('[data-prnee]'))) return vraag(b.dataset.prnee, false);
      if ((b = q('[data-prja]'))) return doe('/supplier/pr/plan/weg', { id: b.dataset.prja }, null, b);
      if ((b = q('#prPlanGo'))) return plan(b);
    }

    return { lijst, vorm, klik };
  };
})();
