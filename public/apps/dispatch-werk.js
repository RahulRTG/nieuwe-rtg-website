/* RTG Dispatch, de tweede helft: AFZEGGEN, HET GELD VAN EEN RIT, EN DE FACTUUR AAN
   EEN BEDRIJF. Het bord zelf staat in dispatch-voorzijde.js; dat geeft zijn
   gereedschap mee. Wat er mag beslist de server
   (server/routes/mobiliteit/ritgeld.js); dit scherm toont zijn antwoord. */
(function (w) {
  'use strict';
  var STOPBAAR = ['aangevraagd', 'geprijsd', 'aangeboden', 'geaccepteerd', 'onderweg', 'aangekomen', 'vervangend-voertuig'];
  w.RTGDispatchWerk = function (c) {
    var maak = c.maak, api = c.api;
    var knop = function (tekst, stil) { var k = maak('button', 'ds-knop ds-knop--klein ' + (stil ? 'ds-knop--stil' : 'ds-knop--primair'), tekst); k.type = 'button'; return k; };
    async function doe(k, belofte, klaar) {
      k.disabled = true;
      var r = await belofte();
      if (r.body.error) { k.disabled = false; c.zeg(r.body.error); return; }
      c.zeg(klaar(r.body)); c.ververs();
    }
    /* Een handeling met een reden die de reiziger leest. Zolang het veld open staat,
       ververst het bord niet onder de vingers vandaan (data-bezig). */
    function metReden(titel, vraag, pad, ref, klaar) {
      var li = maak('li', 'ds-paneel'), open = knop(titel, true); li.appendChild(open);
      open.addEventListener('click', function () {
        c.leeg(li); li.dataset.bezig = 'ja';
        var l = maak('label', 'ds-veldlabel', vraag), i = maak('input', 'ds-invoer'); i.type = 'text'; i.maxLength = 200; l.appendChild(i); li.appendChild(l);
        var rij = maak('div', 'ds-chips'), ja = knop(titel), nee = knop('Terug', true); rij.appendChild(ja); rij.appendChild(nee); li.appendChild(rij); i.focus();
        nee.addEventListener('click', function () { delete li.dataset.bezig; c.ververs(); });
        ja.addEventListener('click', function () {
          if (!i.value.trim()) return c.zeg('Schrijf eerst op waarom.');
          doe(ja, function () { return api(pad, { ref: ref, reden: i.value.trim() }); }, function (b) { delete li.dataset.bezig; return klaar(b); });
        });
      });
      return li;
    }
    /* Alleen een rit die al bij deze zaak staat; een vrije rit neemt u gewoon niet aan. */
    function zegAf(lijst, o, zaakCode) {
      if (o.vervoerder !== zaakCode || (o.betaling || {}).viaRitten || STOPBAAR.indexOf(o.status) < 0) return;
      lijst.appendChild(metReden('Zeg deze rit af', 'Waarom? De reiziger leest dit.', 'zegaf', o.ref, function () { return 'Afgezegd. De reiziger heeft bericht.'; }));
    }
    function geld(rijen) {
      var lijst = c.$('#lijstGeld'); c.leeg(lijst);
      if (!rijen.length) c.stil(lijst, 'Alle ritten zijn afgerekend.');
      rijen.forEach(function (o) {
        var b = o.betaling || {}, rechts = maak('span', 'ds-lijst__tijd', c.eur(o.prijs));
        var d = c.rij('rit', o.van.label + ' → ' + o.naar.label, o.ref + ' · ' + (b.weg === 'rtg-pay' ? 'betaald met RTG Pay'
          : b.viaRitten ? 'betaling bij Ritten in uw zaak-app' : o.status === 'no-show' ? 'reiziger kwam niet' : 'nog niet betaald'), rechts);
        d.dataset.geld = o.ref; lijst.appendChild(d);
        if (b.weg === 'rtg-pay') lijst.appendChild(metReden('Geef het geld terug', 'Waarom? De reiziger leest dit.', 'terugbetaal', o.ref,
          function (x) { return c.eur(x.centen) + ' is terugbetaald.'; }));
        else if (!b.viaRitten) {
          var li = maak('li', 'ds-paneel'), k = knop(o.status === 'no-show' ? 'Sluit deze rit' : 'Betaald buiten RTG (contant of pin)', true);
          k.addEventListener('click', function () {
            doe(k, function () { return c.api('/api/staff/mob/status', { ref: o.ref, status: 'afgerekend' }); }, function () { return 'Vastgelegd. De reiziger heeft bericht.'; });
          });
          li.appendChild(k); lijst.appendChild(li);
        }
      });
    }
    /* Ritten op rekening van een bedrijf. Alleen de leiding factureert; voor een ander
       blijft het paneel dicht. */
    async function rekening() {
      var r = await api('rekening'), vak = c.$('#vakRekening');
      vak.hidden = r.status !== 200; if (vak.hidden) return;
      var lijst = c.$('#lijstRekening'); c.leeg(lijst);
      if (!r.body.open.length) c.stil(lijst, 'Geen ritten die u nog moet factureren.');
      r.body.open.forEach(function (o) {
        var k = knop('Maak factuur');
        k.addEventListener('click', function () {
          doe(k, function () { return api('rekening/factuur', { organisatie: o.organisatie, maand: o.maand }); },
            function (b) { return 'Factuur ' + b.factuur.nummer + ' is gemaakt en staat bij ' + o.naam + '.'; });
        });
        var d = c.rij('papier', o.naam, o.maand + ' · ' + o.aantal + (o.aantal === 1 ? ' rit' : ' ritten') + ' · ' + c.eur(o.centen), k);
        d.dataset.rekening = o.organisatie; lijst.appendChild(d);
      });
    }
    return { zegAf: zegAf, geld: geld, rekening: rekening, kosten: w.RTGDispatchKosten({ c: c, knop: knop, doe: doe, metReden: metReden }) };
  };
})(window);
