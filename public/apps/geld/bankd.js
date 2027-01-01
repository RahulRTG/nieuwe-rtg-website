/* Stand -- Bank, deel 4: BEHEER van wat er loopt. Passen bevriezen, een
   daglimiet zetten en opzeggen, en vaste betalingen klaarzetten en stoppen.

   De motor kon dit al (server/kern/bank/passen.js en incasso.js), maar het
   scherm gaf alleen passen UIT: wie zijn pas kwijt was, kon hem hier niet
   bevriezen. Deze laag rekent en beslist niets; elke knop is een route.

   Hoort bij bank.js, bankb.js en bankc.js en praat via w.RTGGeldDeel.bank.
   bankc.js roept B.beheer aan na het tekenen van het paneel. */
(function (w, d) {
  'use strict';
  var B = (w.RTGGeldDeel = w.RTGGeldDeel || {}).bank;
  var $ = function (s) { return d.querySelector(s); };
  var PER = { week: 'week', maand: 'maand' };

  B.beheerHtml = function () {
    return '<h2>Mijn passen</h2><div class="kaart" id="bkPassen"><p class="stil">Laden…</p></div>' +
      '<h2>Vaste betalingen</h2><div class="kaart"><div id="bkReeks"><p class="stil">Laden…</p></div>' +
      '<div class="bk-rij bk-reeksinvoer">' +
        '<span><label class="lbl" for="bkRvan">Van</label>' + B.rekSelect('bkRvan') + '</span>' +
        '<span><label class="lbl" for="bkRnaar">Naar (IBAN van een RTG Rekening)</label>' +
          '<input id="bkRnaar" autocomplete="off" autocapitalize="characters" spellcheck="false"></span>' +
        '<span><label class="lbl" for="bkRbed">Bedrag (€)</label><input id="bkRbed" inputmode="decimal" autocomplete="off"></span>' +
        '<span><label class="lbl" for="bkRper">Hoe vaak</label><select id="bkRper">' +
          '<option value="maand">Elke maand</option><option value="week">Elke week</option></select></span>' +
        '<span><label class="lbl" for="bkRoms">Omschrijving</label><input id="bkRoms" maxlength="120" autocomplete="off"></span>' +
        '<button class="knop hoofd" id="bkRzet">Zet klaar</button></div>' +
      '<p class="stil bk-reeksuitleg">De eerste betaling gaat pas na een hele week of maand.</p></div>';
  };

  function pasRij(p) {
    var G = w.Geld, id = G.esc(p.id);
    return '<div class="bk-hrow"><div><span>' + G.esc(p.soortLabel) + ' ' + G.esc(p.nummer) + '</span>' +
      '<div class="bk-sub">' + (p.bevroren ? 'Bevroren · er kan niets mee betaald worden' :
        'Daglimiet ' + (p.dagLimietCenten > 0 ? G.euro(p.dagLimietCenten) : 'staat uit')) + ' · ' + G.esc(p.iban) + '</div>' +
      '<div class="bk-rij">' +
        '<button class="knop bk-mini" data-pas="bevries" data-id="' + id + '" data-aan="' + (p.bevroren ? '' : '1') + '">' +
          (p.bevroren ? 'Ontdooien' : 'Bevriezen') + '</button>' +
        '<button class="knop bk-mini" data-pas="limiet" data-id="' + id + '">Daglimiet</button>' +
        '<button class="knop bk-mini" data-pas="sluit" data-id="' + id + '" data-nr="' + G.esc(p.laatste4) + '">Opzeggen</button>' +
      '</div></div></div>';
  }

  function reeksRij(t) {
    var G = w.Geld;
    var volgende = new Date(t.volgendeAt).toLocaleDateString(d.documentElement.lang || undefined, { day: 'numeric', month: 'long' });
    return '<div class="bk-hrow"><div><span>' + G.esc(t.oms) + '</span>' +
      '<div class="bk-sub">Naar ' + G.esc(t.naarIban) + ' · elke ' + (PER[t.interval] || G.esc(t.interval)) + ' · volgende op ' + volgende +
        (t.mislukt ? ' · ' + t.mislukt + ' keer mislukt; bij vijf keer stopt hij' : '') + '</div>' +
      '<div class="bk-rij"><button class="knop bk-mini" data-reeks="' + G.esc(t.id) + '">Stoppen</button></div></div>' +
      '<div class="bk-bed">' + G.euro(t.centen) + '</div></div>';
  }

  async function passen() {
    var r = await w.Geld.api('/api/bank/passen'), vak = $('#bkPassen');
    if (!vak) return;
    vak.innerHTML = r.passen.length ? r.passen.map(pasRij).join('')
      : '<p class="leeg">Nog geen passen. Vraag er een aan met de knop Pas bij een rekening.</p>';
  }
  async function reeks() {
    var r = await w.Geld.api('/api/bank/terugkerend'), vak = $('#bkReeks');
    if (!vak) return;
    var lopend = r.terugkerend.filter(function (t) { return t.actief; });
    vak.innerHTML = lopend.length ? lopend.map(reeksRij).join('') : '<p class="leeg">Er staan geen vaste betalingen klaar.</p>';
  }
  function haal(sel, f) {
    return f().catch(function (e) {
      var vak = $(sel);
      if (vak) vak.innerHTML = '<p class="stil">' + w.Geld.esc(e.message) + '</p>';
    });
  }

  async function pasDoe(b) {
    var G = w.Geld, id = b.dataset.id, wat = b.dataset.pas;
    if (wat === 'bevries') {
      await G.api('/api/bank/pas/bevries', { id: id, aan: b.dataset.aan === '1' });
    } else if (wat === 'limiet') {
      var s = prompt('Hoeveel mag er per dag met deze pas betaald worden? (euro, 0 = geen limiet)');
      if (s == null) return;
      var c = G.naarCenten(s);
      if (c == null) return G.melding('Dat bedrag kan ik niet lezen.');
      await G.api('/api/bank/pas/limiet', { id: id, euro: c / 100 });
    } else {
      if (!confirm('Pas die eindigt op ' + b.dataset.nr + ' opzeggen? Dat is niet terug te draaien; bevriezen wel.')) return;
      await G.api('/api/bank/pas/sluit', { id: id });
      G.melding('De pas is opgezegd.');
    }
    await passen();
  }

  function klik(vak, sel, doe) {
    vak.addEventListener('click', async function (e) {
      var b = e.target.closest(sel);
      if (!b || b.disabled) return;
      b.disabled = true;
      try { await doe(b); } catch (x) { w.Geld.melding(x.message); }
      b.disabled = false;
    });
  }

  B.beheer = function () {
    var G = w.Geld;
    haal('#bkPassen', passen);
    haal('#bkReeks', reeks);
    klik($('#bkPassen'), '[data-pas]', pasDoe);
    klik($('#bkReeks'), '[data-reeks]', async function (b) {
      if (!confirm('Deze vaste betaling stoppen?')) return;
      await G.api('/api/bank/terugkerend/stop', { id: b.dataset.reeks });
      await reeks();
    });
    $('#bkRzet').addEventListener('click', async function () {
      var c = G.naarCenten($('#bkRbed').value);
      if (!c) return G.melding('Vul een bedrag in.');
      var lijf = { vanIban: $('#bkRvan').value, naarIban: $('#bkRnaar').value.replace(/\s/g, '').toUpperCase(),
        centen: c, interval: $('#bkRper').value, oms: $('#bkRoms').value.trim() };
      if (lijf.naarIban === lijf.vanIban) return G.melding('Kies een andere rekening om naar te betalen.');
      lijf.idem = B.bedoeling('vast', [lijf.vanIban, lijf.naarIban, c, lijf.interval].join('|'));
      try {
        await G.api('/api/bank/terugkerend/zet', lijf);
        B.klaar('vast');
        $('#bkRbed').value = ''; $('#bkRoms').value = '';
        G.melding('Staat klaar.');
        await reeks();
      } catch (e) { B.klaar('vast', e); G.melding(e.message); }
    });
  };
})(window, document);
