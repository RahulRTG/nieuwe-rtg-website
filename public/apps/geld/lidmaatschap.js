/* Stand Lidmaatschap in RTG Geld: wat het lid met RTG heeft afgesproken, en
   zelf opzeggen.

   DE ROUTES STONDEN AL, HET SCHERM NIET (AFSPRAAK.md par. 14.1: "Geen scherm.
   De routes staan; de plek waar het lid ze ziet wacht op de naamkwestie van par.
   11"). Die naamkwestie is dat "Mijn afspraken" in de leden-app al BOEKINGEN
   zijn. Deze stand heet daarom Lidmaatschap -- het woord dat de server zelf al
   gebruikt (`bediening-recht.js`: "Eigen lidmaatschap") -- en niet Afspraken.

   VIER ROUTES, ALLE VIER OP DE SESSIE: /api/mijn/abonnement, /opzegvoorbeeld,
   /opzeggen en /opzegging/intrekken. De bevestiging stuurt uitsluitend de referentie uit het eigen
   voorbeeld mee, zodat een oud scherm nooit een nieuw contract kan opzeggen.

   GEEN DARK PATTERN, en dat volgt de server: eerst lezen wat opzeggen doet (het
   voorbeeld verandert niets), dan EEN bevestiging. Wat er BLIJFT staat even groot
   als wat er weggaat. Verlengen staat er met opzet niet: dat is het enige moment
   waarop de afgesproken prijs mag veranderen, en een lid zet zijn eigen prijs
   niet. Een opzegging intrekken kan tot de einddatum: ook dan eerst lezen wat er
   doorloopt, en kan het niet, dan staat hier de reden van de server. */
