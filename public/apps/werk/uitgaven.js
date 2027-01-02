/* RTG Werk OS (scherm): de module Uitgaven.

   Een eigen bestand en geen extra tak in ./modules.js en ./acties.js, want die
   zitten allebei tegen de bestandsgrens. Hij haakt in op DEZELFDE twee lijsten
   (RTGWerkModules.MODULES en RTGWerkActies.HANDELINGEN), zodat de keuzelijst,
   de meldingen en de knoppen precies zo werken als bij contracten en besluiten
   -- geen tweede manier om een handeling te doen.

   Wat de server weigert, staat hier gewoon als melding: de indiener die zelf
   wil goedkeuren, een bedrag boven de tekengrens, een betaling via RTG Rekening
   met een opdracht van iemand anders. Die zinnen zijn het halve product.

   De betaalwijze staat bovenaan de tweede lijst, MET de reden als RTG de weg
   via RTG Rekening heeft uitgezet: een werkruimte die "rekening" koos en toch buiten
   RTG moet betalen, hoort dat te lezen voordat ze een opdrachtnummer zoekt.

   EEN KEUZELIJST BEGINT BIJ WAT ER NU GELDT. Hij begon altijd bij zijn eerste
   keuze, en wie dan op de knop drukte zonder te kiezen, zette de betaalwijze of
   het meelezen van de zaak ongemerkt terug. */
