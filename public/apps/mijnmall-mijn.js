/* Mijn Mall, deel drie: bewaard, wat er sindsdien veranderde, wat je lopen
   hebt en het samengestelde aanbod.

   Vier blokken die een ding gemeen hebben: ze tonen wat er IS en dringen
   nergens aan. Dat is hier geen smaakkwestie maar de huisregel -- geen
   aftelklok, geen "nog 2 beschikbaar", geen suggestie die toevallig het duurst
   is. Drie plekken waar dat concreet wordt:

   1. Een prijs die zakte krijgt dezelfde opmaak als een prijs die steeg; een
      groen uitroepteken alleen bij het ene is aandrang met een kleurtje.
   2. Bij "wat je lopen hebt" staat GEEN knop om alles af te rekenen: elke regel
      wijst naar het scherm dat hem werkelijk beheert.
   3. Een onvolledige bundel toont geen prijsvergelijk maar zijn waarschuwing:
      anders koopt iemand een korting die hij niet krijgt.

   Deelt $, esc, euro, meld en api met mijnmall.js, dat eerder wordt geladen. */

/* ---------- bewaard ---------- */

async function tekenBewaard() {
  let d;
  try { d = await api('/api/mall/bewaard', {}); }
  catch (e) { $('#bewaard').innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; return; }
  const regels = (d.lijst && d.lijst.regels) || [];
  if (!regels.length) {
    $('#bewaard').innerHTML = '<div class="leeg">Je hebt nog niets bewaard. In de Mall zet je met het hartje iets in deze lijst.</div>';
    return;
  }
  $('#bewaard').innerHTML = '<div class="kaart">' + regels.map((r) => {
    const a = r.aanbod;
    return '<div class="regel' + (r.vervallen ? ' vervallen' : '') + '">' +
      '<span>' + esc(r.titel) + (r.aanbieder ? ' <span class="meta">&middot; ' + esc(r.aanbieder) + '</span>' : '') + '</span>' +
      (r.vervallen
        ? '<span class="waarom">' + esc(r.reden || 'Staat niet meer in de Mall.') + '</span>'
        : '<span class="meta">' + (a && a.prijs ? esc(euro(a.prijs.bedrag)) : '') + '</span>') +
      '</div>';
  }).join('') + '</div>';
}

/* Wat er sinds het bewaren veranderde. Bewust GEEN melding en geen badge: je
   ziet dit wanneer je zelf kijkt. `zonderVergelijking` staat erbij omdat een
   overzicht dat de helft niet kon vergelijken, dat hoort te zeggen. */
async function tekenWijzigingen() {
  let d;
  try { d = await api('/api/mall/wijzigingen', {}); } catch (e) { return; }
  /* Zonder lijst geen "Er is niets veranderd" -- dat zou beweren dat er niets is (LIEGRONDE.json). */
  if (!(d && Array.isArray(d.wijzigingen))) { $('#wijzigingen').innerHTML = '<div class="leeg">Het antwoord was onvolledig, dus dit kon niet worden geladen.</div>'; return; }
  if (!d.wijzigingen.length) {
    $('#wijzigingen').innerHTML = d.bekeken
      ? '<div class="leeg">Er is niets veranderd aan wat je bewaarde.</div>' : '';
    return;
  }
  $('#wijzigingen').innerHTML = '<div class="kaart">' +
    '<h3>Veranderd sinds je het bewaarde</h3>' +
    d.wijzigingen.map((w) =>
      '<div class="regel">' +
        '<span>' + esc(w.titel) + ' <span class="meta">&middot; ' + esc(w.lijstNaam) + '</span></span>' +
        '<span class="meta">' + esc(w.tekst) +
          (w.soort === 'prijs' ? ' ' + esc(euro(w.was)) + ' &rarr; ' + esc(euro(w.nu)) : '') +
        '</span>' +
      '</div>').join('') +
    '<p class="oms">' + esc(d.opmerking) + '</p>' +
    (d.zonderVergelijking
      ? '<p class="oms meta">Van ' + d.zonderVergelijking + ' van de ' + d.bekeken +
        ' bewaarde regels konden we de beschikbaarheid niet vergelijken; daarover zeggen we dus niets.</p>'
      : '') +
    '</div>';
}