(function (w, d) {
  'use strict';
  var V = w.RTGGeld = w.RTGGeld || { standen: [] };
  var $ = function (s) { return d.querySelector(s); };
  var ABO = null;
  var VOORBEELD = null;
  var stopAanbod = null;

  function esc(s) { return w.Geld.esc(s); }
  /* DE STEM VAN DE PAS (CLAUDE.md): "je" bij de RTG Pass, "u" bij Lifestyle en
     Business. De serverteksten volgen `stem` al; de eigen zinnen hier ook, anders
     staat "Uw opzegging" boven "Wil je later terug?". */
  function z(je, u) { return ABO && ABO.stem === 'u' ? u : je; }
  function bedrag(euro) { return euro == null ? null : w.Geld.euro(Math.round(Number(euro) * 100)); }
  function dag(iso) { return iso ? w.Geld.datum(iso) : null; }
  var VERLENGING = {
    stilzwijgend: 'Verlengt stilzwijgend na de minimumtermijn.',
    opzegbaar: 'Loopt na de minimumtermijn door en is dan maandelijks opzegbaar.',
    geen: 'Stopt aan het eind van de afgesproken termijn.'
  };

  function rij(label, waarde) {
    return '<p class="lm-rij"><span class="stil">' + esc(label) + '</span> <b>' + waarde + '</b></p>';
  }

  /* Geen afspraak is GEEN fout: wie zijn pas langs een andere weg kreeg, heeft
     er geen. De server zegt dat zelf, met de weg erbij; hier staat zijn zin. */
  function geenHtml(reden) {
    return '<div class="kaart"><p>' + esc(reden || 'Er is geen lidmaatschapsafspraak gevonden.') + '</p></div>';
  }

  function beeldHtml(a) {
    var maand = bedrag(a.maandBedrag);
    var volg = a.volgendeTermijn;
    return '<div class="kaart" id="lmBeeld">' +
        '<p class="lm-pas"><b>' + esc(a.pasNaam) + '</b></p>' +
        '<p id="lmStand" data-stand="' + esc(a.stand) + '">' + esc(a.standTekst) + '</p>' +
        rij('Per maand', maand ? esc(maand) : 'geen bedrag afgesproken') +
        (a.prijsVastTot ? rij('Prijs vast tot', esc(dag(a.prijsVastTot))) : '') +
        rij('Begonnen op', esc(dag(a.begonnenOp) || 'onbekend')) +
        rij('Minimumtermijn', esc(a.minimumMaanden) + ' maanden' +
          (a.eindeVerbintenis ? ', tot ' + esc(dag(a.eindeVerbintenis)) : '')) +
        rij('Opzegtermijn', esc(a.opzegMaanden) + (a.opzegMaanden === 1 ? ' maand' : ' maanden')) +
        (volg ? rij('Volgende termijn', esc(dag(volg.vervalt)) + (volg.bedrag != null ? ', ' + esc(bedrag(volg.bedrag)) : '')) : '') +
        rij('Termijnen nog te gaan', esc(a.termijnenTeGaan)) +
        '<p class="stil geld-afstand">' + esc(VERLENGING[a.verlenging] || '') + '</p>' +
      '</div>' +
      (a.kan && a.kan.opzeggen
        ? '<h2>Opzeggen</h2><div class="kaart" id="lmOpzeg">' +
            '<p class="stil">Lees eerst wat opzeggen doet. Dat verandert nog niets.</p>' +
            '<div class="geld-afstand"><button class="knop" id="lmVoorbeeld" type="button" aria-controls="lmGevolg">Wat gebeurt er als ik opzeg?</button></div>' +
            '<div id="lmGevolg" aria-live="polite"></div>' +
          '</div>'
        : '') +
      w.RTGGeldIntrek.html(a);
  }

  function gevolgHtml(v) {
    if (v.alOpgezegd) return '<p class="geld-afstand">Dit lidmaatschap is al opgezegd en loopt tot ' + esc(v.eindigtOpTekst) + '.</p>';
    var blijft = (v.blijft || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    return '<div class="geld-afstand" id="lmGevolgTekst">' +
        rij('Het lidmaatschap loopt tot', esc(v.eindigtOpTekst)) +
        rij('Termijnen die nog vallen', esc(v.nogTeBetalen) +
          (v.nogTeBetalen ? ' (samen ' + esc(bedrag(v.nogTeBetalenBedrag)) + ')' : '')) +
        rij('Termijnen die vervallen', esc(v.vervallenTermijnen)) +
        (v.wordtGast ? '<p>' + z('Op die dag wordt je pas vanzelf een gratis gastpas. Je krijgt vooraf bericht, en op de dag zelf.',
          'Op die dag wordt uw pas vanzelf een gratis gastpas. U krijgt vooraf bericht, en op de dag zelf.') + '</p>' : '') +
        '<h2>Wat blijft</h2><ul>' + blijft + '</ul>' +
        '<p class="stil">Bedacht? De opzegging intrekken kan hier tot de einddatum. Daarna is een nieuw lidmaatschap nodig.</p>' +
        '<div class="geld-afstand"><button class="knop hoofd" id="lmBevestig" type="button">Opzeggen per ' +
          esc(v.eindigtOpTekst) + '</button> <button class="knop" id="lmLaat" type="button">Niet opzeggen</button></div>' +
      '</div>';
  }

  async function laad() {
    VOORBEELD = null;
    var vak = $('#lmHoofd');
    if (!vak) return;
    try {
      var r = await w.Geld.api('/api/mijn/abonnement');
      ABO = r.abonnement || null;
      vak.innerHTML = ABO ? beeldHtml(ABO) + w.RTGGeldAanmelding.termijnen(ABO) : geenHtml(r.reden);
    } catch (e) {
      vak.innerHTML = RTGLeeg.html(RTGLeeg.vanFout(e, { ey: 'Lidmaatschap', titel: 'Het lidmaatschap kon niet laden.' }));
    }
  }

  async function voorbeeld(vakId, html) {
    VOORBEELD = null;
    var vak = $(vakId);
    vak.innerHTML = '<p class="stil geld-afstand">Laden...</p>';
    try {
      var v = await w.Geld.api('/api/mijn/abonnement/opzegvoorbeeld');
      if (!ABO || v.contractId !== ABO.contractId) {
        await laad();
        w.Geld.melding('Je afspraak is gewijzigd. Bekijk opnieuw wat opzeggen doet.');
        return;
      }
      VOORBEELD = { contractId: v.contractId, opzegVersie: v.opzegVersie };
      vak.innerHTML = html(v);
    }
    catch (e) { vak.innerHTML = '<p class="geld-afstand">' + esc(e.message) + '</p>'; }
  }

  /* EEN bevestiging. De knop gaat uit zodra hij is ingedrukt: een tweede tik is
     op de server al onschadelijk (idempotent op stand), maar hij hoeft ook niet
     te vertrekken. Mislukt het, dan komt de knop terug met de reden erbij. */
  async function bevestig(knop) {
    knop.disabled = true;
    try {
      if (!VOORBEELD) throw new Error('Bekijk eerst opnieuw wat opzeggen doet.');
      var r = await w.Geld.api('/api/mijn/abonnement/opzeggen', VOORBEELD);
      await laad();
      var uit = $('#lmUitslag');
      if (uit) {
        uit.innerHTML = '<div class="kaart" tabindex="-1" id="lmUitslagKaart"><p>Opgezegd. Het lidmaatschap loopt tot ' +
          esc(r.eindigtOpTekst) + '.</p>' + (r.terug ? '<p class="stil">' + esc(r.terug) + '</p>' : '') + '</div>';
        /* De knop die de focus had, is weg na het hertekenen; de focus gaat naar de uitslag. */
        var kaart = d.getElementById('lmUitslagKaart');
        if (kaart && kaart.focus) kaart.focus();
      }
      w.Geld.melding(z('Je opzegging is vastgelegd.', 'Uw opzegging is vastgelegd.'));
    } catch (e) {
      if (e.status === 409) await laad();
      knop.disabled = false;
      w.Geld.melding(e.message);
    }
  }

  /* Wat ./lidmaatschap-intrek.js van deze stand nodig heeft. */
  function haak() {
    return { abo: ABO, z: z, bedrag: bedrag, rij: rij, laad: laad, bekijk: voorbeeld,
      bevestiging: function () { return VOORBEELD; }, wis: function () { VOORBEELD = null; } };
  }

  function klik(e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'lmVoorbeeld') voorbeeld('#lmGevolg', gevolgHtml);
    else if (b.id === 'lmBevestig') bevestig(b);
    else if (b.id === 'lmLaat') { VOORBEELD = null; $('#lmGevolg').innerHTML = ''; }
    else w.RTGGeldIntrek.klik(b, haak());
  }

  V.standen.push({
    id: 'lidmaatschap',
    naam: 'Lidmaatschap',
    uitleg: 'Wat er met RTG is afgesproken: de pas, het bedrag, de termijnen, en zelf opzeggen.',
    html:
      '<div id="lmWrap">' +
        '<div id="lmUitslag"></div>' +
        '<div id="lmHoofd"><p class="stil">Laden...</p></div>' +
        '<div id="lmAanmelding"></div>' +
        '<div id="lmAutomatisch"></div>' +
        '<h2>Verlengen</h2>' +
        '<div class="kaart"><p class="stil">Het kantoor van RTG verlengt een lidmaatschap, niet een knop in deze app: alleen dan kan de ' +
          'afgesproken prijs veranderen. Na een verlenging komt er bericht, met de nieuwe einddatum.</p></div>' +
      '</div>',
    start: function () {
      ABO = null;
      $('#lmWrap').addEventListener('click', klik);
      laad();
      w.RTGGeldAanmelding.start($('#lmAanmelding'));
      if (w.RTGGeldAbonnement) stopAanbod = w.RTGGeldAbonnement.start($('#lmAutomatisch'));
    },
    stop: function () { if (stopAanbod) stopAanbod(); stopAanbod = null; }
  });
})(window, document);
