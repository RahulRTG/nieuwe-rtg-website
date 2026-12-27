/* ============================================================================
   RTMAIL: DE INSTELLINGEN VAN EEN POSTVAK.

   Handtekening, afwezigheidsbericht en aliassen. Losgemaakt van ./rtmail-schrijf.js,
   dat over CONCEPTEN gaat -- iets schrijven, bewaren, plannen, versturen. Dit gaat
   over hoe een postvak zich gedraagt, ongeacht of er iemand aan het schrijven is.

   DE LUS-REM ZIT HIER, en dat is het stuk dat de aandacht verdient. Een
   afwezigheidsbericht dat op elk binnenkomend bericht antwoordt, antwoordt ook op
   het afwezigheidsbericht van de ander -- en dan schrijven twee postvakken elkaar
   de nacht door vol. afwezigAntwoord() weigert daarom in vier gevallen: geen
   afwezigheid, buiten het venster, de afzender is het systeem, of deze afzender
   kreeg in dit venster al een antwoord.
   ========================================================================== */
const adresLaag = require('./rtmail-adres');
const MASSA = require('./rtmail-massa');
/* Vijf aliassen per postvak. Meer maakt onnavolgbaar wie er eigenlijk schrijft --
   en dat is bij post geen smaakkwestie. */
const MAX_ALIASSEN = 5;

