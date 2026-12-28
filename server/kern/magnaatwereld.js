/* Magnaat Wereld: de veilige spelbrug tussen de echte RTG-functiecatalogus en
   een realistische kantoor-/ondernemersgame.

   Belangrijkste grens: een spelopdracht roept NOOIT een productie-endpoint aan.
   Elke functie wordt vertaald naar een trainingskopie met synthetische data.
   Daardoor kan iedere RTG-functie wel als spelmechaniek worden geoefend, zonder
   betalingen, berichten, identiteitschecks of partnerwerk echt uit te voeren.

   De Future Engine kijkt naar ontbrekende combinaties in de catalogus en legt
   voorstellen in de controlekamer. Hij mag voorstellen en testplannen maken;
   alleen een mens kan een voorstel naar test of pilot zetten. Ook een pilot
   blijft een Magnaat-sandbox en wijzigt nooit zelfstandig productiecode. */

const VERSIE = 5;
const DAG = 24 * 60 * 60 * 1000;
const DIENST_BONUS = { xp: 300, virtueelBudget: 25000, reputatie: 3 };
/* De melding van de 18+-grens, in de woorden van Magnaat: wat er niet gebeurt en wat eraan te doen is. */
const GEEN_OPBOUW = 'Xp, niveau en reputatie bouw je pas op als RTG je identiteitsbewijs heeft gezien en je 18 of ouder bent; het dossier zelf telt gewoon.';
const { nu: klokNu } = require('../lib/klok');


const { STEDEN, WERELDGEBEURTENISSEN } = require('./magnaatwereld/werelddata');
const { KANTOORWERKPROCESSEN } = require('./magnaatwereld/werkprocesdata');