/* ---------- wat je lopen hebt ---------- */

async function tekenBestellingen() {
  let d;
  try { d = await api('/api/mall/bestellingen', {}); }
  catch (e) { $('#bestellingen').innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; tekenZaakpost([]); tekenKlachten([]); return; }

  // een kapotte bron eerst, en met naam: stil weglaten is hier het ergste
  const stuk = (d.stuk || []).length
    ? '<div class="kaart"><p class="oms">Van ' + (d.stuk || []).map((s) => esc(s.bron)).join(', ') +
      ' konden we op dit moment niets ophalen. De rest klopt wel.</p></div>'
    : '';

  tekenZaakpost(d.bestellingen || []);
  if (!d.aantal) {
    $('#bestellingen').innerHTML = stuk + '<div class="leeg">U heeft op dit moment niets lopen.</div>';
    tekenKlachten([]);
    return;
  }
  $('#bestellingen').innerHTML = stuk +
    '<div class="shop-order-summary" aria-label="Stand van uw bestellingen">' +
      '<span><b>' + d.loopt + '</b> lopend</span><span><b>' + d.klaar + '</b> afgerond</span>' +
      '<span><b>' + d.afgezegd + '</b> afgezegd</span></div>' +
    '<div class="shop-order-list">' +
    d.bestellingen.map((r) =>
      '<a class="shop-order' + (r.stand === 'afgezegd' ? ' vervallen' : '') + '" href="' + esc(r.pagina) + '">' +
        '<span class="shop-order-kind">' + esc(r.soortLabel) + '</span>' +
        '<span class="shop-order-copy"><b>' + esc(r.titel) + '</b><small>' + esc(r.aanbieder) +
          (r.wanneer ? ' &middot; ' + esc(r.wanneer) : '') + (r.reden ? ' &middot; ' + esc(r.reden) : '') + '</small></span>' +
        '<span class="shop-order-state" data-state="' + esc(r.stand) + '"><b>' + esc(r.statusLabel || r.status) + '</b><small>' +
          (r.bedrag != null ? esc(euro(r.bedrag)) : 'Bedrag bij aanbieder') +
          (r.betaald === true ? ' &middot; betaald' : r.geldzin && !r.kanBetalen ? ' &middot; ' + esc(r.geldzin.charAt(0).toLowerCase() + r.geldzin.slice(1).replace(/\.$/, '')) : '') + '</small></span><span class="shop-order-open">&#8594;</span>' +
      '</a>' +
      (r.kanBetalen ? '<div class="rij"><span class="groei meta">' + esc(r.geldzin) + '</span>' +
        '<button class="knop" type="button" data-betaal="' + esc(r.id) + '" data-totaal="' + esc(r.bedrag) + '" aria-label="Betaal ' + esc(r.titel) + '">Betaal ' + esc(euro(r.bedrag)) + '</button></div>' : '') +
      (r.kanAnnuleren ? '<div class="rij" id="best-' + esc(r.id) + '"><span class="groei meta">' + (r.levering ? 'Zolang uw bestelling niet onderweg is, kunt u haar annuleren' : 'Zolang uw bestelling niet klaarstaat, kunt u haar annuleren') + (r.betaald ? '. U krijgt dan alles terug.' : '.') + '</span>' +
        '<button class="knop stil" type="button" data-annuleer="' + esc(r.id) + '" aria-label="Annuleer ' + esc(r.titel) + '">Annuleren</button></div>' : '') + maandBlok(r) + leveringBlok(r)).join('') + '</div>' +
    '<p class="shop-order-note">' + esc(d.opmerking) + '</p>';
  tekenKlachten(d.bestellingen);
  hangMaand(d.bestellingen);
  hangLevering();
  $('#bestellingen').querySelectorAll('[data-betaal]').forEach((k) => k.addEventListener('click', async () => {
    k.disabled = true;
    try { await api('/api/mall/bestelling/betaal', { id: k.dataset.betaal, totaal: Number(k.dataset.totaal) }); meld('Betaald. De verkoper ziet uw bestelling.'); }
    catch (e) { meld(e.message); }
    tekenBestellingen();
  }));
  $('#bestellingen').querySelectorAll('[data-annuleer]').forEach((k) => k.addEventListener('click', async () => {
    if (!confirm('Deze bestelling annuleren?')) return;
    k.disabled = true;
    try { const a = await api('/api/mall/bestelling/annuleer', { id: k.dataset.annuleer }); meld('Uw bestelling is geannuleerd.' + (a.terugCenten ? ' ' + euro(a.terugCenten / 100) + ' staat weer op uw RTG Pay.' : a.let ? ' ' + a.let : '')); tekenBestellingen(); }
    catch (e) { meld(e.message); k.disabled = false; tekenBestellingen(); }
  }));
}

