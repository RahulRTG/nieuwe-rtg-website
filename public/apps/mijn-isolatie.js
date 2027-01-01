/* Mijn bescherming: het ledenscherm van de isolatiemodus.

   TOON: "je/jij". Dit is de RTG Pass-kant, en de kop van CLAUDE.md zegt daarover
   ingetogen en zeker. Het kantoorscherm (/apps/isolatie.html) doet hetzelfde
   werk in de taal van een cockpit; dat is met opzet niet dezelfde pagina met een
   vlag erbij.

   Hij rekent niets uit. Welke standen er zijn, wat ze doen en wat een ontsluiting
   vraagt, komt allemaal van de server -- ook de lijst stappen. Een scherm dat
   zijn eigen lijst eisen meebrengt, laat een verzwaring van die eisen ongemerkt
   voorbijgaan. */
'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var TOELICHTING = {
    normaal:   'alles werkt zoals altijd',
    waakzaam:  'we letten extra op, en er gaat niets dicht',
    beschermd: 'lezen blijft, maar geld, rechten en nieuwe koppelingen gaan op slot',
    isolatie:  'alleen wat bewezen niets verandert blijft open; de rest gaat dicht'
  };
  var AANBOD = [
    { stand: 'waakzaam',  t: 'Extra opletten',   u: 'Er gaat niets dicht. Handig als je twijfelt.' },
    { stand: 'beschermd', t: 'Op slot',          u: 'Je kunt alles blijven lezen. Geld, rechten en nieuwe koppelingen gaan dicht.' },
    { stand: 'isolatie',  t: 'Alles dicht',      u: 'Het strengst wat we hebben. Alleen wat bewezen niets verandert, blijft werken.' }
  ];

  /* WAAR DEZE STAND GELDT -- uit het antwoord van de server en niet uit een zin
     hier. Het scherm zei "dat werkt meteen", en dat was niet waar: de stand
     versmalt wat de assistent mag doen, maar een gewoon verzoek loopt vandaag
     langs de poort heen. Een scherm dat meer belooft dan de code doet is de
     duurste soort fout -- het lid denkt dat hij beschermd is en gedraagt zich
     daarnaar. Deze regel slaat vanzelf om zodra de poort er is. */
  function tekenBereik(d) {
    var doos = $('bereik');
    if (!doos) return;
    leeg(doos);
    var a = d.afgedwongen || {};
    doos.appendChild(maak('p', 'voet', a.waarom || ''));
  }

  function maak(tag, klas, tekst) {
    var e = document.createElement(tag);
    if (klas) e.className = klas;
    if (tekst != null) e.textContent = String(tekst);
    return e;
  }
  function leeg(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function meld(soort, tekst) {
    var m = $('melding');
    leeg(m);
    m.className = 'bescherming-melding' + (soort ? ' ' + soort : '');
    m.appendChild(document.createTextNode(String(tekst)));
    m.hidden = false;
    m.scrollIntoView({ block: 'nearest' });
  }
  /* DE TOKEN GAAT MEE, EN DAT ONTBRAK. Dit scherm stuurde alleen
     `credentials: 'same-origin'` en geen Authorization-kop -- maar `auth` in
     server/opzet/diensten2.js leest uitsluitend die kop, en RTG zet geen
     sessiecookie. Elk verzoek van dit scherm kwam dus binnen als 401, en het
     enige wat een lid zag was "Je bent uitgelogd". Het scherm dat de eigen
     beveiliging bedient, werkte niet.
     De sleutel is dezelfde als in de rest van het huis (`rtg_member_token`,
     shared/accounts-os.js); een tweede naam zou een lid op het ene scherm
     ingelogd en op het andere uitgelogd maken. */
  function lidToken() {
    try { return localStorage.getItem('rtg_member_token') || null; } catch (e) { return null; }
  }
  function haal(pad, lijf) {
    var koppen = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    var t = lidToken();
    if (t) koppen.Authorization = 'Bearer ' + t;
    return fetch(pad, { method: 'POST', credentials: 'same-origin',
      headers: koppen,
      body: JSON.stringify(lijf || {}) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          var e = new Error(j.error || (r.status === 401
            ? 'Je bent uitgelogd. Log opnieuw in.' : 'Er ging iets mis.'));
          e.status = r.status;
          throw e;
        }
        return j;
      });
    });
  }

  var leesversie = 0;

  function tekenNu(d) {
    var nu = $('nu');
    leeg(nu);
    var s = d.mijn.identiteit || 'normaal';
    nu.appendChild(maak('span', 'stip ' + s));
    var mid = maak('div');
    mid.appendChild(maak('div', 'naam', s));
    mid.appendChild(maak('div', 'bij', TOELICHTING[s] || ''));
    nu.appendChild(mid);

    /* HET PLATFORM STAAT ERBIJ ALS HET NIET NORMAAL IS. Verzwijgen maakt dit
       scherm onbegrijpelijk: "waarom kan ik dit niet, ik sta toch op normaal". */
    var voet = [];
    if (d.platform && d.platform !== 'normaal') {
      voet.push('Er loopt op dit moment iets bij RTG zelf (stand: ' + d.platform +
        '). Dat kan meer dichtzetten dan jouw eigen keuze.');
    }
    if (d.mijn.sessie && d.mijn.sessie !== 'normaal') voet.push('Deze inlog staat apart op ' + d.mijn.sessie + '.');
    if (d.mijn.apparaat && d.mijn.apparaat !== 'normaal') voet.push('Dit toestel staat apart op ' + d.mijn.apparaat + '.');
    $('nuvoet').textContent = voet.join(' ');
  }

  /* WAT ER DAN NOG WERKT. Hij staat bij de KEUZE en niet ergens onderaan: wie
     overweegt zichzelf dicht te zetten, wil dat weten voordat hij drukt en niet
     erna. */
  function watWerktNog(d, stand) {
    var w = d.werktNog && d.werktNog[stand];
    if (!w) return null;
    var uit = maak('div', 'voet');
    var dicht = w.rijen.filter(function (r) { return r.stand !== 'werkt'; });
    uit.textContent = dicht.length
      ? 'Dan werkt niet meer: ' + dicht.map(function (r) { return r.wat; }).join(', ') + '. De rest blijft.'
      : 'Alles wat je dagelijks doet blijft werken.';
    return uit;
  }

  function tekenKeuzes(d) {
    var doos = $('keuzes');
    leeg(doos);
    var nu = d.mijn.identiteit || 'normaal';
    doos.appendChild(maak('p', 'voet', 'Strenger zetten gaat meteen. Terug is met opzet lastiger ' +
      '- als iemand anders in je account zit, moet die het niet zomaar kunnen terugdraaien.'));

    var reden = maak('input', 'veld');
    reden.id = 'reden';
    reden.placeholder = 'Bijvoorbeeld: ik kreeg een vreemde inlogmelding';
    reden.autocomplete = 'off';
    var lab = maak('label', null, 'Waarom (dit blijft bij je account staan)');
    lab.setAttribute('for', 'reden');
    doos.appendChild(lab);
    doos.appendChild(reden);

    AANBOD.forEach(function (a) {
      var k = maak('button', 'keuze');
      k.type = 'button';
      k.setAttribute('data-ds-actie', a.t);
      k.appendChild(maak('span', 't', a.t));
      k.appendChild(maak('span', 'u', a.u));
      if (a.stand === nu) {
        k.disabled = true;
        k.querySelector('.u').textContent = 'Hier sta je nu op.';
      } else {
        var gevolg = watWerktNog(d, a.stand);
        if (gevolg) k.appendChild(gevolg);
      }
      k.addEventListener('click', function () {
        var r = ($('reden').value || '').trim();
        if (r.length < 8) { meld('fout', 'Schrijf even in een zin waarom. Dat helpt je later terug te lezen wat er speelde.'); return; }
        haal('/api/isolatie/mijn/zet', { drager: 'identiteit', naar: a.stand, reden: r })
          .then(function () { meld('goed', 'Je staat nu op ' + a.stand + '.'); laad(); })
          .catch(function (e) { meld('fout', e.message); });
      });
      doos.appendChild(k);
    });
  }

  /* De weg terug staat ernaast, in ./mijn-isolatie-terug.js. De helpers gaan
     mee in plaats van te worden nagebouwd -- twee `haal`-functies zouden binnen
     een jaar twee verschillende foutmeldingen geven. */
  var tekenTerug = function (d) {
    window.RTGIsolatieTerug({ $: $, maak: maak, leeg: leeg, meld: meld, haal: haal, laad: laad })(d);
  };

  function laad() {
    var knop = $('ververs');
    var versie = ++leesversie;
    knop.disabled = true;
    return haal('/api/isolatie/mijn', {}).then(function (d) {
      if (versie !== leesversie) return;
      /* Onvolledig antwoord: langs de foutweg hieronder, niet om vallen met een ruwe TypeError (LIEGRONDE.json). */
      if (!(d && d.mijn && d.platform)) throw new Error('Het antwoord was onvolledig, dus dit kon niet worden geladen.');
      if ($('melding').classList.contains('fout')) $('melding').hidden = true;
      tekenNu(d); tekenBereik(d); tekenKeuzes(d); tekenTerug(d);
    }).catch(function (e) {
      if (versie !== leesversie) return;
      ['nu', 'nuvoet', 'bereik', 'keuzes', 'terug'].forEach(function (id) { leeg($(id)); });
      $('nu').textContent = 'Status niet opgehaald.';
      meld('fout', e.message);
    }).finally(function () { if (versie === leesversie) knop.disabled = false; });
  }

  $('ververs').addEventListener('click', laad);
  document.addEventListener('DOMContentLoaded', laad);
})();
