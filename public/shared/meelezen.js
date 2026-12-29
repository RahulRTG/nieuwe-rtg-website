/* ============================================================================
   MEELEZEN: EEN TEKSTBAAN IN EEN LIVE GESPREK.

   WAAROM DIT ER IS. TOEGANKELIJK.md zegt het zo hard als het is: acht live
   vormen -- zes gesprekken en twee uitzendingen -- hebben geen weg naar tekst,
   en zolang die er niet is kan een dove deelnemer NIET MEEDOEN aan een gesprek
   in dit huis. Een <track> kan daar niet bestaan, want het beeld ontstaat nu.

   WAT DIT WEL IS. Een baan onder het gesprek waarin deelnemers meeschrijven, en
   die bij iedereen live meeloopt. Daarmee kan wie doof is het gesprek volgen en
   eraan meedoen: lezen wat er getypt wordt, en zelf typen. Dat is een echte
   voorziening en niet een knop die ergens heen wijst.

   WAT DIT NADRUKKELIJK NIET IS, en dat hoort er even hard bij te staan:
   ONDERTITELING. Er wordt hier niets van spraak naar tekst omgezet. Wat er in de
   baan staat, staat er omdat een MENS het heeft getypt. WCAG 1.2.4 (live
   ondertiteling) is hiermee dus niet gehaald, en dit register mag daar niet voor
   worden opgepoetst. Wat het wel doet is de afhankelijkheid verplaatsen: van
   "kan niet meedoen" naar "kan meedoen als de anderen meetypen".

   AUTOMATISCHE ONDERTITELING ZIT ER INMIDDELS WEL IN, en langs precies de weg
   die hier eerder als open deur stond beschreven: een LOKAAL model
   (LOCAL_AI_URL) via shared/meeluister.js. Wat er NIET in zit is de Web Speech
   API -- die stuurt het geluid van het gesprek naar een server van de
   browserleverancier, en dit huis draait op codenamen met de echte namen in een
   aparte kluis. Het gesprek van twee leden naar buiten sturen om er tekst van te
   maken is precies wat dat ontwerp voorkomt, en daar is geen instelling voor.

   DRIE DINGEN DIE DAARDOOR BLIJVEN GELDEN. De baan LAAT ZIEN dat een regel van
   een machine komt (`bron: 'machine'`), want tekst die een machine heeft geraden
   is iets anders dan tekst die iemand heeft geschreven. Meetypen blijft bestaan
   en is niet vervangen: een herkenner die een naam verkeerd verstaat, wordt met
   een getypte regel gecorrigeerd. En is er GEEN lokaal model ingericht, dan
   verschijnt de knop niet en zegt de baan wat er wel is -- een ondertitelknop
   die niets doet is erger dan geen knop.

   DE NAAD NAAR HET GESPREK. Elk gesprek in dit huis heeft al een seinfunctie
   die getypte signalen doorgeeft aan de andere kant (offer, answer, ice,
   hangup). Een tekstregel is gewoon een kind erbij; er hoeft geen tweede kanaal
   naast. Vandaar twee haken en verder niets: `stuur` geeft een regel aan het
   gesprek mee, en de omgeving roept `voed` aan als er een binnenkomt.

   VEILIGHEID. Wat binnenkomt is tekst van een andere deelnemer en gaat NOOIT
   als HTML het scherm op -- alleen textContent. De lengte wordt hier afgekapt
   en niet op de server: dezelfde payload draagt ook SDP-blokken, en die zijn
   groot; een grens daarop zou het gesprek breken.
   ========================================================================== */