/* ---------- samengesteld aanbod ---------- */

async function tekenCollecties() {
  let d;
  try { d = await api('/api/mall/collecties', {}); }
  catch (e) { $('#collecties').innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; return; }
  if (!d.aantal) {
    $('#collecties').innerHTML = '<div class="leeg">Er staat nu niets samengesteld' +
      (d.buitenTijd ? ' &mdash; ' + d.buitenTijd + ' viel(en) buiten de periode van vandaag.' : '.') + '</div>';
    return;
  }
  $('#collecties').innerHTML = d.collecties.map((c) =>
    '<div class="kaart">' +
      '<h3>' + esc(c.titel) + ' <span class="meta">&middot; ' + esc(c.soort) + '</span></h3>' +
      (c.uitleg ? '<p class="oms">' + esc(c.uitleg) + '</p>' : '') +
      (c.van ? '<p class="meta">' + esc(c.van) + (c.tot ? ' t/m ' + esc(c.tot) : '') + (c.tijd ? ' &middot; ' + esc(c.tijd) : '') + '</p>' : '') +
      c.regels.map((r) =>
        '<div class="regel' + (r.weg ? ' vervallen' : '') + '">' +
          '<span>' + esc(r.weg ? r.aanbodId : r.aanbod.titel) + '</span>' +
          (r.weg ? '<span class="waarom">' + esc(r.reden) + '</span>'
            : '<span class="meta">' + (r.aanbod.prijs ? esc(euro(r.aanbod.prijs.bedrag)) : '') + '</span>') +
        '</div>').join('') +
      /* Waarschuwing OF prijs, nooit allebei: een onvolledige bundel toont geen
         prijsvergelijk, want dan koopt iemand een korting die er niet is. */
      (c.waarschuwing
        ? '<p class="oms waarom">' + esc(c.waarschuwing) + '</p>'
        : (c.prijs
          ? '<p class="oms">Los ' + esc(euro(c.prijs.los)) + ', samen ' + esc(euro(c.prijs.bundel)) +
            '. <span class="meta">' + esc(c.prijs.uitleg) + '</span></p>'
          : '')) +
    '</div>').join('');
}

/* GEEN EIGEN INSTAP MEER. Dit deel had als enige van de drie een eigen
   DOMContentLoaded, en dat ging mis zodra er geen sessie is: ./mijnmall.js
   vervangt dan de hele #main door het inlogblok, en deze vier functies tekenden
   daarna in #bewaard, #bestellingen en #collecties die er niet meer waren --
   drie onafgevangen fouten op een scherm dat er verder normaal uitzag.
   Wie mag starten is een besluit van EEN plek: start() in ./mijnmall.js, dat
   ook ./mijnmall-aanvragen.js aanroept. Vandaar alleen nog de haak. */
window.RTGMijnMall = { teken: () => {
  tekenBewaard();
  tekenWijzigingen();
  tekenBestellingen();
  tekenCollecties();
} };