module.exports = ({ save, rtmail, vrij, nu, busVan, vakInst, kap, alleVakken, teamOpAdres }) => {
  const sleutel = (lokaal) => String(lokaal || '').replace(/[.-]/g, '');
  /* Wie draagt dit linkerdeel als alias? Geeft de bussen terug, want het
     antwoord "twee postvakken" moet te zien zijn en niet stil een winnaar
     krijgen. */
  const gereserveerd = (lokaal) => adresLaag.GERESERVEERD.map(sleutel).includes(sleutel(lokaal));
  function dragersVan(lokaal) {
    const k = sleutel(lokaal);
    if (!k || typeof alleVakken !== 'function') return [];
    const vakken = alleVakken() || {};
    return Object.keys(vakken).filter(bus => (vakken[bus].aliassen || []).some(a => sleutel(a) === k));
  }
  function instellingen(adres) {
    const i = vakInst(adres, false);
    return { handtekening: i.handtekening || '', afwezig: i.afwezig || null, aliassen: i.aliassen || [] };
  }
  function zetHandtekening(adres, tekst) {
    const i = vakInst(adres, true);
    if (!i) return { error: 'Dit postvak is niet te bepalen.' };
    i.handtekening = kap(tekst, 500);
    save();
    return { ok: true, handtekening: i.handtekening };
  }
  /* Afwezigheid: tekst plus een venster. Zonder tot-datum staat hij aan tot
     iemand hem uitzet -- dat is een keuze en geen omissie, want een
     afwezigheidsbericht dat vanzelf verloopt terwijl u nog weg bent, is erger. */
  /* KEUREN VOOR VERWERVEN, en dat is de reparatie van 2 september 2026. Hier
     stond `vakInst(adres, true)` op de eerste regel, en die tweede parameter
     betekent MAKEN: een postvak dat nog nooit een instelling had, kreeg er een
     -- ook als het verzoek daarna met een 400 werd afgewezen omdat de tekst
     leeg was of de datum nergens op sloeg. De staatproef ving dat als een
     gezakte ROLLBACK ("geweigerd (status 400) en de toestand veranderde toch:
     rtmailSchrijf").

     Het uitzetten hoeft ook niets te maken: is er geen postvakinstelling, dan
     is er geen afwezigheidsbericht om weg te halen, en dan is het antwoord
     hetzelfde zonder dat er iets ontstaat. */
  function zetAfwezig(adres, { aan, tekst, van, tot } = {}) {
    if (!vakInst(adres, false)) return { error: 'Dit postvak is niet te bepalen.' };
    if (aan === false) {
      const bestaand = vakInst(adres, false);
      if (bestaand && bestaand.afwezig) { vakInst(adres, true).afwezig = null; save(); }
      return { ok: true, afwezig: null };
    }
    const t = kap(tekst, 1000).trim();
    if (!t) return { error: 'Wat moet er in het afwezigheidsbericht staan?' };
    const dat = (x) => { if (!x) return null; const d = new Date(x); return isNaN(d.getTime()) ? undefined : d.toISOString(); };
    const v = dat(van), o = dat(tot);
    if (v === undefined || o === undefined) return { error: 'Dat is geen tijdstip.' };
    if (v && o && v > o) return { error: 'De einddatum ligt voor de begindatum.' };
    /* Vanaf hier kan er niets meer worden geweigerd. */
    const i = vakInst(adres, true);
    i.afwezig = { tekst: t, van: v, tot: o };
    i.beantwoord = {};   // een nieuw venster begint met een schone lei
    save();
    return { ok: true, afwezig: i.afwezig };
  }
  function zetAlias(adres, naam, aan) {
    const i = vakInst(adres, true);
    if (!i) return { error: 'Dit postvak is niet te bepalen.' };
    const lokaal = adresLaag.lokaalVan(naam);
    if (!lokaal) return { error: 'Dit adres kan niet.' };
    /* Op de SLEUTEL en niet op de exacte vorm: de bezorging legt twee bussen op
       gelijk zonder punten en streepjes, dus `hu-lp` IS `hulp` (het
       servicepostvak) en `r-t-g` IS het systeemadres. De tegenlezing van 11
       oktober 2026 kaapte zo de servicepost. */
    if (gereserveerd(lokaal)) return { error: 'Deze naam houdt het huis zelf.' };
    const zonder = (i.aliassen || []).filter(a => a !== lokaal);
    if (aan !== false && !(i.aliassen || []).includes(lokaal)) {
      if (zonder.length >= MAX_ALIASSEN) return { error: 'Meer dan ' + MAX_ALIASSEN + ' aliassen maakt een postvak onnavolgbaar.' };
      // een alias mag NOOIT het postvak van een ander opvangen
      if (sleutel(lokaal) === busVan(adres)) return { error: 'Dit is uw eigen adres al.' };
      const bezet = vrij ? vrij.bezet(lokaal, adresLaag.adresVoor('rtg', lokaal)) : null;
      if (bezet) return { error: bezet };
      // ... en ook geen teamadres of de alias van een ander postvak
      if (typeof teamOpAdres === 'function' && teamOpAdres(lokaal + '@' + adresLaag.OUD)) return { error: 'Dit is het adres van een team.' };
      if (dragersVan(lokaal).some(bus => bus !== busVan(adres))) return { error: 'Deze alias is al van iemand anders.' };
    }
    i.aliassen = aan !== false ? zonder.concat([lokaal]) : zonder;
    /* Het adres van de eigenaar gaat mee, zodat de bezorging weet waar een
       alias naartoe wijst -- de sleutel van het postvak is geen adres. */
    i.adres = rtmail.normAdres(adres);
    save();
    return { ok: true, aliassen: i.aliassen };
  }

  /* Het afwezigheidsantwoord. Draait bij BEZORGING (kern/rtmail-regels.js roept
     hem aan) en weigert in vijf gevallen: geen afwezigheid, buiten het venster,
     afzender is het systeem, het is massapost (een automatisch antwoord zou de
     zaak vertellen WIE haar mailing kreeg, ./rtmail-massa.js), of deze afzender
     kreeg dit venster al een antwoord. Die laatste is de lus-rem. */
  function afwezigAntwoord(naarAdres, bericht) {
    const i = vakInst(naarAdres, false);
    const a = i && i.afwezig;
    if (!a) return null;
    const t = nu();
    if (a.van && t < a.van) return null;
    if (a.tot && t > a.tot) return null;
    if (!bericht || !bericht.van) return null;
    if (bericht.van === rtmail.SYSTEEM) return null;
    if (bericht.soort === 'afwezig' || MASSA.is(bericht)) return null;
    const echt = vakInst(naarAdres, true);
    if (!echt.beantwoord) echt.beantwoord = {};
    const sleutel = busVan(bericht.van) || bericht.van;
    if (echt.beantwoord[sleutel]) return null;
    echt.beantwoord[sleutel] = t;
    /* Kwam de post via een alias, dan antwoordt de alias: anders verraadt het
       afwezigheidsbericht achter welk postvak hij zit. */
    const m = rtmail.stuur({ van: bericht.viaAlias || naarAdres, naar: bericht.van, onderwerp: 'Afwezig: ' + (bericht.onderwerp || ''),
      tekst: a.tekst, soort: 'afwezig', bron: 'lid' });
    save();
    return m && m.id ? m : null;
  }

  /* NAAR WELK POSTVAK WIJST DIT ADRES? De bezorging (kern/rtmail.js) vraagt het
     bij elk bericht. Een alias werkt alleen binnen het huis, en nooit als het
     adres ook van iemand is: een codenaam, een zaakcode of een team wint altijd.
     Draagt meer dan een postvak dezelfde alias (van voor de controle bij het
     aanzetten), dan wint er niemand -- liever geen bezorging via de alias dan
     post bij de verkeerde. */
  function aliasDoel(adres) {
    const o = adresLaag.ontleed(adres);
    if (!o.binnenshuis || !o.lokaal) return null;
    // het huis zelf (systeem, servicepostvak) wordt nooit omgeleid, ook niet door een oude alias
    if (gereserveerd(o.lokaal)) return null;
    if (vrij && vrij.eigenaarsVorm && vrij.eigenaarsVorm(o.lokaal)) return null;
    /* Waar al post ligt, woont iemand (dezelfde regel als slot 3 van
       ./rtmail-vrij.js): een medewerker of overheid heeft een werknaam en geen
       codenaamvorm, dus zonder deze regel slokte een oudere alias zijn post op. */
    if (rtmail.postvak(o.adres, { limit: 1 }).length) return null;
    if (typeof teamOpAdres === 'function' && teamOpAdres(o.adres)) return null;
    const dragers = dragersVan(o.lokaal);
    if (dragers.length !== 1) return null;
    const vak = (alleVakken() || {})[dragers[0]];
    return (vak && vak.adres) || (dragers[0] + '@' + adresLaag.OUD);
  }

  return { instellingen, zetHandtekening, zetAfwezig, zetAlias, afwezigAntwoord, aliasDoel };
};
