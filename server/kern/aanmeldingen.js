/* Kern-module "aanmeldingen": de historische aanmelding voor een pas, per pas geheel
   geautomatiseerd -- BEHALVE de beslissing. Alles wat een mens vroeger met de
   hand deed rond een nieuwe aanmelding (de eerste berichten, de onboarding-uitleg,
   de rondleiding door het systeem, de uitleg over de RTFoundation, en de uitleg
   over veiligheid en privacy) verzorgt de AI nu automatisch, in de toon van de
   pas. RTG-personeel doet alleen nog het ENE dat een mens hoort te doen:
   accepteren of afwijzen.

   Harde regel (uit de merkregels): de AI belooft of verleent NOOIT zelf toegang
   tot de Lifestyle- of Business Pass. Die passen komen uitsluitend na menselijke
   goedkeuring. Daarom kent dit systeem maar EEN manier om een aanmelding toe te
   kennen: beslis() met een menselijke naam. Er is geen automatische toekenning.
   RTG Pass mag door iedereen worden aangevraagd (na de AI-intake), maar ook die
   aanvraag legt de app netjes op de stapel; het personeel zet de definitieve
   ja of nee. Opslag: de collectie aanmeldingen.

   De expliciet vrijgegeven nieuwe abonnementsroute voegt versiegebonden
   klantinstemming en aantoonbare betaling toe. RTG/Lite kennen daar automatische
   toelating; Business/Lifestyle houden het menselijke besluit. De oude route
   en bestaande rechten worden niet stilzwijgend gemigreerd. */

const { PASSEN, REIS } = require('./aanmeldingen/catalogus');