(function (w, d) {
  'use strict';

  var MAX = 400;            // een regel meelezen, geen opstel
  var BEWAAR = 60;          // zoveel regels blijven staan; ouder schuift eruit

  function schoon(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, MAX); }

  /* De baan zelf. Hij hangt in het gespreksvenster en niet als los paneel: wie
     meeleest kijkt naar het gesprek, niet ernaast. */
  function maak(opties) {
    opties = opties || {};
    var wrap = d.createElement('div');
    wrap.className = 'meelees ds-meelezen';
    wrap.setAttribute('data-meelees', '1');

    var kop = d.createElement('div');
    kop.className = 'meelees-kop';
    var knop = d.createElement('button');
    knop.type = 'button';
    knop.className = 'meelees-knop';
    knop.textContent = 'Meelezen';
    knop.setAttribute('aria-expanded', 'false');
    kop.appendChild(knop);

    /* De ondertitelknop hoort bij de LUISTERAAR en wordt daar gemaakt
       (shared/meeluister.js): wat hij zegt en wanneer hij verschijnt staat op
       EEN plek. */
    /* DE LUISTERAAR WORDT HIER GEMAAKT en niet door de aanroeper. Die weet
       alleen WAAR zijn microfoonstroom zit (`stroom`); hoe een herkende regel in
       deze baan komt en hoe hij de andere kant bereikt, is een zaak van de baan.
       Stond dat bij de aanroeper, dan schreven acht gesprekken dezelfde vier
       regels over -- en dan lopen ze uiteen. */
    var luister = (opties.stroom && w.RTGMeeluister && w.RTGMeeluister.knop)
      ? w.RTGMeeluister.maak({ opRegel: function (t) { naarBuiten(t, 'machine'); } }) : null;
    wrap.appendChild(kop);

    var baan = d.createElement('div');
    baan.className = 'meelees-baan';
    baan.hidden = true;
    /* Een LOG met aria-live: nieuwe regels worden voorgelezen zonder dat de
       focus verspringt, en een schermlezer krijgt ze in volgorde. `polite`, want
       dit is meelezen en geen alarm. */
    baan.setAttribute('role', 'log');
    baan.setAttribute('aria-live', 'polite');
    baan.setAttribute('aria-label', 'Meelezen: wat er getypt wordt in dit gesprek');
    wrap.appendChild(baan);

    var rij = d.createElement('form');
    rij.hidden = true;
    rij.className = 'meelees-rij';
    var veld = d.createElement('input');
    veld.type = 'text';
    veld.className = 'meelees-veld';
    veld.maxLength = MAX;
    veld.placeholder = 'Typ mee zodat iedereen meeleest';
    veld.setAttribute('aria-label', 'Typ een regel mee in dit gesprek');
    var zend = d.createElement('button');
    zend.type = 'submit';
    zend.className = 'meelees-zend';
    zend.textContent = 'Stuur';
    rij.appendChild(veld); rij.appendChild(zend);
    wrap.appendChild(rij);

    var open = false;
    /* `vanzelf` is een baan die openvouwt omdat de ANDER iets typte. Dan blijft
       de cursor staan waar hij stond: wie op dat moment in een ander veld
       schrijft, typt anders zijn volgende woorden hier, met de ander als lezer. */
    function zetOpen(aan, vanzelf) {
      open = !!aan;
      baan.hidden = !open; rij.hidden = !open;
      knop.setAttribute('aria-expanded', open ? 'true' : 'false');
      knop.textContent = open ? 'Meelezen sluiten' : 'Meelezen';
      if (open && !vanzelf) veld.focus();
    }
    knop.addEventListener('click', function () { zetOpen(!open); });

    if (luister) {
      w.RTGMeeluister.knop({
        kop: kop, wrap: wrap, luister: luister,
        stroom: opties.stroom,
        open: function () { zetOpen(true); }
      });
    }

    /* Een regel erbij. `bron` zegt waar hij vandaan komt: 'mens' (iemand typte
       hem) of 'machine' (een lokale herkenner). Dat verschil staat op het
       scherm, want tekst die een machine heeft geraden is iets anders dan tekst
       die iemand heeft geschreven, en wie meeleest hoort dat te weten. */
    function voeg(tekst, info) {
      var t = schoon(tekst);
      if (!t) return null;
      info = info || {};
      var r = d.createElement('p');
      r.className = 'meelees-regel';
      if (info.wie) {
        var wie = d.createElement('strong');
        wie.className = 'meelees-wie';
        wie.textContent = String(info.wie).slice(0, 60) + ': ';
        r.appendChild(wie);
      }
      r.appendChild(d.createTextNode(t));      // NOOIT innerHTML: dit komt van een ander
      if (info.bron === 'machine') {
        var merk = d.createElement('span');
        merk.className = 'meelees-machine';
        merk.textContent = ' (automatisch)';
        r.appendChild(merk);
      }
      baan.appendChild(r);
      while (baan.children.length > BEWAAR) baan.removeChild(baan.firstChild);
      baan.scrollTop = baan.scrollHeight;
      return r;
    }

    /* Een EIGEN regel: hij komt in de baan en gaat naar de andere kant. Apart
       van `voed`, want die stuurt met opzet niets door -- anders zou een
       binnengekomen regel terugkaatsen. */
    function naarBuiten(tekst, bron) {
      var t = schoon(tekst);
      if (!t) return;
      var r = voeg(t, { wie: opties.ik || 'Jij', bron: bron || 'mens' });
      /* Geeft `stuur` een belofte terug, dan zegt de baan het als de regel NIET
         is aangekomen (afgewezen, of `false`). Stil laten staan leest als verzonden. */
      function mis() {
        var m = d.createElement('em');
        m.className = 'meelees-machine';
        m.textContent = ' (niet aangekomen)';
        r.appendChild(m);
      }
      if (typeof opties.stuur !== 'function') return;
      try {
        var uit = opties.stuur(t);
        if (uit && uit.then) uit.then(function (ok) { if (ok === false) mis(); }, mis);
      } catch (err) { mis(); }
    }

    rij.addEventListener('submit', function (e) {
      e.preventDefault();
      var t = schoon(veld.value);
      if (!t) return;
      veld.value = '';
      /* De eigen regel staat er meteen; komt hij niet aan, dan zegt hij dat zelf. */
      naarBuiten(t, 'mens');
    });

    return {
      el: wrap,
      open: function () { zetOpen(true); },
      sluit: function () { zetOpen(false); },
      get isOpen() { return open; },
      /* Een regel van de andere kant, of van een lokale herkenner. Vouwt de baan
         vanzelf open: een binnenkomende regel die niemand ziet omdat het paneel
         dicht staat, is geen weg naar tekst. */
      voed: function (tekst, info) {
        var r = voeg(tekst, info || { bron: 'mens' });
        if (r && !open) zetOpen(true, true);
        return r;
      },
      regels: function () {
        return Array.prototype.map.call(baan.children, function (x) { return x.textContent; });
      },
      leeg: function () { while (baan.firstChild) baan.removeChild(baan.firstChild); },
      luistert: function () { return !!(luister && luister.loopt); },
      stop: function () { if (luister) luister.stop(); }
    };
  }

  w.RTGMeelezen = { maak: maak, MAX: MAX, BEWAAR: BEWAAR, schoon: schoon };
}(window, document));