(function () {
  'use strict';
  var K = window.RTGWerk;
  var M = window.RTGWerkModules;
  var A = window.RTGWerkActies;
  if (!K || !M || !A) return;
  function $(id) { return document.getElementById(id); }
  var esc = K.esc;

  /* De keuzelijst van een handeling op zijn huidige stand zetten, tenzij de mens hem al aanraakte
     voordat het antwoord er was. */
  function begin(pad, naam, waarde, keuzes) {
    var nr = A.HANDELINGEN.uitgaven.findIndex(function (h) { return h[1] === pad; });
    var el = $('a_h' + nr + '_' + naam);
    if (!el || el.dataset.zelf) return;
    (keuzes || []).forEach(function (k) { el.append(new Option(k.naam, k.id)); });
    el.value = waarde || '';
  }

  function laad() {
    $('mActie').onchange = function (e) { e.target.dataset.zelf = '1'; };
    window.RTGWerkModuleContext.api('/uitgaven', {}).then(function (r) {
      if (r.body.error) { K.meld(r.body.error); return K.lijst($('mLijst'), [], 'Geen toegang tot uitgaven.'); }
      K.lijst($('mLijst'), (r.body.uitgaven || []).map(function (u) {
        var tag = u.stand === 'betaald' ? ' aan' : u.stand === 'goedgekeurd' ? '' : ' laat';
        return '<div class="kaart">' + K.rij('<b>' + esc(u.omschrijving) + '</b> <span class="stil">' + esc(u.begunstigde) + '</span> ' +
          '<span class="tag' + tag + '">' + esc(u.stand) + '</span>',
          '&euro; ' + esc(u.bedrag) + ' · id ' + esc(u.id) + ' · ingediend door ' + esc(u.door) +
          (u.ontbreekt && u.ontbreekt.length && !u.betaald ? ' · nodig: ' + u.ontbreekt.map(esc).join(', ') : '') +
          (u.betaald ? ' · betaald (' + esc(u.betaald.via || 'extern') + ', ' + esc(u.betaald.kenmerk) + ')' : '') +
          (u.bank ? ' · ' + esc(u.bank.uitleg) : '') +
          ((u.eerdereBetalingen || []).length ? ' · eerder teruggekomen: ' + u.eerdereBetalingen.map(function (b) { return esc(b.kenmerk); }).join(', ') : '') +
          (u.betaalGestart && !u.betaald ? ' · betaling vanaf de entiteit gestart; kies &ldquo;Betalen vanaf de entiteit&rdquo; om te lezen of zij is uitgevoerd' : '')) +
          ((!u.factuur || (!u.iban && !u.contractId)) ? '<p>Factuurnummer of rekening- en contractverwijzing ontbreekt: geen controle op dubbele factuurnummers mogelijk.</p>' : '') +
          window.RTGUitgaveBeoordeling.rij(u) + '</div>';
      }), 'Nog geen uitgaven.');
      window.RTGUitgaveBeoordeling.bind($('mLijst'));
      var bw = r.body.betaalwijze || {}, ent = r.body.entiteit || {}, leest = r.body.zaakLeest || {};
      begin('/werkruimte/betaalwijze', 'wijze', bw.gekozen || bw.wijze);
      begin('/werkruimte/tekenwijze', 'wijze', (r.body.tekenwijze || {}).wijze);
      begin('/werkruimte/entiteit', 'entiteitId', ent.huidig, ent.keuzes);
      begin('/werkruimte/zaakafdelingen', 'stand', leest.stand === 'aan' ? 'aan' : 'uit');
      K.lijst($('mExtra'), [K.rij('<b>Betaalwijze</b> <span class="tag">' + esc(bw.wijze || 'extern') + '</span>',
        bw.wijze === 'entiteit'
          ? 'Een ander dan de indiener drukt op Betalen; het geld gaat van de RTG-rekening van de entiteit' + (bw.iban ? ' (' + esc(bw.iban) + ')' : '') + '.'
          : bw.wijze === 'rekening'
          ? 'Een ander dan de indiener maakt de SEPA-overboeking vanaf zijn eigen RTG-rekening en geeft het opdrachtnummer op.'
          : (bw.reden ? esc(bw.reden) : 'Buiten RTG betalen, en een ander dan de indiener noteert het kenmerk.')),
        /* Samen tekenen: hoe het bestuur uit de concerngraaf meetelt (server/bedrijf/samentekenen.js). */
        K.rij('<b>Tekenwijze</b> <span class="tag">' + esc((r.body.tekenwijze || {}).wijze || 'versmallen') + '</span>',
          esc((r.body.tekenwijze || {}).uitleg || '')),
        /* De entiteit uit Concern waar deze werkruimte aan hangt (server/bedrijf/tekengrens.js). */
        K.rij('<b>Entiteit</b> <span class="tag">' + esc(ent.naam || (ent.gekoppeld ? 'van een ander' : 'niet gekoppeld')) + '</span>',
          esc(ent.uitleg || '') + ' <a href="/apps/concern.html">Naar Concern</a>'),
        /* Of de afdelingen van de zaak meelezen (server/bedrijf/zaakafdelingen.js). */
        K.rij('<b>Zaak leest mee</b> <span class="tag">' + esc(leest.stand || 'uit') + '</span>', esc(leest.uitleg || ''))], '');
      $('mLet').textContent = r.body.let || '';
    });
  }

  M.MODULES.uitgaven = { titel: 'Uitgaven', laad: laad };
  A.HANDELINGEN.uitgaven = [
    ['Uitgave indienen', '/uitgave/maak', [['omschrijving', 'Omschrijving', 'tekst'], ['begunstigde', 'Begunstigde', 'tekst', '10rem'],
      ['bedrag', 'Bedrag in euro', 'getal', '8rem'], ['iban', 'IBAN begunstigde', 'tekst', '12rem'], ['factuur', 'Factuurnummer', 'tekst', '8rem']]],
    ['Goedkeuren', '/keur', [['soort', 'soort', 'vast:uitgave'], ['id', 'Uitgave-id', 'tekst', '9rem'],
      ['recht', 'Namens', 'keuze:geld.goedkeuren,recht,besluit', '10rem']]],
    ['Betaald noteren', '/uitgave/betaald', [['id', 'Uitgave-id', 'tekst', '9rem'], ['kenmerk', 'Kenmerk (buiten RTG)', 'tekst', '10rem'],
      ['opdrachtId', 'SEPA-opdracht (via RTG Rekening)', 'tekst', '11rem']]],
    ['Betalen vanaf de entiteit', '/uitgave/betaal', [['id', 'Uitgave-id', 'tekst', '9rem']]],
    ['Betaalwijze kiezen', '/werkruimte/betaalwijze', [['wijze', 'Betaalwijze', 'keuze:extern,rekening,entiteit', '9rem']]],
    ['Tekenwijze kiezen', '/werkruimte/tekenwijze', [['wijze', 'Tekenwijze', 'keuze:versmallen,bestuur,drempel', '10rem'],
      ['drempel', 'Drempel in euro (bij drempel)', 'getal', '12rem']]],
    ['Koppel aan entiteit', '/werkruimte/entiteit', [['entiteitId', 'Kies uw entiteit', 'keuze:', '14rem']]],
    ['Tekengrens van een lid', '/lid/tekengrens', [['lidId', 'Lid-id', 'tekst', '9rem'], ['bedrag', 'Grens in euro (leeg = geen)', 'getal', '11rem']]],
    ['Zaak laten meelezen', '/werkruimte/zaakafdelingen', [['stand', 'Tickets, offertes en projecten', 'keuze:uit,aan', '9rem']]],
    ['Maak los van de entiteit', '/werkruimte/entiteit', [['entiteitId', '', 'vast:']]],
    ['Heropenen na een teruggekomen betaling', '/uitgave/heropen', [['id', 'Uitgave-id', 'tekst', '9rem']]]
  ];
})();
