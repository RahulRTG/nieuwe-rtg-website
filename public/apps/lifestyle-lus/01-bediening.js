/* Bediening en herlezing van dezelfde Conciergezaak, met behoud van vervolgtekst.
   Rauw vervolg van de weergave binnen de bestaande gesloten bundelscope. */
    var id = d.id;
    function actueel() { return el.isConnected && TOKEN === localStorage.getItem('rtg_member_token'); }
    async function wijzig(pad, body, klaar) {
      if (!actueel() || el._lusBezig || el._lusOnbeschikbaar) return;
      el._lusBezig = true;
      el.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      try {
        var r = await api('/api/member/bureau/lus/' + pad, body);
        if (!actueel()) return;
        if (!r || r.ok !== true) throw new Error('Geen bevestiging ontvangen. Controleer de zaak voordat u opnieuw verstuurt.');
        klaar(r);
        await open(id, true);
      } catch (e) { if (actueel()) meld(e.message); }
      finally {
        el._lusBezig = false;
        if (actueel() && !el._lusOnbeschikbaar) el.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
      }
    }
    var beslis = function (akkoord) { return function () {
      return wijzig('beslis', { id: id, akkoord: akkoord }, function (r) {
        meld(r.vastgezet ? 'Vastgezet. Wij regelen de rest.' : 'Genoteerd. Wij zoeken verder.');
      });
    }; };
    var ja = el.querySelector('.js-lus-ja'), nee = el.querySelector('.js-lus-nee');
    if (ja) ja.onclick = beslis(true);
    if (nee) nee.onclick = beslis(false);
    el.querySelector('.js-lus-verr').onclick = function () {
      return wijzig('verrassing', { id: id, aan: this.dataset.aan === '1' }, function () {});
    };
    el.querySelector('.js-lus-stuur').onclick = function () {
      var veld = el.querySelector('.js-lus-tekst'), invoer = veld.value, t = invoer.trim();
      if (!t) return meld('Wat wilt u ons laten weten?');
      return wijzig('toelichting', { id: id, tekst: t }, function () {
        if (veld.value === invoer) veld.value = '';
        meld('Ontvangen. U hoeft het niet nog eens te vertellen.');
      });
    };
  }

  async function open(id, naSchrijven) {
    var el = document.querySelector('.lus-detail[data-lus="' + CSS.escape(id) + '"]');
    if (!el || (el._lusBezig && !naSchrijven) || TOKEN !== localStorage.getItem('rtg_member_token')) return;
    var beurt = el._lusLezing = (el._lusLezing || 0) + 1;
    function actueel() { return el.isConnected && beurt === el._lusLezing && TOKEN === localStorage.getItem('rtg_member_token'); }
    try {
      var bron = await api('/api/member/bureau/lus/zaak', { id: id });
      if (!actueel()) return;
      if (!bron || bron.ok === false || bron.error || bron.id !== id || !bron.bericht) throw new Error('Deze zaak is nu niet beschikbaar.');
      var veld = el.querySelector('.js-lus-tekst'), invoer = veld ? veld.value : '';
      el._lusOnbeschikbaar = false;
      tekenDetail(el, bron);
      el.querySelector('.js-lus-tekst').value = invoer;
      if (el._lusBezig) el.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    } catch (e) {
      if (!actueel()) return;
      el._lusOnbeschikbaar = true;
      el.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      // Bij een mislukte herlezing blijft onbewaarde tekst staan.
      if (el.querySelector('.js-lus-tekst')) meld(e.message);
      else el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>';
    }
  }

  function bind(herlaad) {
    var k = document.getElementById('lusVraag');
    if (k) k.onclick = async function () {
      var zin = document.getElementById('lusZin').value.trim();
      if (!zin) return meld('Vertel ons in een zin wat u wilt.');
      var body = { zin: zin, sleutel: sleutel, speelruimteMin: Number(document.getElementById('lusRuimte').value) || 0 };
      var g = document.getElementById('lusGrens').value;
      if (g !== '' && Number(g) >= 0) body.grensCenten = Math.round(Number(g) * 100);
      if (document.getElementById('lusVerrassing').checked) body.verrassing = true; // nooit false meesturen: zie regel 2
      this.disabled = true;
      try {
        var r = await api('/api/member/bureau/lus/intake', body);
        vragen[r.zaak.id] = r.vragen || [];
        nieuweSleutel();
        meld(r.herhaald ? 'Dit hadden wij al van u ontvangen.' : 'Ontvangen. Wij gaan ermee aan de slag.');
        await herlaad();
        open(r.zaak.id);
      } catch (e) { meld(e.message); this.disabled = false; }
    };
    document.querySelectorAll('.js-lus').forEach(function (b) {
      b.onclick = function () { open(b.dataset.id); };
    });
  }

  window.RTGLusLid = { intakeKaart: intakeKaart, regel: regel, bind: bind, open: open };
})();
