/* Vervolg van basis-02: de hulplaag van de app-gids, plus de afsluiting van
   start() en van de omhulling. Geknipt omdat basis-02.js met 15,6 KB over de
   grens van keuringsregel 13 ging; de delen worden rauw aaneengeplakt op
   alfabet, dus dit bestand begint en eindigt midden in een scope. Zelfde vorm
   als de knip tussen basis-01, -01b en -01c.

   WAT HIER STAAT is de ledenkant van RTG Service: wat er klaarstaat om te
   bevestigen, welke zaken er lopen, iets melden, en de knop die er niet was --
   "ik wil een mens". Zie server/kern/service/mens.js voor waarom die knop een
   contract is en geen beleefdheid. */
    /* Servicehulp blijft bij de bestaande gids. Alleen een actuele leden-
       sessie mag eigen servicegegevens publiceren of een opdracht sturen. */
    function tok() { try { return localStorage.getItem('rtg_member_token'); } catch (e) { return null; } }
    function hulpActueel(blok) {
      return !!blok && blok.isConnected && sheet === blok._sheet && tok() === blok._token;
    }
    function hulpFout(blok, doel) {
      if (hulpActueel(blok)) doel.textContent = 'Niet gelukt. Probeer opnieuw.';
      else if (blok) blok.remove();
    }
    function svc(pad, lijf, blok) {
      var t = tok();
      if (!t || !hulpActueel(blok)) return Promise.reject(new Error('sessie gewijzigd'));
      return fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify(lijf || {}) }).then(function (r) {
        return r.json().then(function (d) {
          if (!hulpActueel(blok)) { blok.remove(); throw new Error('sessie gewijzigd'); }
          if (!r.ok || !d || d.error || d.ok === false || (/\/(bevestig|weiger|mens|open)$/.test(pad) && d.ok !== true)) throw new Error('service niet bevestigd');
          return d;
        });
      });
    }
    function el(soort, klasse, tekst) {
      var n = document.createElement(soort);
      if (klasse) n.className = klasse;
      if (tekst != null) n.textContent = tekst;
      return n;
    }
    function knop(klasse, tekst, doe) {
      var b = el('button', klasse, tekst);
      b.type = 'button';
      b.addEventListener('click', doe);
      return b;
    }
    function hulplaag(zaak) {
      if (!tok() || !sheet) return;
      var blok = el('div', 'bss-hulp');
      blok._token = tok(); blok._sheet = sheet; blok._zaak = zaak || '';
      blok.appendChild(el('b', null, 'Hulp nodig?'));
      sheet.appendChild(blok);
      Promise.all([
        svc('/api/service/bevestigingen', null, blok).catch(function () { return null; }),
        svc('/api/service/mijn', null, blok).catch(function () { return null; }),
        svc('/api/service/stand', null, blok).catch(function () { return null; }),
        svc('/api/service/bel/mijn', null, blok).catch(function () { return null; })
      ]).then(function (uit) { teken(blok, uit[0], uit[1], uit[2], uit[3]); })
        .catch(function () { blok.remove(); });
    }

    function teken(blok, verzoeken, mijn, stand, bel) {
      if (!hulpActueel(blok)) { blok.remove(); return; }

      /* DE PERSOONLIJKE STAND, en alleen als hij iets ZEGT. Raakt er geen
         storing aan uw zaken, dan staat er niets -- geen groen vinkje en geen
         "alles werkt". Dat laatste zou een bewering zijn over beschikbaarheid,
         en die wordt niet per lid gemeten; een geruststelling zonder meting is
         precies wat BESTUUR.md verbiedt. De server zegt hetzelfde in zijn
         `let`, dus dit scherm verzint er niets bij. */
      ((stand && stand.raakt) || []).forEach(function (r) {
        var w = el('div', 'bss-zaak');
        w.appendChild(el('i', null, 'Storing ' + r.incident));
        w.appendChild(el('p', null, r.zin));
        blok.appendChild(w);
      });
      /* HET VERZOEK OM EEN BEVESTIGING GAAT VOOR. Er zit een medewerker aan de
         telefoon te wachten; al het andere kan wachten. */
      ((verzoeken && verzoeken.verzoeken) || []).forEach(function (v) {
        var z = el('div', 'bss-zaak');
        /* WIE VRAAGT DIT. `v.machine` komt van de server en wordt daar afgeleid
           uit een voorvoegsel dat niemand zelf kan zetten. Zonder deze regel
           las een lid hier "ai:onderzoeker vraagt toegang" -- een technische
           sleutel waar een naam hoort te staan, en niets dat zegt dat er geen
           mens meekijkt. */
        z.appendChild(el('i', null, (v.machine ? 'Rahul AI' : v.mens) + ' vraagt toegang'));
        if (v.machine) z.appendChild(el('p', null, 'Dit is een machine, geen medewerker.'));
        z.appendChild(el('p', null, v.reden));
        z.appendChild(el('p', null, 'Opent: ' + v.capabilities.join(', ') + '. Zaak ' + v.zaak + '.'));
        var rij = el('div', 'bss-rij');
        rij.appendChild(knop('bss-ja', 'Bevestigen', function () {
          svc('/api/service/bevestig', { id: v.id }, blok).then(function () { z.textContent = 'Bevestigd.'; }).catch(function () { hulpFout(blok, z); });
        }));
        rij.appendChild(knop(null, 'Nee', function () {
          svc('/api/service/weiger', { id: v.id }, blok).then(function () { z.textContent = 'Geweigerd.'; }).catch(function () { hulpFout(blok, z); });
        }));
        z.appendChild(rij);
        // de terugvalcode bestaat pas als het lid erom vraagt (kern/service/bevestiging-code.js)
        var cr = el('p', null, 'Kunt u niet bevestigen? ');
        cr.appendChild(knop(null, 'Toon een code om voor te lezen', function () {
          svc('/api/service/bevestiging/toon', { id: v.id }, blok).then(function (d) {
            cr.textContent = d && d.code ? 'Lees deze code voor: ' + d.code + ' (' + v.minuten + ' minuten, een keer).'
              : ((d && d.error) || 'Er is nu geen code te krijgen.');
          }).catch(function () { hulpFout(blok, cr); });
        }));
        z.appendChild(cr);
        blok.appendChild(z);
      });

      var lopend = ((mijn && mijn.zaken) || []).filter(function (z) {
        return z.stand !== 'opgelost' && z.stand !== 'gesloten';
      });
      if (blok._zaak) {
        lopend = lopend.filter(function (z) { return z.id === blok._zaak; });
        if (!lopend.length) blok.appendChild(el('p', null, 'Deze zaak is niet meer beschikbaar in uw lopende zaken.'));
      }
      lopend.slice(0, 3).forEach(function (z) {
        var r = el('div', 'bss-zaak');
        r.appendChild(el('i', null, z.id + ' / ' + z.standNaam));
        r.appendChild(el('p', null, z.titel));
        blok.appendChild(r);
      });

      var rij = el('div', 'bss-rij');
      rij.appendChild(knop(null, lopend.length ? 'Nog iets melden' : 'Iets melden', function () { meldForm(blok); }));
      /* "IK WIL EEN MENS", en dit is de knop die er niet was. Een lid kon wel
         geholpen worden en niet zelf om een mens vragen; kern/service/mens.js
         legt uit waarom dat twee verschillende dingen waren. */
      if (lopend.length) {
        rij.appendChild(knop(null, 'Ik wil een mens', function () {
          svc('/api/service/mens', { id: lopend[0].id }, blok).then(function (d) {
            rij.replaceWith(el('p', null, (d && d.let) || 'Doorgezet.'));
          }).catch(function () { hulpFout(blok, rij); });
        }));
        /* MEEKIJKEN IS GEEN STILLE BEVOEGDHEID. De gebruiker opent zelf een
           zaakgebonden sessie en kiest daarna in de browser welk scherm wordt
           gedeeld. De sessie is beschikbaar naast schriftelijke hulp en hangt
           niet aan de betaalde belpas. */
        rij.appendChild(knop(null, 'Veilig scherm delen', function () {
          location.href = '/apps/service-bel.html?ondersteuning=1&zaak=' + encodeURIComponent(lopend[0].id);
        }));
      }
      /* DE BELKNOP, alleen waar hij bestaat (Lifestyle en Business: de ladder,
         geen weglating). Een mens vragen staat er al; dat is een ondergrens
         (kern/service/mens.js). Een eigen scherm, want deze la verdwijnt zodra
         je navigeert, en een gesprek dat daarmee wegvalt is erger dan geen knop. */
      if (bel && bel.mag && bel.mag.mag && (!blok._zaak || lopend.length)) {
        rij.appendChild(knop(null, 'Bel RTG', function () {
          var z = lopend.length ? ('?zaak=' + encodeURIComponent(lopend[0].id)) : '';
          location.href = '/apps/service-bel.html' + z;
        }));
      }
      blok.appendChild(rij);
    }

    /* Het formulier is met opzet EEN veld. Een melder die eerst een categorie,
       een prioriteit en een subonderwerp moet kiezen, kiest ze verkeerd, en de
       routering leest ze toch liever uit wat hij typt plus waar hij stond
       (kern/service/router.js). */
    function meldForm(blok) {
      if (!hulpActueel(blok)) { blok.remove(); return; }
      var f = el('div', 'bss-zaak');
      var veld = el('textarea', 'bss-veld');
      veld.rows = 3;
      veld.setAttribute('aria-label', 'Wat is er aan de hand?');
      veld.placeholder = 'Wat is er aan de hand?';
      f.appendChild(veld);
      f.appendChild(knop('bss-ja', 'Versturen', function () {
        var t = String(veld.value || '').trim();
        if (t.length < 3) { veld.focus(); return; }
        svc('/api/service/open', { titel: t.slice(0, 110), tekst: t,
          betrokken: { soort: 'scherm', code: location.pathname } }, blok)
          .then(function (d) {
            f.textContent = (d && d.zaak)
              ? 'Genoteerd als ' + d.zaak.id + '. U hoort van ons.'
              : ((d && d.error) || 'Er ging iets mis.');
          }).catch(function () { hulpFout(blok, f); });
      }));
      blok.appendChild(f);
      veld.focus();
    }

    window.RTGGids = { open: openGids, sluit: sluit };
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') sluit(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