module.exports = ({
  db, save, bewerkCollectie = null, crypto, functies,
  partnerstudio = null, codenaamVan = null, sseToCustomer = null, progressieMag = null
}) => {
  /* DE 18+-GRENS (CLAUDE.md, server/kern/spellen/grens.js). Xp, niveau en
     reputatie bewaren een prestatie buiten het potje, en die bestaan alleen
     voor wie volwassen() haalt. Onder de grens is elk dossier gewoon speelbaar;
     er wordt alleen niets van opgebouwd. Zonder bedrading faalt hij dicht. */
  const magOpbouwen = (key) => typeof progressieMag === 'function' && progressieMag(key) === true;
  const bouwOp = (key, p, xp, reputatie) => {
    if (!magOpbouwen(key)) return false;
    p.xp += xp; p.reputatie = Math.min(100, p.reputatie + reputatie);
    return true;
  };
  const nu = klokNu;
  const id = voor => voor + '-' + crypto.randomBytes(6).toString('hex');
  const tekst = (v, max = 300) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, max);
  const alleFuncties = Array.isArray(functies && functies.FUNCTIES) ? functies.FUNCTIES : [];
  const { graaf, werkprocessen, publiekeCapabilityGraph, verversCapabilityGraph } = require('./magnaatwereld/capability-laag')({
    functies, KANTOORWERKPROCESSEN, state, id, nu, log,
    controleVan: () => controle, boardroomControleContext: actor => boardroomControleContext(actor)
  });

  const eigen = require('./eigencollectie')({ db, domein: 'kern/magnaatwereld', bezit: { magnaatWereld: 'kaart' } });
  function state() { return vorm(eigen.bak('magnaatWereld')); }
  state.kijk = () => vorm({ ...eigen.kijk('magnaatWereld') }); // kijken legt geen wereld aan
  function vorm(s) {
    s.versie = VERSIE;
    if (!s.laatsteScan) s.laatsteScan = 0;
    if (!s.spelers || typeof s.spelers !== 'object') s.spelers = {};
    if (!Array.isArray(s.voorstellen)) s.voorstellen = [];
    if (!Array.isArray(s.logboek)) s.logboek = [];
    if (!s.functieStatistiek || typeof s.functieStatistiek !== 'object') s.functieStatistiek = {};
    if (!s.capabilitySnapshot || typeof s.capabilitySnapshot !== 'object') s.capabilitySnapshot = null;
    return s;
  }

  /* De projectie van de economie blijft onderdeel van dezelfde geïsoleerde
     spelstaat, zodat een missie de bedrijfsvoering kan beïnvloeden zonder ooit
     orders, betalingen of andere productiedata van RTG aan te raken. Het
     journaal -- het bewijs eronder -- staat sinds ronde A1 in een eigen
     collectie van de economische motor; daarom gaat `db` mee. */
  const economie = require('./magnaat-oefeneconomie')({ wereldState: state, save, db });
  const trainingslobbies = require('./magnaat-trainingslobby')({
    db, save, bewerkCollectie, crypto, partnerstudio, codenaamVan, sseToCustomer
  });

  const { catalogus, opId } = require('./magnaatwereld/catalogus')({
    alleFuncties
  });

  function speler(key) {
    key = tekst(key, 100);
    const s = state();
    if (!s.spelers[key]) s.spelers[key] = { xp: 0, reputatie: 50, virtueelBudget: 250000, taken: [], gestart: nu() };
    const p = s.spelers[key];
    if (!Array.isArray(p.taken)) p.taken = [];
    return p;
  }

  function log(soort, actor, detail) {
    const rij = state().logboek;
    rij.unshift({ id: id('log'), soort, actor: tekst(actor, 100) || 'systeem', detail: tekst(detail, 400), at: nu() });
    if (rij.length > 300) rij.length = 300;
  }

  const controle = require('./magnaat-controle')({
    wereldState: state, getGraph: () => graaf(), save, crypto, nu
  });

  const { lidControleContext, boardroomControleContext, deuren: controledeuren } = require('./magnaatwereld/controledeuren')({
    controle, spelers: () => state.kijk().spelers, tekst
  });

  const { gebeurtenisVandaag, publiekeDienst, zorgDienst, maakDossier, werkDienstBij } = require('./magnaatwereld/dagdienst')({
    crypto, nu, DAG, STEDEN, WERELDGEBEURTENISSEN, catalogus, opId, DIENST_BONUS, tekst, log, save, bouwOp
  });

  const { publiekeTaak, publiekeSpeler } = require('./magnaatwereld/taakbeeld')({
    publiekeDienst
  });

  const { registreerUitkomst, voorstelPubliek, scan, beslis } = require('./magnaatwereld/voorstellen')({
    state, opId, nu, id, log, DAG, graaf, publiekeCapabilityGraph, verversCapabilityGraph, alleFuncties, save, tekst
  });

  const { taakStart, kiesKantoor, werkprocesStart } = require('./magnaatwereld/taakstart')({
    opId, tekst, controle, speler, zorgDienst, publiekeTaak, publiekeDienst, maakDossier, id, nu, log, save, publiekeSpeler, graaf, werkprocessen
  });

  const { taakActie, taakAntwoord, taakHandeling } = require('./magnaatwereld/taakuitvoering')({
    nu, bouwOp, GEEN_OPBOUW, economie, log, registreerUitkomst, werkDienstBij, DIENST_BONUS, speler, tekst, publiekeTaak, publiekeSpeler, save
  });

  const wereldbeelden = require('./magnaatwereld/wereldbeeld')({
    publiekeSpeler, nu, DAG, gebeurtenisVandaag, STEDEN, alleFuncties, catalogus, graaf, economie, controle, boardroomControleContext, publiekeCapabilityGraph, voorstelPubliek
  });
  const wereld = () => wereldbeelden.wereld(state.kijk());
  const kantoorStatus = () => wereldbeelden.kantoorStatus(state.kijk());

  function overzicht(key) {
    scan('Future Engine');
    const p = speler(key);
    zorgDienst(key, p);
    return {
      ok: true,
      speler: publiekeSpeler(p),
      catalogus,
      capabilityGraph: publiekeCapabilityGraph(),
      wereld: wereld(),
      partnerWereld: partnerstudio ? partnerstudio.publiekeWereld() : { naam: 'Magnaat Partnerwereld', bedrijven: [], aantal: 0,
        regel: 'Officiële partnerbedrijven verschijnen hier na menselijke RTG-goedkeuring.' },
      teamkamers: trainingslobbies.mijn(key).kamers,
      economie: economie.overzicht(key),
      controle: controle.korteSamenvatting(lidControleContext(key)),
      futureLab: state().voorstellen.map(voorstelPubliek),
      spelbrug: {
        versie: VERSIE,
        functies: catalogus.length,
        regel: 'Alle acties gebruiken synthetische data in een trainingskopie. Geen productie-endpoint wordt aangeroepen.',
        niveaus: { groen: 'lage impact, nog steeds sandbox', geel: 'persoons- of partnercontext, uitsluitend synthetisch', rood: 'geld, identiteit of regie; alleen oefenen' }
      }
    };
  }

  const { partnerTrainingStart, partnerTrainingAntwoord } = require('./magnaatwereld/partnertraining')({
    partnerstudio, speler, bouwOp, GEEN_OPBOUW, publiekeSpeler, log, save
  });

  // De eerste scan gebeurt vanzelf bij het starten van de applicatie. Dedupe op
  // sleutel maakt dit herstartveilig en voorkomt telkens nieuwe voorstellen.
  scan('Future Engine', !state().laatsteScan);

  return { magnaatWereld: {
    partnerstudio,
    overzicht, taakStart, taakAntwoord, taakHandeling, taakActie,
    werkprocesStart, kiesKantoor, scan, beslis, kantoorStatus, wereld, catalogus,
    partnerTrainingStart, partnerTrainingAntwoord,
    teamkamerMijn: (key, id) => trainingslobbies.mijn(key, id),
    teamkamerMaak: (key, invoer, idem) => trainingslobbies.maak(key, invoer, idem),
    teamkamerDeelnemen: (key, code) => trainingslobbies.deelnemen(key, code),
    teamkamerCode: (key, id) => trainingslobbies.roteerCode(key, id),
    teamkamerCodeIntrek: (key, id) => trainingslobbies.intrekCode(key, id),
    teamkamerRol: (key, id, rolId, revisie) => trainingslobbies.kiesRol(key, id, rolId, revisie),
    teamkamerStart: (key, id, revisie, commandoId) => trainingslobbies.start(key, id, revisie, commandoId),
    teamkamerActie: (key, id, invoer) => trainingslobbies.actie(key, id, invoer),
    teamkamerBedien: (key, id, actie, revisie, commandoId) => trainingslobbies.bedien(key, id, actie, revisie, commandoId),
    economieBeslis: (key, invoer, idem) => economie.beslis(key, invoer, idem),
    economieAnalyse: (key, invoer) => economie.analyse(key, invoer),
    economieVolgendeDag: (key, commandoId) => economie.volgendeDagAsync(key, commandoId),
    economieSchok: (key, schokId) => economie.kiesSchok(key, schokId),
    ...controledeuren,
    capabilityGraph: () => publiekeCapabilityGraph()
  } };
};
