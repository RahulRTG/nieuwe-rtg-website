/* RTG Werk OS (scherm): het startscherm en het directiebeeld.

   Twee dingen die dit scherm van de server overneemt en NIET zelf verzint:

   1. WAT NIET GEMETEN IS, STAAT ER ALS NIET GEMETEN. De server levert
      `nietGemeten` met een reden per blok; het scherm toont die reden en zet
      er geen nul of streepje neer. Een leeg vak op een dashboard leest als
      "rustig", en dat is precies de leugen die we hier niet willen.
   2. DE KNOPPEN VOLGEN DE RECHTEN. `snelleActies` komt van de server; het
      scherm bedenkt er niets bij. Een knop die je toch niet mag indrukken,
      hoort niet op je startscherm. */
(function () {
  'use strict';
  var K = window.RTGWerk;
  function $(id) { return document.getElementById(id); }
  var laadronde = 0;
  function wis(bewaarWie) {
    ++laadronde;
    ['wWie', 'wRuimte', 'wBlokken', 'wWaarschuwingen', 'wNiet', 'wActies', 'wCommandos', 'wBeeld', 'wBeeldLet'].forEach(function (id) {
      var el = $(id); if (el && !(bewaarWie === true && id === 'wWie')) el.textContent = '';
    });
  }
  K.bijSessiewissel(wis);

  function start(actueel) {
    if (window.RTGPraktijk) window.RTGPraktijk.laad();
    /* Het merk van de klant laadt naast het startscherm en niet erin: een
       werkruimte die zonder tenant draait, hoort gewoon te werken. */
    if (window.RTGWerkMerk) window.RTGWerkMerk.laad();
    K.api('/api/bedrijf/start', {}).then(function (r) {
      if (!actueel()) return;
      var d = r.body || {};
      if (d.error) return K.meld(d.error);
      /* Een lijf zonder `wie` of `werkruimte` is geen startscherm: geen JSON,
         een verbroken verbinding, of een verzoek dat WebKit afbrak bij het
         weg-navigeren (test/werkstart-onvolledig.test.js). */
      if (!d.wie || !d.werkruimte) return K.meld('Het startscherm kon niet worden geladen. Probeer het opnieuw.');
      if (window.RTGWerkBroker) window.RTGWerkBroker.transport(d.commandTransport, d.context && d.context.id);
      $('wWie').textContent = d.wie.naam + (d.wie.functie ? ' · ' + d.wie.functie : '') +
        ' · ' + ((d.wie.rollen || []).join(', ') || 'zonder rol') + (d.wie.alleenLezen ? ' · alleen lezen' : '');
      $('wRuimte').textContent = d.werkruimte.naam + ' (' + d.werkruimte.code + ')';
      if (window.RTGWerkCommandCatalogus) window.RTGWerkCommandCatalogus.toon(d.commandHandelingen, actueel);

      var b = d.blokken || {};
      var kaarten = [];
      if (b.taken) kaarten.push(kaart('Mijn taken', b.taken.aantal + ' open' +
        (b.taken.teLaat ? ' · ' + b.taken.teLaat + ' te laat' : ''),
        (b.taken.taken || []).map(function (t) { return K.esc(t.titel) + (t.deadline ? ' <span class="tag">' + K.esc(t.deadline) + '</span>' : ''); }), '/taken'));
      if (b.projecten) kaarten.push(kaart('Projecten', b.projecten.aantal + ' lopend',
        (b.projecten.projecten || []).map(function (p) { return K.esc(p.naam) + (p.voortgang == null ? ' <span class="stil">nog geen taken</span>' : ' <span class="tag">' + p.voortgang + '%</span>'); }), '/project'));
      if (b.agenda) kaarten.push(kaart('Agenda', b.agenda.openItems + ' open · ' + K.esc(b.agenda.bron),
        (b.agenda.eerstvolgend || []).map(function (a) { return K.esc(a.datum) + ' ' + K.esc(a.tijd || '') + ' ' + K.esc(a.titel); })));
      if (b.berichten) kaarten.push(kaart('Berichten', b.berichten.ongelezen + ' ongelezen', [K.esc(b.berichten.adres)]));
      if (b.documenten) kaarten.push(kaart('Documenten', b.documenten.bestanden + ' bestanden · ' + b.documenten.gedeeld + ' gedeeld',
        (b.documenten.documenten || []).map(function (x) { return K.esc(x.titel) + ' <span class="tag">' + K.esc(x.soort) + '</span>'; })));
      if (b.goedkeuringen) kaarten.push(kaart('Goedkeuringen',
        b.goedkeuringen.teStemmen + ' te stemmen · ' + b.goedkeuringen.inAdvies + ' in advies',
        b.goedkeuringen.teEvalueren ? [b.goedkeuringen.teEvalueren + ' besluit(en) toe aan evaluatie'] : [], '/besluiten'));
      if (b.klanten) kaarten.push(kaart('Verkoop', b.klanten.openKansen + ' open kansen',
        (b.klanten.kansen || []).map(function (k) { return K.esc(k.titel) + ' <span class="tag">' + K.esc(k.fase) + '</span>'; }), '/pijplijn'));
      if (b.service) kaarten.push(kaart('Servicedesk', b.service.open + ' open',
        b.service.buitenNorm ? [b.service.buitenNorm + ' buiten de SLA-norm'] : [], '/service/beeld'));
      if (b.bouw) kaarten.push(kaart('Bouw', b.bouw.openIssues + ' open issues',
        b.bouw.vlaggenOverDatum ? [b.bouw.vlaggenOverDatum + ' vlag(gen) over de opruimdatum'] : [], '/releases'));
      if (b.it) kaarten.push(kaart('IT', b.it.apparatenUit + ' apparaten uitgegeven',
        b.it.uitdienstOpen ? [b.it.uitdienstOpen + ' uitdiensttreding(en) niet afgerond'] : [], '/apparaten'));
      if (b.contracten) kaarten.push(kaart('Contracten', b.contracten.binnenkortOpzeggen + ' binnenkort opzeggen',
        b.contracten.opzegdagVoorbij ? [b.contracten.opzegdagVoorbij + ' waarvan de opzegdag al voorbij is'] : [], '/contracten'));
      if (b.uitgaven) kaarten.push(kaart('Uitgaven', b.uitgaven.wachtOpGoedkeuring + ' wachten op goedkeuring', [], '/uitgaven'));
      if (b.mensen) kaarten.push(kaart('Onboarding', b.mensen.inDienstNietAf + ' niet afgerond',
        [b.mensen.wachtOpRollen + ' wachten op rollen', b.mensen.aanmeldingenOpen + ' open aanmeldingen'], '/indienst'));
      if (b.nieuws) kaarten.push(kaart('Nieuws', b.nieuws.aantal + ' berichten',
        (b.nieuws.berichten || []).map(function (n) { return K.esc(n.titel); }), '/kennis/zoek'));
      if (b.kpi) kaarten.push(kaart('Cijfers', b.kpi.mensen + ' mensen',
        [(b.kpi.projecten == null ? 'geen projecten' : b.kpi.projecten + ' projecten'),
          (b.kpi.openTickets == null ? 'geen tickets' : b.kpi.openTickets + ' open tickets')]));
      $('wBlokken').innerHTML = kaarten.join('') || '<p class="stil">Er is nog niets om te tonen.</p>';

      $('wWaarschuwingen').innerHTML = (b.waarschuwingen || []).map(function (x) {
        return K.rij('<span class="tag laat">' + K.esc(x.soort) + '</span> ' + K.esc(x.tekst), '');
      }).join('') || '<p class="stil">Er vraagt niets om aandacht.</p>';

      $('wNiet').innerHTML = (d.nietGemeten || []).map(function (x) {
        return K.rij('<b>' + K.esc(x.blok) + '</b>', K.esc(x.reden));
      }).join('') || '<p class="stil">Alles wat dit scherm belooft, heeft een bron.</p>';

      $('wActies').innerHTML = (d.snelleActies || []).map(function (a) {
        return '<button class="knop" type="button" data-start-pad="' + K.esc(a.pad) + '">' + K.esc(a.naam) + '</button>';
      }).join(' ') || '<span class="stil">Geen acties: u heeft leesrechten.</span>';
      ['wActies', 'wBlokken'].forEach(function (id) { $(id).querySelectorAll('[data-start-pad]').forEach(function (knop) {
        knop.addEventListener('click', function () {
          if (!actueel()) return;
          if (window.RTGWerkStartActies) window.RTGWerkStartActies.open(knop.getAttribute('data-start-pad'));
        });
      }); });
    }).catch(function () {
      if (actueel()) K.meld('Het startscherm kon niet worden geladen. Probeer het opnieuw.');
    });
  }

  function kaart(titel, onder, regels, pad) {
    return '<div class="kaart"><div class="kop">' + K.esc(titel) + '</div>' +
      '<p><b>' + K.esc(onder) + '</b></p>' +
      (regels && regels.length ? '<div class="stil">' + regels.join('<br>') + '</div>' : '') +
      (pad ? '<button class="knop" type="button" data-start-pad="/api/bedrijf' + K.esc(pad) + '">Bekijk ' + K.esc(titel.toLowerCase()) + '</button>' : '') + '</div>';
  }

  function beeld(actueel) {
    K.api('/beeld', {}).then(function (r) {
      if (!actueel()) return;
      var d = r.body || {};
      if (d.error) { $('wBeeld').innerHTML = '<p class="stil">' + K.esc(d.error) + '</p>'; return; }
      var uit = [];
      var toon = { mensen: 'Mensen', projecten: 'Projecten', verkoop: 'Verkoop', service: 'Service',
        bouw: 'Bouw', recht: 'Contracten', governance: 'Besluiten', it: 'IT' };
      Object.keys(toon).forEach(function (k) {
        if (!d[k]) return;
        uit.push(K.rij('<b>' + toon[k] + '</b>', Object.keys(d[k]).filter(function (x) { return typeof d[k][x] === 'number'; })
          .map(function (x) { return x + ' ' + d[k][x]; }).join(' · ')));
      });
      uit = uit.concat((d.nietGemeten || []).map(function (x) {
        return K.rij('<b>' + K.esc(x.blok) + '</b> <span class="tag">niet gemeten</span>', K.esc(x.reden));
      }));
      $('wBeeld').innerHTML = uit.join('');
      $('wBeeldLet').textContent = d.let || '';
    }).catch(function () {
      if (actueel()) $('wBeeld').textContent = 'Het directiebeeld kon niet worden geladen. Probeer het opnieuw.';
    });
  }

  window.RTGWerkStart = { laad: function () {
    // De accountbrug kan deze identiteit zojuist bevestigd hebben. Alleen een
    // verversing binnen dezelfde sessie bewaart haar; sessiewisseling wist alles.
    wis(true);
    var ronde = laadronde, sessie = K.sessieVersie();
    function actueel() { return ronde === laadronde && sessie === K.sessieVersie(); }
    start(actueel); beeld(actueel);
    [window.RTGWerkMijn, window.RTGWerkConcern].forEach(function (x) { if (x) x.laad(actueel); });
  } };
})();
