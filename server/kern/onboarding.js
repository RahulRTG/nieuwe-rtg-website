/* Kern-module "onboarding": de intake bij de voordeur (wie ben je) én het
   verplichte contract dat ELK account tekent -- van de gratis gast tot RTG-/RTF-
   leden en leveranciers.

   Elk veld draagt sinds deze ronde een MOMENT (zie standaardVelden hieronder).
   Bij de voordeur staan alleen naam, e-mailadres en geboortedatum; telefoon,
   adres, postcode, woonplaats, land, nationaliteit en paspoort staan op 'later'
   en horen bij de handeling die ze nodig heeft (kern/gegevenspoort.js).

   Alles staat per SCOPE, zodat dezelfde motor twee dingen bedient:
   - scope 'rtg'  = de platform-brede eisen + het platformcontract (de eigenaar
     beheert die, met of zonder AI).
   - scope '<LEVERANCIERCODE>' = de eigen eisen + het eigen contract van een
     leverancier, school of andere partij, voor hun eigen mensen.

   De eigenaar (of een leverancier voor de eigen scope) kan de vereiste velden en
   de contracttekst aanpassen -- met de hand of met AI in gewone taal. Verandert de
   contracttekst, dan loopt het versienummer op en moet er opnieuw getekend worden
   (het oude handtekening-bewijs blijft staan). Een handtekening is getypte naam +
   akkoord + tijdstempel + een sha-256-vingerafdruk van (versie|tekst|naam|wie). */

// Wie het aangaat. 'guest' = de gratis gast. De eigenaar kan dit met AI
// verschuiven (bijv. paspoort ook voor gasten verplichten).
const ALLE_WIE = ['guest', 'rtg', 'lifestyle', 'business', 'rtf'];
// De pas-tiers reizen; voor hen BESTAAN geboortedatum, nationaliteit en paspoort
// als veld. Dat is iets anders dan ze vragen: wanneer dat gebeurt zegt het moment.
// RTF (foundation-gezinnen, vaak minderjarig) en gasten niet standaard; de
// eigenaar kan dat verschuiven ("maak paspoort ook verplicht voor RTF/gasten").
const PAS_WIE = ['rtg', 'lifestyle', 'business'];
const VELD_TYPES = ['text', 'email', 'tel', 'date', 'land', 'nummer', 'kyc'];

const DEFAULT_CONTRACT = require('./onboarding/contract');

function maakOnboarding({ db, save, crypto, accounts, anthropic, schoon, bewerkCollectie, verifieerGezin }) {
  function nu() { return new Date().toISOString(); }

  const { standaardVelden, standaardMoment, standaardScope } = require("./onboarding/standaard")({ ALLE_WIE, PAS_WIE, DEFAULT_CONTRACT, nu });

  const lezen = require('./onboarding/lezen')({ db, standaardScope, standaardMoment });
  // Alleen schrijvers initialiseren en migreren de opgeslagen scopes.
  function store() {
    if (!db.data.onboarding) db.data.onboarding = { scopes: {}, profielen: {} };
    if (!db.data.onboarding.scopes) db.data.onboarding.scopes = {};
    if (!db.data.onboarding.profielen) db.data.onboarding.profielen = {};
    if (!db.data.onboarding.scopes.rtg) db.data.onboarding.scopes.rtg = standaardScope();
    /* Migraties over de opgeslagen scopes. De scope staat in de database, dus een
       nieuwe standaardVelden() raakt een bestaande installatie niet vanzelf; wie
       hier iets verandert, schuift de bestaande scopes mee.
       1) De paspoort-controle vraagt nu expliciet de voorkant van het paspoort.
          Bestaande scopes met het oude standaardlabel schuiven mee; een eigen
          aangepast label van de eigenaar laten we staan.
       2) Velden hebben sinds deze ronde een moment ('nu' of 'later'). Een veld
          zonder moment krijgt het moment van het standaardveld met dezelfde id --
          anders zou een bestaande installatie telefoon, adres en paspoort tot in
          lengte van dagen in de poort na het inloggen blijven vragen. Een veld
          dat de eigenaar zelf een moment gaf blijft staan, en een veld dat de
          eigenaar zelf toevoegde kennen we niet en blijft dus bij de intake. */
    for (const sc of Object.values(db.data.onboarding.scopes)) lezen.normaliseerScope(sc);
    return db.data.onboarding;
  }
  // Een scope ophalen; onbekende leverancier-scope krijgt een eigen standaardset
  // (zodat elke leverancier/school de tool meteen kan gebruiken).
  function scopeVan(scope) {
    const s = store();
    if (!s.scopes[scope]) s.scopes[scope] = standaardScope();
    return s.scopes[scope];
  }
  function onboardingProfielVan(pid) {
    const s = store();
    if (!s.profielen[pid]) s.profielen[pid] = { velden: {}, ondertekend: {} };
    return s.profielen[pid];
  }
  // De sleutel van een profiel: het account, anders de (gast)sessiesleutel.
  function profielId(sess) { return (sess && sess.key) || 'onbekend'; }

  // Wat we al van iemand weten (uit het account/lidstaat) prefillt de intake.
  /* De lees/schrijf-acties voor het lid (status, intake opslaan, paspoort-meta,
     RTG Pay-poort, contract tekenen) draaien als submodule op dezelfde context;
     zie onboarding/lid.js. Ze worden hieronder na het opbouwen van ctx ingehaakt. */

  /* ---------- de config lezen en aanpassen (eigenaar / leverancier) ---------- */

  /* De beheer/AI-laag draait als submodule op een gedeelde context, een
     keer opgebouwd bij het opstarten. */
  const ctx = { db, save, crypto, accounts, anthropic, schoon, ...lezen,
    ALLE_WIE, PAS_WIE, VELD_TYPES, DEFAULT_CONTRACT,
    nu, standaardVelden, standaardMoment, standaardScope, store, scopeVan, profielVan: onboardingProfielVan, profielId };
  const { publiekeConfig, config, normaliseerVelden, zetConfig, aiPasAan, cannedVoorstel, ondertekenaars } = require('./onboarding/beheer')(ctx);
  // de lid-acties (status, intake, paspoort, RTG Pay-poort, tekenen)
  const { status, klaar, payGate, slaOp, bewaarPaspoort, teken } = require('./onboarding/lid')(ctx);
  const tekenVast = require('./onboarding/tekenvast')({ bewerkCollectie, verifieerGezin,
    maakLokaal: data => maakOnboarding({ db: { data }, save: () => {}, crypto, accounts, anthropic, schoon }) });
  // het inrichten: in één keer invullen wat de gegevenspoort anders per keer vraagt
  const { inrichtStatus, inrichtOp } = require('./onboarding/inrichten')(ctx);
  // meebouwen: het eerste Salon-bericht en het eigen bedrijf, met toestemming
  const { meebouwStatus, meebouwSalon, meebouwBedrijf, zetHaken } = require('./onboarding/meebouwen')(ctx);

  return { store, profielen: lezen.profielen, standaardScope, status, klaar, payGate, slaOp, bewaarPaspoort, teken, tekenVast, tekenGezinVast: tekenVast.gezin, config, zetConfig, aiPasAan, cannedVoorstel, ondertekenaars,
    inrichtStatus, inrichtOp, meebouwStatus, meebouwSalon, meebouwBedrijf, zetHaken,
    ALLE_WIE, PAS_WIE, VELD_TYPES };
}

module.exports = { maakOnboarding, DEFAULT_CONTRACT };
