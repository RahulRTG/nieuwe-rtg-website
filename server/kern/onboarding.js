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

  /* Elk veld draagt zijn MOMENT: wanneer we het vragen.
       'nu'    bij de intake, want zonder dit kan het huis je niet binnenlaten.
               Meer dan naam, e-mailadres en geboortedatum is dat niet -- precies
               de vier dingen van een gratis account (het wachtwoord is de
               vierde, zie kern/aanmeldgesprek-aanmeld.js).
       'later' pas op het moment dat een handeling erom vraagt, met een eerlijk
               waarom erbij (kern/gegevenspoort.js). Tot die tijd vragen we het
               niet -- ook niet "voor de zekerheid" in de poort na het inloggen.
     Het paspoort is de uitzondering die het gedrag houdt dat het had: het staat
     op 'later', maar zodra de pas of RTG Pay erom vraagt (paspoortVerplicht in
     onboarding/lid.js) is dat moment nu.

     EN NATIONALITEIT WORDT NERGENS GEVRAAGD, met opzet. Hij staat hier op
     'later', maar er is geen enkele handeling die erom vraagt -- nagetrokken in
     de hele vlucht- en grensstapel: server/kern/luchthaven/* en
     server/kern/marechaussee.js noemen het woord niet eens. Een veld uitvragen
     dat niets leest is precies wat dit huis verbiedt, dus er staat ook geen
     poort voor in kern/gegevenspoort.js. Wat hem WEL vult is de
     identiteitscontrole bij goedkeuren (server/routes/office/verificaties.js ->
     member_state.nationaliteit); daar leest kern/rtgid.js, kern/paspoort.js en
     middleware/functieschakelaars.js hem uit. Komt er ooit een handeling die
     hem echt nodig heeft (een maatschappij die de passagier aanmeldt), dan
     hoort hij in kern/gegevenspoort.js met een eerlijk waarom -- en nergens
     anders. */
  function standaardVelden() {
    return [
      { id: 'naam', label: 'Volledige naam', type: 'text', voorWie: [...ALLE_WIE], moment: 'nu' },
      { id: 'email', label: 'E-mailadres', type: 'email', voorWie: [...ALLE_WIE], moment: 'nu' },
      { id: 'telefoon', label: 'Telefoonnummer', type: 'tel', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'adres', label: 'Straat en huisnummer', type: 'text', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'postcode', label: 'Postcode', type: 'text', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'woonplaats', label: 'Woonplaats', type: 'text', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'land', label: 'Land', type: 'land', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'geboortedatum', label: 'Geboortedatum', type: 'date', voorWie: [...PAS_WIE], moment: 'nu' },
      { id: 'nationaliteit', label: 'Nationaliteit', type: 'text', voorWie: [...PAS_WIE], moment: 'later' },
      { id: 'paspoort', label: 'Voorkant van je paspoort', type: 'kyc', voorWie: [...PAS_WIE], moment: 'later' }
    ];
  }
  /* Het moment van een standaardveld, een keer afgeleid uit de lijst hierboven
     zodat er maar een plek is die het weet: de migratie en het normaliseren van
     een voorstel lezen hem hier, niet uit een eigen kopie. */
  const STD_MOMENT = new Map(standaardVelden().map(v => [v.id, v.moment]));
  function standaardMoment(id) { return STD_MOMENT.get(id) || null; }
  function standaardScope() {
    return { velden: standaardVelden(), contract: { versie: 1, titel: 'RTG-lidmaatschaps- en reisovereenkomst', tekst: DEFAULT_CONTRACT, bijgewerkt: nu() } };
  }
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

  return { store, standaardScope, status, klaar, payGate, slaOp, bewaarPaspoort, teken, tekenVast, tekenGezinVast: tekenVast.gezin, config, zetConfig, aiPasAan, cannedVoorstel, ondertekenaars,
    inrichtStatus, inrichtOp, meebouwStatus, meebouwSalon, meebouwBedrijf, zetHaken,
    ALLE_WIE, PAS_WIE, VELD_TYPES };
}

module.exports = { maakOnboarding, DEFAULT_CONTRACT };
