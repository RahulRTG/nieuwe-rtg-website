/* RTG Agenda, het afspraak-paneel: een afspraak maken of bewerken, een
   uitnodiging beantwoorden, deelnemers uitnodigen op codenaam. Een
   boeking uit het ecosysteem opent hier ook, maar dan alleen-lezen: de
   agenda leest RTG, hij herschrijft RTG niet.

   Levert window.RTGAgendaPaneel. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var beurt = 0;
  function actueel(g) { return !!open && beurt === g; }
  var open = null; // de afspraak die nu in het paneel staat

  function maak(api, meld, herlaad) {
    function zetVelden(aan) {
      ['afTitel', 'afDatum', 'afPlek', 'afTijd', 'afEind', 'afHerhaal', 'afHerhaalTot', 'afHerinner', 'afNotitie']
        .forEach(function (id) { $('#' + id).disabled = !aan; });
      $('#afBewaar').style.display = aan ? '' : 'none';
    }

    function toon(item) {
      var transition = window.RTGHeritageTransition;
      if (transition) return transition.run(document.activeElement, '#afScrim .paneel', function () { renderToon(item); });
      renderToon(item);
    }
    function renderToon(item) {
      beurt += 1; open = item || {};
      $('#afCode').value = '';
      $('#afBewaar').disabled = false;
      $('#afBewaar').removeAttribute('aria-busy');
      var eco = open.bron === 'boeking';
      window.RTGAgendaContext.zet(eco ? null : open);
      var uitnodiging = !!open.van && !eco;
      $('#afBewaar').setAttribute('data-rtg-action-state', 'idle');
      bronbediening();
      $('#afTitel').value = open.titel || '';
      $('#afDatum').value = open.datum || '';
      $('#afPlek').value = open.plek || '';
      $('#afTijd').value = open.tijd || '';
      $('#afEind').value = open.eind || '';
      $('#afHerhaal').value = open.herhaal || 'geen';
      $('#afHerhaalTot').value = open.herhaalTot || '';
      $('#afHerinner').value = open.herinner == null ? '' : String(open.herinner);
      $('#afNotitie').value = open.notitie || '';
      // een uitnodiging bewerkt u niet: u zegt ja of nee, en de organisator
      // houdt de afspraak zelf bij
      $('#uitnodigingBlok').hidden = !uitnodiging;
      if (uitnodiging) $('#uitnodigingTekst').textContent = 'Uitnodiging van ' + open.van +
        (open.status === 'ja' ? ' · u zei: ik kom.' : open.status === 'nee' ? ' · u zei: ik kom niet.' : ' · nog niet beantwoord.');
      zetVelden(!eco && !uitnodiging);
      tekenDeelnemers();
      $('#afScrim').classList.add('open');
      if (!eco && !uitnodiging) $('#afTitel').focus();
    }
    function bronbediening() {
      var eco = open.bron === 'boeking', uitnodiging = !!open.van && !eco;
      window.RTGDailyFields.set($('#afKop'), eco ? 'readOnlyAppointment' : open.id ? 'appointment' : 'newAppointmentHeading');
      $('#afWeg').hidden = !(open.id && !eco);
      $('#deelBlok').hidden = !(open.id && !eco && !uitnodiging);
      // Meet blijft bij de organisator en diens eigen uitnodigingskopie.
      $('#afMeet').hidden = !(open.id && !eco);
    }
    function dicht() { beurt += 1; $('#afScrim').classList.remove('open'); open = null; window.RTGAgendaContext.zet(null); }
    window.RTGSideSheet.attach($('#afScrim'), dicht);
    function tekenDeelnemers() {
      var d = (open && open.deelnemers) || [];
      $('#afDeelnemers').innerHTML = d.length ? d.map(function (x) {
        var st = x.status === 'ja' ? 'komt' : x.status === 'nee' ? 'komt niet' : 'nog geen antwoord';
        return '<div class="deeln ds-dag-deeln"><span>' + esc(x.codenaam) + '</span><span class="st' +
          (x.status === 'ja' ? ' ja' : '') + ' ds-dag-st">' + st + '</span></div>';
      }).join('') : '<p class="stil ds-dag-stil ds-dag-marge">Nog niemand uitgenodigd. De ander ziet alleen uw codenaam.</p>';
    }

    $('#afDicht').addEventListener('click', dicht);
    $('#afBewaar').addEventListener('click', function () {
      if (this.disabled) return;
      if (!$('#afTitel').reportValidity() || !$('#afDatum').reportValidity()) return;
      var knop = this, g = beurt;
      function invoer() { return JSON.stringify(Array.from($('#afVelden').querySelectorAll('input,select,textarea')).map(function(el){return el.value;})); }
      var ingestuurd = invoer();
      knop.disabled = true; knop.setAttribute('aria-busy', 'true');
      knop.setAttribute('data-rtg-action-state', 'pending');
      var b = { id: open && open.id, revisie: open && open.id ? open.revisie || 0 : undefined, titel: $('#afTitel').value, datum: $('#afDatum').value,
        tijd: $('#afTijd').value || null, eind: $('#afEind').value || null, plek: $('#afPlek').value,
        notitie: $('#afNotitie').value, herhaal: $('#afHerhaal').value,
        herhaalTot: $('#afHerhaalTot').value || null,
        herinner: $('#afHerinner').value === '' ? null : +$('#afHerinner').value };
      api('bewaar', b).then(function (r) {
        if (!actueel(g)) return;
        if (r.status !== 200 || r.body.error || r.body.ok !== true || !r.body.id) {
          knop.setAttribute('data-rtg-action-state', 'error'); return meld(r.body.error || 'Geen bevestiging ontvangen.');
        }
        if (invoer() !== ingestuurd) {
          open.id = r.body.id; open.revisie = r.body.revisie; knop.setAttribute('data-rtg-action-state', 'idle');
          bronbediening(); window.RTGAgendaContext.zet({ id: open.id, titel: b.titel });
          meld('Bewaard. Uw nieuwe wijzigingen staan nog open.'); herlaad(); return;
        }
        knop.setAttribute('data-rtg-action-state', 'success');
        meld('Bewaard.'); dicht(); herlaad();
      }).finally(function () {
        if (actueel(g)) { knop.disabled = false; knop.removeAttribute('aria-busy'); }
      });
    });
    $('#afWeg').addEventListener('click', function () {
      if (!open || !open.id) return;
      if (!confirm(open.van ? 'Deze uitnodiging weghalen? De organisator ziet dan: komt niet.'
        : 'Deze afspraak verwijderen?' + ((open.deelnemers || []).length ? ' De genodigden zien hem vervallen.' : ''))) return;
      var g = beurt;
      api('verwijder', { id: open.id }).then(function (r) {
        if (!actueel(g)) return;
        if (r.status !== 200 || r.body.error || r.body.ok !== true) return meld(r.body.error || 'Verwijderen niet bevestigd.');
        meld('Verwijderd.'); dicht(); herlaad();
      });
    });
    $('#afNodig').addEventListener('click', function () {
      var code = $('#afCode').value.trim();
      if (!code || !open || !open.id) return;
      var g = beurt;
      api('uitnodig', { id: open.id, codenaam: code }).then(function (r) {
        if (!actueel(g)) return;
        if (r.status !== 200 || r.body.error || r.body.ok !== true) return meld(r.body.error || 'Uitnodigen niet bevestigd.');
        if ($('#afCode').value.trim() === code) $('#afCode').value = '';
        open.deelnemers = r.body.deelnemers || [];
        tekenDeelnemers();
        meld('Uitgenodigd; de ander krijgt een seintje.');
      });
    });
    var antwoord = function (ja) {
      return function () {
        if (!open || !open.id) return;
        var g = beurt;
        api('antwoord', { id: open.id, ja: ja }).then(function (r) {
          if (!actueel(g)) return;
          if (r.status !== 200 || r.body.error || r.body.ok !== true) return meld(r.body.error || 'Antwoord niet bevestigd.');
          meld(ja ? 'Doorgegeven: u komt.' : 'Doorgegeven: u komt niet.');
          dicht(); herlaad();
        });
      };
    };
    $('#afJa').addEventListener('click', antwoord(true));
    $('#afNee').addEventListener('click', antwoord(false));
    $('#afMeet').addEventListener('click', function () {
      if (!open || !open.id) return;
      // dezelfde afspraak geeft altijd dezelfde kamer; de uitnodiging is de sleutel
      var agendaId = open.bronId || open.id, g = beurt;
      fetch('/api/meet/maak', { method: 'POST',
        headers: { 'Content-Type': 'application/json',
          Authorization: 'Bearer ' + (localStorage.getItem('rtg_member_token') || '') },
        body: JSON.stringify({ agendaId: agendaId }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!actueel(g)) return;
          if (d.error || !d.id) return meld(d.error || 'Vergaderruimte niet bevestigd.');
          /* De agenda-uitnodiging geeft al toegang. Alleen de niet-geheime
             kamer-id reist in de URL; de eenmalige deelcode nooit. */
          location.href = '/apps/meet.html#kamer=' + encodeURIComponent(d.id);
        }).catch(function () { if (actueel(g)) meld('De vergaderruimte is nu even niet te openen.'); });
    });

    return { toon: toon, dicht: dicht, huidig: function () { return open; }, beurt: function () { return beurt; } };
  }

  window.RTGAgendaPaneel = { maak: maak };
})();