module.exports = ({ db, save, crypto, schoon, geldPasprijzen, accounts, meldLid, meldKantoor, bewerkCollectie,
  betaal, betaalWaarheid, abonnementenBeschikbaar = false,
  abonnementenBedieningBeschikbaar = abonnementenBeschikbaar, abonnementReturnUrl }) => {
  const nu = () => new Date(require('../lib/klok').nu()).toISOString();
  const zelfservice = abonnementenBeschikbaar === true && !!betaal && !!betaalWaarheid && !!abonnementReturnUrl;
  const rid = () => crypto.randomBytes(4).toString('hex');
  const kap = (t, n) => schoon(String(t == null ? '' : t), n || 200);
  const eur = c => Math.round(c) / 100;

  const eigen = require('./eigencollectie')({ db, domein: 'kern/aanmeldingen', bezit: { aanmeldingen: 'lijst', lidmaatschapBetalingen: 'lijst', aanmeldingOntvangsten: 'kaart' } });
  function A() { return eigen.bak('aanmeldingen'); }
  function B() { return eigen.bak('lidmaatschapBetalingen'); }

  /* Het betaalschema (de 12 maandtermijnen met de 30%-foundation-split en het
     kantooroverzicht) draait als submodule op dezelfde context; zie
     aanmeldingen/betaalschema.js. */
  const { startBetalingen, betalingen, verlengLidmaatschap, zegOpLidmaatschap, trekOpzeggingIn, contracten } = require('./aanmeldingen/betaalschema')({ B, geldPasprijzen, rid, nu, eur, PASSEN, db, save, bewerkCollectie });
  /* De ondernemersintake en de automatische bedrijfsprovisioning na de
     eerste voldane termijn; zie aanmeldingen/bedrijf.js. */
  const bedrijfMod = require('./aanmeldingen/bedrijf')({ db, save, kap, nu, accounts, bewerkCollectie });
  const vind = id => A().find(a => a.id === String(id || ''));

  /* De aanvraagkant staat apart: hoe een aanmelding ONTSTAAT en hoe hij eruit
     ziet. Zie ./aanmeldingen/aanvraag.js. */
  const aanvraagCtx = { A, PASSEN, REIS, accounts, bedrijfMod, kap, nu, rid, save };
  const { normaliseer, bouwReis, beeld, aanvraag, lijst } = require('./aanmeldingen/aanvraag')(aanvraagCtx);
  const bedoeling = require('./aanmeldingen/bedoeling')({ eigen, accounts, bewerkCollectie, normaliseer,
    maakAanvraag: rij => require('./aanmeldingen/aanvraag')({ ...aanvraagCtx,
      A: () => rij, rid: () => crypto.randomUUID(), save() {} }).aanvraag });

  function een(id) { const a = vind(id); return a ? { ok: true, aanmelding: beeld(a) } : { status: 404, error: 'Deze aanmelding bestaat niet.' }; }

  /* De ENE menselijke handeling: accepteren of afwijzen. Vereist een naam (wie
     beslist), zodat een besluit nooit anoniem is -- en zodat de AI dit pad niet
     kan nabootsen. Toegang tot Lifestyle/Business ontstaat UITSLUITEND hier. */
  // Het menselijke besluit (accepteren/afwijzen, en het optillen van de pas)
  // staat in ./aanmeldingen/besluit.js; zie de kop daar waarom apart.
  const { beslis } = require('./aanmeldingen/besluit')({ vind, beeld, kap, nu, accounts, save, startBetalingen, PASSEN,
    zelfservice, organisatieVoor: require('./tenant/lezen')({ db }).haal });
  const automatisch = require('./aanmeldingen/abonnementen')({ db, accounts, bewerkCollectie, betaal, betaalWaarheid,
    beschikbaar: zelfservice, bedieningBeschikbaar: abonnementenBedieningBeschikbaar, returnUrl: abonnementReturnUrl, nu,
    provisioneer: id => bedrijfMod.provisioneerAutomatisch(id) });

  /* Seam voor de AI-laag: mag deze PAS automatisch worden toegekend? Nooit, voor
     geen enkele pas. Zo kan geen assistent per ongeluk toegang beloven.

     Let op het verschil met de provisioning-knop in kern/onderneming/regie.js:
     die gaat over het klaarzetten van een ZAAK, en dat is operationeel werk.
     Een PAS is toegang tot RTG zelf en blijft mensenwerk, in elke stand van
     die knop. Wie die twee door elkaar haalt, zet de merkregel uit met een
     schuifje dat over iets anders leek te gaan. */
  function magAutomatischToekennen(pas) { return false; }

  /* Een termijn aftekenen als voldaan (administratieve bevestiging door een
     mens, geen betaalclaim); de eerste voldane termijn van een geaccepteerde
     ondernemersaanmelding zet de zaak automatisch klaar. */
  function termijnVoldaan(id, maand, door) {
    const a = vind(id); if (!a) return { status: 404, error: 'Deze aanmelding bestaat niet.' };
    return bedrijfMod.termijnVoldaan(B, a, maand, door);
  }

  /* De zaak klaarzetten OP ID, voor de provisioning-knop van de boardroom
     (kern/onderneming/regie.js, stand 'automatisch'). Hij zoekt de echte
     aanmelding op en geeft die door aan dezelfde provisioning die het
     personeel anders in gang zet: bedrijfMod.provisioneer MUTEERT de
     aanmelding (a.gezaakt) en is daarmee idempotent. Een nagemaakt object
     doorgeven zou die idempotentie stilletjes breken -- dan stond er bij een
     tweede aanroep een tweede zaak. */

  // De zaak klaarzetten: ./aanmeldingen/klaarzetten.js (stond op de NOG-lijst).
  const klaarzetten = require('./aanmeldingen/klaarzetten')({ A, bedrijfMod });

  /* WAT EEN LID ZELF MAG: zijn eigen lidmaatschap zien en opzeggen. Twee
     bestanden, omdat lezen en een verbintenis veranderen twee soorten werk zijn
     (./aanmeldingen/lidabonnement.js en -opzeg.js). Ze draaien op dezelfde
     contracten en hetzelfde betaalschema als het kantoor -- er komt geen tweede
     motor naast, alleen een tweede deur ervoor. */
  // De ledenpoort leest dit ook bij een leeg account. Alleen kijken: een
  // ontbrekende lijst aanmaken is in PostgreSQL al een onbevestigde mutatie.
  // A/B blijven de schrijftoegangen voor aanvraag en betaalschema.
  const lidAbonnementLezer = require('./aanmeldingen/lidabonnement')({
    A: () => eigen.kijk('aanmeldingen'), B: () => eigen.kijk('lidmaatschapBetalingen'), contracten, PASSEN, eur,
    wordtGast: () => naarGast.vanzelfOpEinde() });
  const isGast = id => (accounts.getUserById(Number(id)) || {}).tier === 'guest';
  const lidAbonnementOpzeg = require('./aanmeldingen/lidabonnement-opzeg')({
    contracten, zegOpLidmaatschap, lezer: lidAbonnementLezer, isGast, intrekVoorbeeld: (id, c) => intrek.intrekVoorbeeld(id, c) });
  const aanLid = (k, n) => (typeof meldLid === 'function' ? meldLid(k, n) : null);
  // naar gast: ./aanmeldingen/naargast.js (besluit C5)
  const { naarGast } = require('./aanmeldingen/naargast')({ db, save, A, B, contracten, accounts,
    zegOpZelf: lidAbonnementOpzeg.zegOpZelf, meldLid: aanLid, nu,
    PASSEN, datum: lidAbonnementLezer.datum });
  // de opzegging intrekken tot de einddatum: ./aanmeldingen/lidabonnement-intrek.js
  const intrek = require('./aanmeldingen/lidabonnement-intrek')({ contracten, lezer: lidAbonnementLezer, trekOpzeggingIn, nu, PASSEN,
    A: () => eigen.kijk('aanmeldingen'), B: () => eigen.kijk('lidmaatschapBetalingen'), accounts, isGast, naarGast, meldLid: aanLid,
    meldKantoor: n => (typeof meldKantoor === 'function' ? meldKantoor(n) : null) });
  const lidAbonnement = {
    mijn: lidAbonnementLezer.mijn,
    opzegVoorbeeld: lidAbonnementOpzeg.opzegVoorbeeld,
    zegOpZelf: lidAbonnementOpzeg.zegOpZelf, trekInZelf: intrek.trekInZelf,
    /* De kale contractstand, voor de poortwachter. Zie de kop van
       ./aanmeldingen/lidabonnement.js bij `stand`: hij geeft het contract zelf
       en leidt niets af, want wat "lopend" betekent hoort op een plek te staan. */
    stand: lidAbonnementLezer.stand
  };

  // het kantoor doet iets, de aanvrager hoort het: ./aanmeldingen/bericht.js
  const bericht = require('./aanmeldingen/bericht')({ vind, PASSEN, meldLid: aanLid });
  klaarzetten.bewijsTekenId = bericht.met(klaarzetten.bewijsTekenId, bericht.gezien);
  klaarzetten.bewijsWeigerId = bericht.met(klaarzetten.bewijsWeigerId, bericht.geweigerd);
  const mijnAanmeldingen = require('./aanmeldingen/mijn')({ A: () => eigen.kijk('aanmeldingen'), PASSEN, bewijsStand: bedrijfMod.bewijsStand });

  return { aanmeldingen: Object.assign({ aanvraag, lijst, een, betalingen, zegOpLidmaatschap, contracten, mijnAanmeldingen,
    beslis: bericht.met(beslis, bericht.besluit), verlengLidmaatschap: bericht.met(verlengLidmaatschap, bericht.verlengd),
    termijnVoldaan: bericht.met(termijnVoldaan, bericht.zaakKlaar), magAutomatischToekennen, PASSEN, lidAbonnement, naarGast, automatisch }, klaarzetten, bedoeling) };
};
