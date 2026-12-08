/* Kern-module "ontmoeting": Salon-ontmoetingen tussen wederzijdse connecties.

   Het idee: twee leden die al met elkaar verbonden zijn (vrienden in De Salon)
   en die deze functie allebei zelf hebben aangezet, krijgen een seintje als ze
   dicht bij elkaar in de buurt zijn. Ze kiezen dan elk een activiteit, of doen
   niets (niets doen telt als afwijzen). Kiezen ze hetzelfde, dan gaan ze dat
   doen. Kiezen ze verschillend, dan luistert het systeem naar de vrouw; is dat
   niet te bepalen, dan wint de rustigste keuze.

   Gaan ze akkoord, dan tekenen ze allebei een contract in de app. Daarmee geven
   ze RTG-kantoor toestemming om hun live-locatie te zien tot de afspraak klaar
   is, en om bij een SOS meteen mee te luisteren en te kijken via de camera en
   direct de hulpdiensten te bellen. De functie staat standaard uit; elk lid zet
   hem zelf aan en uit.

   Voorwaarden om mee te doen: een actief RTG-geverifieerd paspoort en minstens
   18 jaar. Het geslacht (voor de "naar de vrouw"-regel) komt uit dat paspoort.

   maakOntmoeting(state) volgt het vaste kern-patroon: draagt state, praat niet
   rechtstreeks met de buitenwereld, en is los te testen. */

const accountOpSleutel = require('../lib/account-op-sleutel');

const RADIUS_M = 250;                        // "in de buurt": binnen deze straal
const POS_TTL_MS = 6 * 60 * 1000;            // een positie is zo lang vers voor de radar
const VOORSTEL_TTL_MS = 12 * 60 * 1000;      // een voorstel verloopt vanzelf (niets doen = afwijzen)
const MIN_LEEFTIJD = 18;

// Rangorde "rustig" -> "uitbundig"; bij een gelijkspel zonder vrouw wint de rustigste.
const ACTIVITEITEN = [
  { id: 'wandelen', label: 'Wandelen', icon: '\u{1F6B6}', tekst: 'Een rustige wandeling', rust: 0 },
  { id: 'borrelen', label: 'Borrelen', icon: '\u{1F942}', tekst: 'Iets drinken op een terras', rust: 1 },
  { id: 'jetset',   label: 'Jetset',   icon: 'ster',    tekst: 'Uitgaan in stijl', rust: 2 }
];
const ACT_IDS = ACTIVITEITEN.map(a => a.id);

