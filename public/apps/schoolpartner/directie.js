/* RTG School Partner (los script): de directie-cockpit op kantoren-niveau,
   met de onderwijsregels leidend. Signalen op organisatieniveau (rooster,
   huiswerkdruk, open ziekmeldingen, wachtend personeel), een schoolbrede
   mededeling en een drukklaar Schoolrapport -- zonder leerlingnamen,
   zonder cijfers, zonder ranglijsten en zonder omzet.
   Gebonden vanuit app.js aan het einde van directie(). */
(function () {
  'use strict';
  var laatste = null;

  function bind(api, S, esc, meld) {
    var w = document.getElementById('dPlus');
    if (!w) return;
    api('/school/directie/cockpit', { schoolCode: S.code, beheerToken: S.token }).then(function (r) {
      if (r.body.error) { w.innerHTML = ''; return; }
      laatste = r.body;
      teken(w, r.body, esc);
      knoppen(w, api, S, esc, meld);
    });
  }

  function teken(w, d, esc) {
    var h = '';
    if ((d.signalen || []).length) {
      h += '<div class="kaart"><div class="kop">Signalen</div>' + d.signalen.map(function (s) {
        return '<p class="stil s-kpqwcd">&#9670; ' + esc(s.tekst) + '</p>';
      }).join('') + '</div>';
    }
    h += '<div class="kaart"><div class="kop">Rooster en werkdruk per klas</div>' +
      ((d.klassen || []).map(function (k) {
        return '<div class="item"><span>' + esc(k.naam) + '</span><span class="stil">' +
          k.roosterRegels + ' roosterregels · ' + k.huiswerkWeek + ' opdrachten deze week · ' +
          k.openAbsenties + ' open ziekmelding(en)</span></div>';
      }).join('') || '<p class="stil">Nog geen klassen.</p>') +
      '<p class="stil sp-mt50">Alles op klasniveau; wie wat doet is aan de leraar en het gezin.</p></div>';
    h += '<div class="kaart"><div class="kop">Schoolbrede mededeling</div>' +
      '<p class="stil">Een keer schrijven, elke klas (en dus elk gezin) ziet hem, met de directie als afzender.</p>' +
      '<button class="knop" id="dpBereid" data-ds-actie="Mededeling voorbereiden" type="button">Mededeling voorbereiden</button>' +
      '<div class="rij"><input class="veld s-1dzu8du" id="dpTekst" maxlength="400" placeholder="Bijv. vrijdag studiedag: de school is dicht" aria-label="Mededeling">' +
      '<button class="knop p" id="dpStuur" type="button">Plaats in alle klassen</button></div>' +
      ((d.mededelingen || []).map(function (m) {
        return '<p class="stil s-ini1ot">' + esc((m.at || '').slice(0, 10)) + ' · ' + esc(m.tekst) + '</p>';
      }).join('')) + '</div>';
    h += '<div class="rij sp-mt60"><button class="knop" id="dpRapport" type="button">Schoolrapport (print)</button></div>';
    /* De escalatie van No-Lost-Child. Zonder naam en zonder tekst: dat is
       geen zuinigheid maar de kern -- een vertrouwelijke melding is bedoeld
       voor als het thuis niet veilig is, en die route mag niet alsnog opengaan
       omdat er niemand reageerde. Bel de klas; open de melding niet. */
    h += '<div class="kaart"><div class="kop">Hulpvragen die te lang wachten</div><div id="dpBewaking" class="stil">Laden...</div></div>';
    /* Thuistaal per vak: een schoolbesluit en geen keuze van een leraar. Bij
       een taalvak zet de server "volledig" terug naar wat het vak toelaat en
       zegt dat ook -- daar is de taal zelf wat je meet. */
    h += '<div class="kaart"><div class="kop">Thuistaal per vak</div>' +
      '<p class="stil">Bij rekenen en de zaakvakken mag de thuistaal er volledig naast; bij een taalvak is de taal zelf wat u meet, dus blijft het bij de vraagstelling.</p>' +
      '<div class="rij sp-mt60"><input class="veld" id="dpTaalVak" maxlength="40" placeholder="Vak" aria-label="Vak">' +
      '<select class="veld" id="dpTaalStand" aria-label="Hoeveel steun"><option value="volledig">volledig</option>' +
      '<option value="instructie">alleen de vraagstelling</option><option value="geen">geen</option></select>' +
      '<button class="knop" id="dpTaal" type="button">Vastleggen</button></div></div>';
    h += '<div class="kaart"><div class="kop">Leerlijnen en cursussen van de school</div>' +
      '<p class="stil">Docenten stellen ze samen uit hun lessen. Pas als u er een vaststelt, kan een klas ermee werken. RTG keurt de inhoud niet.</p><div id="dpLeerlijnen"></div></div>';
    h += '<div class="kaart" id="dpWatals"></div><div class="kaart" id="dpBijlagen"></div><div class="kaart" id="dpMeelezen"></div>';
    w.innerHTML = h;
  }

  function knoppen(w, api, S, esc, meld) {
    w.querySelector('#dpBereid').addEventListener('click', function () { w.querySelector('#dpTekst').focus(); });
    w.querySelector('#dpStuur').addEventListener('click', function () {
      var t = w.querySelector('#dpTekst').value;
      api('/school/directie/mededeling', { schoolCode: S.code, beheerToken: S.token, tekst: t }).then(function (r) {
        if (r.body.error) return meld(r.body.error);
        meld('Geplaatst in ' + r.body.klassen + ' klas(sen).');
        bind(api, S, esc, meld);
      });
    });
    window.SPart.watals(w.querySelector('#dpWatals'), function (v) {
      return api('/school/watals', Object.assign({ schoolCode: S.code, beheerToken: S.token }, v));
    }, esc, meld);
    window.SPart.bijlagetermijn(w.querySelector('#dpBijlagen'), laatste.bijlagen, function (v) {
      return api('/school/directie/bijlagetermijn', Object.assign({ schoolCode: S.code, beheerToken: S.token }, v));
    }, esc, meld);
    window.SPart.meelezenkeuze(w.querySelector('#dpMeelezen'), laatste.meelezenVerplicht, function (v) {
      return api('/school/directie/meelezen', Object.assign({ schoolCode: S.code, beheerToken: S.token }, v));
    }, meld);
    window.SPart.leerlijnen(w.querySelector('#dpLeerlijnen'), function (pad, v) {
      return api(pad, Object.assign({ schoolCode: S.code, beheerToken: S.token }, v));
    }, null, esc, meld);
    w.querySelector('#dpRapport').addEventListener('click', function () { rapport(esc); });
    /* Het taalbeleid per vak. Hier en niet bij de leraar, want dit is een
       schoolbesluit -- en de server zet een taalvak terug naar wat het toelaat
       en meldt dat, in plaats van het stil bij te stellen. */
    api('/school/directie/bewaking', { schoolCode: S.code, beheerToken: S.token }).then(function (r) {
      var el = w.querySelector('#dpBewaking');
      if (!el) return;
      if (r.body.error) { el.textContent = r.body.error; return; }
      el.innerHTML = (r.body.escalaties || []).length
        ? r.body.escalaties.map(function (e) {
            return '<div class="item"><span><b>' + esc(e.klas) + '</b>' + (e.acuut ? ' <span class="tag aan">acuut</span>' : '') +
              '<br><span class="stil">' + e.urenOpen + ' uur open &middot; ' + esc(e.fase) + ' &middot; ' + esc(e.wacht || '') + '</span>' +
              '<br>' + esc(e.volgende || '') + '</span></div>';
          }).join('') + '<p class="stil">' + esc(r.body.uitleg) + '</p>'
        : '<p class="stil">Er wacht geen hulpvraag te lang.</p>';
    });
    w.querySelector('#dpTaal').addEventListener('click', function () {
      var vak = (w.querySelector('#dpTaalVak').value || '').trim().toLowerCase();
      var stand = w.querySelector('#dpTaalStand').value;
      if (!vak) return meld('Noem het vak.');
      var beleid = {}; beleid[vak] = stand;
      api('/school/taalbeleid/zet', { schoolCode: S.code, beheerToken: S.token, beleid: beleid })
        .then(function (r) {
          if (r.body.error) return meld(r.body.error);
          meld(r.body.uitleg);
        });
    });
  }

  /* Het drukklare Schoolrapport: de organisatie op een A4 -- personeel,
     klassen, rooster en werkdruk. Bewust zonder leerlingnamen of cijfers. */
  function rapport(esc) {
    var d = laatste; if (!d) return;
    var h = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(d.naam) + '</title></head>' +
      '<body style="font-family:Georgia,serif;color:#0C0C0B;max-width:46em;margin:2.5em auto;line-height:1.6;">' +
      '<div id="pwrap" style="text-align:right;"><button id="pbtn" type="button" style="padding:0.5rem 1rem;font-family:inherit;">Print / PDF</button></div>' +
      '<style>@media print { #pwrap { display:none; } }</style>' +
      '<h1 style="font-size:1.6rem;margin-bottom:0.25rem;">' + esc(d.naam) + '</h1>' +
      '<p style="color:#8A8680;margin-top:0;">Schoolrapport voor de directie · ' + new Date().toLocaleDateString('nl-NL') + '</p>' +
      '<h2 style="font-size:0.8rem;letter-spacing:0.14em;text-transform:uppercase;color:#7F1634;margin:1.25rem 0 0.5rem;">Kerncijfers</h2>' +
      '<p>' + d.kpi.klassen + ' klassen · ' + d.kpi.leerlingen + ' leerlingen · ' + d.kpi.actief + ' personeelsleden actief' +
      (d.kpi.wacht ? ' · ' + d.kpi.wacht + ' wachten op een besluit' : '') + '</p>' +
      '<h2 style="font-size:0.8rem;letter-spacing:0.14em;text-transform:uppercase;color:#7F1634;margin:1.25rem 0 0.5rem;">Per klas</h2>' +
      (d.klassen || []).map(function (k) {
        return '<div class="s-t99ri"><b>' + esc(k.naam) + '</b> · ' +
          k.leerlingen + ' leerlingen · ' + k.roosterRegels + ' roosterregels · ' + k.huiswerkWeek + ' opdrachten deze week · ' +
          k.openAbsenties + ' open ziekmelding(en)</div>';
      }).join('') +
      ((d.signalen || []).length ? '<h2 style="font-size:0.8rem;letter-spacing:0.14em;text-transform:uppercase;color:#7F1634;margin:1.25rem 0 0.5rem;">Signalen</h2>' +
        d.signalen.map(function (s) { return '<div class="s-yhw1rz">&#9670; ' + esc(s.tekst) + '</div>'; }).join('') : '') +
      '<p style="color:#8A8680;margin-top:2rem;font-size:0.85rem;">Alles op klasniveau: geen leerlingnamen, geen cijfers, geen ranglijsten. Zo hoort een schoolrapport voor de organisatie eruit te zien.</p>' +
      '<script>document.getElementById("pbtn").addEventListener("click",function(){window.print();});<\/script></body></html>';
    var b = new Blob([h], { type: 'text/html;charset=utf-8' });
    var u = URL.createObjectURL(b);
    window.open(u, '_blank');
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }

  window.RTGSchoolDirectie = { bind: bind };
})();