function maakOntmoeting({ db, save, crypto, accounts, leeftijdVan, notify, sseToCustomer, sseToOffice, connectieTussen, verbActief, zijnVrienden, codenaamVan, haversine }) {
  const id = () => crypto.randomBytes(6).toString('hex');
  const nu = () => new Date().toISOString();
  const paar = (a, b) => [a, b].sort().join('|');

  /* De vier collecties van Ontmoeten, met hun vorm, op een plek (kern/eigencollectie.js).
     De deelbestanden krijgen deze deur via ctx.opslag en geen db.data. */
  const O = require('./eigencollectie')({ db, domein: 'kern/ontmoeting', bezit: {
    ontmoetVoorkeur: 'kaart',      // key -> { aan, at }
    ontmoetPosities: 'kaart',      // key -> { lat, lng, at }
    ontmoetVoorstellen: 'lijst', ontmoetDates: 'lijst' } });
  function lijsten() { for (const n of Object.keys(O.bezit)) O.bak(n); }

  /* ---- wie mag meedoen: 18+ met actief RTG-geverifieerd paspoort ---- */
  const accountVanKey = key => accountOpSleutel(accounts, key);
  function memberState(u) { try { return accounts.getMemberState(u.id) || {}; } catch (e) { return {}; } }
  function geslachtVan(key) {
    const u = accountVanKey(key);
    if (!u || u.verified !== 'verified') return null;      // alleen uit een geverifieerd paspoort
    const g = String(memberState(u).geslacht || '').toLowerCase();
    return (g === 'v' || g === 'm') ? g : null;            // 'x'/onbekend telt als onbepaald
  }
  function mag(key) {
    const u = accountVanKey(key);
    if (!u) return { ok: false, reden: 'Alleen voor RTG-leden met een eigen account.' };
    if (u.verified !== 'verified') return { ok: false, reden: 'Activeer eerst uw RTG-geverifieerde paspoort.' };
    const md = memberState(u);
    const lft = md.geboren ? leeftijdVan(md.geboren) : null;
    if (lft == null || lft < MIN_LEEFTIJD) return { ok: false, reden: 'Ontmoetingen zijn vanaf ' + MIN_LEEFTIJD + ' jaar.' };
    return { ok: true };
  }

  /* ---- de aan/uit-knop (elk lid zelf) ---- */
  function staatAan(key) { lijsten(); const v = O.bak('ontmoetVoorkeur')[key]; return !!(v && v.aan); }
  function zet(key, aan) {
    lijsten();
    if (aan) {
      const m = mag(key); if (!m.ok) return { status: 403, error: m.reden };
      O.bak('ontmoetVoorkeur')[key] = { aan: true, at: nu() };
    } else {
      O.bak('ontmoetVoorkeur')[key] = { aan: false, at: nu() };
      delete O.bak('ontmoetPosities')[key];
      // openstaande voorstellen van/aan dit lid vervallen
      for (const v of O.bak('ontmoetVoorstellen')) if (v.status === 'open' && (v.a === key || v.b === key)) v.status = 'afgewezen';
    }
    save();
    return { status: 200, ok: true, aan: !!aan };
  }

  /* ---- positie doorgeven en de radar laten lopen ----
     Terwijl de functie aanstaat stuurt de app af en toe de positie mee. We
     bewaren alleen de laatste positie (kort houdbaar) en kijken of een verbonden
     vriend die ook aanstaat vlakbij is. Zo ja, dan ontstaat er een voorstel. */
  /* WISSEN ALS DE RADAR STOPT (NAVIGATIE.md N14). Een positie telde na
     POS_TTL_MS niet meer mee, maar dat werd alleen bij het LEZEN gewogen: wie de
     functie aan liet en de app dichtdeed, liet zijn laatste plek onbeperkt
     staan. Een positie die niet meer vers is, hoort bij geen lopende radar meer
     en wordt gewist -- hier, bij het ophalen van de stand en door de bewaarveger. */
  function vergeetOudePosities() {
    const P = O.kijk('ontmoetPosities');
    let weg = 0;
    for (const k of Object.keys(P)) {
      const at = Date.parse((P[k] || {}).at || '') || 0;
      if (Date.now() - at > POS_TTL_MS) { delete P[k]; weg++; }
    }
    return weg;
  }
  function pos(key, lat, lng) {
    lijsten();
    vergeetOudePosities();
    if (!staatAan(key)) return { status: 409, error: 'Zet Ontmoetingen eerst aan.' };
    const m = mag(key); if (!m.ok) { zet(key, false); return { status: 403, error: m.reden }; }
    if (Number.isFinite(lat) && Number.isFinite(lng)) O.bak('ontmoetPosities')[key] = { lat, lng, at: nu() };
    const nieuwe = radar(key);
    save();
    return { status: 200, ok: true, nieuwe };
  }
  function versePositie(key) {
    const p = O.bak('ontmoetPosities')[key];
    if (!p || !Number.isFinite(p.lat)) return null;
    if (Date.now() - new Date(p.at).getTime() > POS_TTL_MS) return null;
    return p;
  }

  /* De radarlaag en de datelaag draaien als submodules op een gedeelde
     context, een keer opgebouwd bij het opstarten; beide komen de context
     in omdat ze elkaars functies per verzoek gebruiken. */
  const ctx = { db, opslag: O, save, crypto, accounts, leeftijdVan, notify, sseToCustomer, sseToOffice,
    connectieTussen, verbActief, zijnVrienden, codenaamVan, haversine,
    RADIUS_M, POS_TTL_MS, VOORSTEL_TTL_MS, MIN_LEEFTIJD, ACTIVITEITEN, ACT_IDS,
    lijsten, accountVanKey, memberState, geslachtVan, mag, staatAan, zet, pos, versePositie, vergeetOudePosities, id, nu, paar };
  const deelRadar = require('./ontmoeting/radar')(ctx);
  Object.assign(ctx, deelRadar);
  const deelDate = require('./ontmoeting/date')(ctx);
  Object.assign(ctx, deelDate);
  const { radar, lopendVoorstel, lopendeDate, verlopenVoorstel, kies, beslisActiviteit, contractTekst } = deelRadar;
  const { maakDate, dateVoor, teken, dateHier, stop, sos, noodTekstNaarKantoor, sosAf, signaalNaarKantoor, signaalNaarLid, opschonen, publiekVoorstel, publiekeDate, mijnState, kantoorState } = deelDate;

  return {
    ontmoetZet: zet, ontmoetPos: pos,
    ontmoetKies: kies, ontmoetTeken: teken, ontmoetHier: dateHier, ontmoetStop: stop,
    // De ledenkant van een SOS heeft een eigen interface: melden en daarna
    // tekst toevoegen. Afhandelen blijft uitsluitend bij de kantoorkant.
    ontmoetNood: { meld: sos, tekst: noodTekstNaarKantoor },
    ontmoetSosAf: sosAf, ontmoetSignaalKantoor: signaalNaarKantoor,
    ontmoetSignaalLid: signaalNaarLid, ontmoetMijnState: mijnState, ontmoetKantoorState: kantoorState,
    ontmoetVergeetOudePosities: vergeetOudePosities,
    ontmoetVergeetSosPosities: deelDate.vergeetSosPosities,
    // de afspraken en voorstellen van een lid dat vergeten wil worden (AVG art. 17)
    ontmoetVergeetLid: require('./ontmoeting/vergeten')({ dateLijst: () => O.bak('ontmoetDates'),
      voorstelLijst: () => O.bak('ontmoetVoorstellen'), save, lijsten, nu }).ontmoetVergeetLid
  };
}

module.exports = { maakOntmoeting };
