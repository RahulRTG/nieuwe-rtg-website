/* Kern-module "bankregie": de geldinfrastructuur-knop van de boardroom. RTG
   draait vandaag op RTG Pay met de externe kaart-naad (server/betaal.js). De
   toekomst is de eigen RTG Bank als uitgevende partij. Deze module is de ENE
   knop waarmee dat geregeld is -- een schakelaar met DRIE standen:

     partner  -> alles clearet via de externe kaart-rails (Stripe/demo). Vandaag.
     hybride  -> beide naast elkaar: de eigen bank draait mee, de kaart-rails
                 blijven als terugval. De overgangsstand.
     eigen    -> uitsluitend de eigen RTG Bank; de kaart-rails staan uit.

   Twee zaken maken de knop veilig genoeg om ook echt aan te durven, en wonen in
   de zusterbestanden: de NOOD-FALLBACK (./nood: valt de eigen bank uit, dan
   clearet alles tijdelijk weer via de kaart-rails, wat de stand ook is) en de
   AUTORISATIE (./autorisatie: opschalen vergt vier ogen -- A vraagt aan, B
   bevestigt; afschalen mag altijd direct, een terugval blokkeer je nooit).

   Hier: de stand, de clearing-berekening en de leden-bank-schakelaar. De
   tarieven, de spaarrente en de rood-staan-ruimte staan in ./instellingen; wat
   er is VASTGELEGD over wat RTG mag in ./vergunning.
   maakBankregie(state) volgt het vaste kern-patroon. */

const BEV = require('../bevoegdheid');

const MODI = ['partner', 'hybride', 'eigen'];
const RANG = { partner: 0, hybride: 1, eigen: 2 };
const NOOD_DREMPEL = 3;            // zoveel mislukte eigen-clearings achter elkaar -> automatisch nood
const AUTORISATIE_MS = 10 * 60 * 1000; // de tweede persoon heeft tien minuten
const normaliseer = require('./stand')({ MODI });

function maakBankregie({ db, save, bijeen, tegoed = () => ({ centen: 0, rekeningen: 0 }) }) {
  /* BEVESTIGING PAS NA BESLUIT EN UITVOERINGSSPOOR. Een gewone bundel
     stelde JSON-opslag uit: HTTP 200 kon gevolgd worden door een procescrash
     waarna besluit EN audit verdwenen. De kritieke ingresspoort bewaart alleen
     de toestemming vooraf, niet dit uitvoeringsresultaat.

     Wacht de auditcallback af binnen dezelfde duurzame bundel en laat fouten
     door. Dit is GEEN rollbacktransactie: bijeen rondt opslag ook in finally
     af. Een fout betekent geen bevestigde uitkomst, niet dat RAM of een reeds
     geschreven noodfallback teruggedraaid is. De SSE-sync blijft erbuiten. */
  const besluit = async (doe, audit) => bijeen(async () => {
    const r = doe();
    if (audit && r && !r.error) {
      const fout = await audit(r);
      if (fout && fout.error) return fout;
    }
    return r;
  }, { duurzaam: true });
  function d() {
    if (!db.data.bankregie || typeof db.data.bankregie !== 'object') db.data.bankregie = {};
    return normaliseer(db.data.bankregie);
  }

  /* Lezen gebruikt een genormaliseerde kopie. Zo wordt een zuivere status- of
     walletvraag geen opslagmutatie wanneer een oude kast deze configuratie nog
     niet heeft; echte wijzigingen blijven via d() lopen. */
  function kijk() {
    const bron = db.data.bankregie;
    return normaliseer(bron && typeof bron === 'object' && !Array.isArray(bron) ? { ...bron } : {});
  }

  const modus = () => kijk().modus;
  const operationeel = () => kijk().operationeel === true;
  const spaarrenteBp = () => kijk().spaarrenteBp;
  const roodLimietStandaard = () => kijk().roodLimietCenten;
  const ibanParams = () => ({ ...kijk().iban });
  const tarief = naam => Math.max(0, Math.round(Number(kijk().tarieven[naam]) || 0));
  const kenmerk = () => 'AUT' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ledenAan = () => kijk().ledenAan === true;
  /* De twee plafonds als EEN antwoord. Wie ze los opvraagt, vergeet er een. */
  const plafonds = () => ({ walletCenten: kijk().walletPlafondCenten, puntenCenten: kijk().puntenTegoedMaxCenten });

  // de INGESTELDE clearing (los van nood): wat de gekozen stand zou doen
  function clearingConfig() {
    const b = kijk();
    const m = b.operationeel ? b.modus : 'partner';
    return { modus: m, eigen: m === 'eigen' || m === 'hybride', kaart: m === 'partner' || m === 'hybride' };
  }
  // de EFFECTIEVE clearing: in nood forceren we de kaart-rails, wat de stand ook is
  function clearing() {
    if (kijk().nood.actief) return { modus: 'nood', eigen: false, kaart: true, nood: true };
    return { ...clearingConfig(), nood: false };
  }

  // de rauwe uitvoerders (intern; de autorisatie-laag roept ze aan bij opschaling)
  function _modusZet(m, wie) {
    if (!MODI.includes(m)) return { status: 400, error: 'Kies partner, hybride of eigen.' };
    if (m !== 'partner' && !operationeel()) return { status: 409, error: 'De eigen bank is nog niet operationeel; zet hem eerst aan.' };
    /* DE GRENDEL DIE ER NIET WAS. Zodra de eigen rails meeclearen (hybride en
       eigen allebei) doet RTG de betaaldienst zelf, en daar is een vergunning
       voor nodig. Zonder vastgelegde vergunning kwam je met twee klikken en een
       tweede paar ogen in een stand waarin het huis zich als betaaldienst
       gedraagt. Vier ogen bewaakt of het BEDOELD is; dit bewaakt of het MAG, en
       dat is een andere vraag die niemand stelde. Afschalen loopt hier niet
       langs -- terug naar partner mag altijd. */
    if (m !== 'partner') {
      const v = d().vergunning;
      if (!v || !BEV.RANG[v.soort]) return { status: 409, error: 'Zonder vastgelegde vergunning clearen de eigen rails niet. Leg eerst de vergunning vast.' };
      if (Number.isFinite(v.tot) && v.tot < Date.now()) return { status: 409, error: 'De vastgelegde vergunning is verlopen.' };
    }
    const oud = d().modus;
    d().modus = m; save();
    return { ok: true, modus: m, oud, wie: wie || 'boardroom' };
  }
  function _operationeelZet(aan, wie) {
    d().operationeel = aan === true;
    let teruggevallen = false;
    if (!d().operationeel && d().modus !== 'partner') { d().modus = 'partner'; teruggevallen = true; }
    save();
    return { ok: true, operationeel: d().operationeel, modus: d().modus, teruggevallen, wie: wie || 'boardroom' };
  }

  const ctx = { d, kijk, save, MODI, RANG, AUTORISATIE_MS, NOOD_DREMPEL, operationeel, _modusZet, _operationeelZet, clearing, kenmerk };
  const nood = require('./nood')(ctx);
  const aut = require('./autorisatie')(ctx);
  /* Wat er is vastgelegd over wat RTG zelf mag, en welke partnerrails
     meedraaien: ./vergunning. Dat is een REGISTRATIE en geen knop -- vandaar
     naast de knop en niet erin. */
  const verg = require('./vergunning')(ctx);
  /* Wie bewaart het geld van een lid (A, B of C): ./geldmodel. */
  const model = require('./geldmodel')({ d, kijk, save, tegoed });
  /* De spaarrente, de rood-staan-ruimte en de tarieven: ./instellingen. Wat de
     bank REKENT, naast wat de bank IS. */
  const inst = require('./instellingen')(ctx);
  const vergunning = verg.vergunning;
  const partnerRails = verg.partnerRails;

  // de leden-bank live zetten (zichtbaar in de app). Geen clearing-opschaling,
  // dus geen vier-ogen; wel altijd in het auditlog vanuit de route.
  function ledenZet({ aan, wie }) {
    if (aan === true && model.geldmodel() !== 'partner')
      return { status: 409, error: 'De RTG Rekening past alleen bij geldmodel A (een partner bewaart het geld).' };
    d().ledenAan = aan === true; save(); return { ok: true, ledenAan: d().ledenAan, wie: wie || 'boardroom' };
  }

  function overzicht() {
    const b = kijk();
    return { status: 200, modus: b.modus, modi: MODI.slice(), operationeel: b.operationeel, ledenAan: b.ledenAan,
      clearing: clearing(), clearingConfig: clearingConfig(), nood: { ...b.nood }, mislukt: b.mislukt,
      autorisatie: aut.pub(b.autorisatie), spaarrenteBp: b.spaarrenteBp, spaarrentePct: b.spaarrenteBp / 100,
      roodLimietCenten: b.roodLimietCenten, tarieven: { ...b.tarieven }, iban: { ...b.iban },
      plafonds: plafonds(), geldmodel: model.geldmodelBeeld(),
      vergunning: vergunning(), partnerRails: partnerRails() };
  }

  return {
    MODI: MODI.slice(),
    bankModus: modus, bankOperationeel: operationeel, bankClearing: clearing, bankClearingConfig: clearingConfig,
    bankSpaarrenteBp: spaarrenteBp, bankRoodStandaard: roodLimietStandaard, bankIbanParams: ibanParams, bankTarief: tarief,
    bankVergunning: vergunning, bankPartnerRails: partnerRails,
    bankVergunningZet: verg.vergunningZet, bankPartnerRailZet: verg.partnerRailZet,
    bankTerugstorting: model.terugstorting, bankNieuwSaldoDicht: model.nieuwSaldoDicht,
    bankGeldmodelZet: ({ audit, ...invoer }) => besluit(() => model.geldmodelZet(invoer), audit),
    // de knop, nu via vier-ogen bij het opschalen
    bankModusZet: ({ modus: m, wie, audit }) => besluit(() => aut.aanvraag({ actie: 'modus', modus: m, door: wie }), audit),
    bankDraai: ({ wie, audit } = {}) => besluit(() => aut.aanvraag({ actie: 'draai', door: wie }), audit),
    bankOperationeelZet: ({ aan, wie, audit }) => besluit(() => aut.aanvraag({ actie: aan ? 'operationeel-aan' : 'operationeel-uit', door: wie }), audit),
    bankDraaiTerug: ({ wie, audit } = {}) => besluit(() => _modusZet(MODI[Math.max(RANG[d().modus] - 1, 0)], wie), audit),
    bankAutoriseerBevestig: aut.bevestig, bankAutoriseerStatus: aut.status, bankAutoriseerAnnuleer: aut.annuleer,
    // nood-fallback
    bankNoodMeld: ({ reden, wie, audit } = {}) => besluit(() => nood.noodMeld({ reden, wie }), audit),
    bankNoodHerstel: ({ wie, audit } = {}) => besluit(() => nood.noodHerstel({ wie }), audit), bankClearingMislukt: nood.clearingMislukt, bankClearingGelukt: nood.clearingGelukt,
    // leden-bank live
    bankLedenAan: ledenAan,
    bankLedenZet: ({ aan, wie, audit } = {}) => besluit(() => ledenZet({ aan, wie }), audit),
    bankPlafonds: plafonds,
    bankInstellingenZet: ({ audit, ...invoer } = {}) => besluit(() => inst.instellingenZet(invoer), audit),
    bankregieOverzicht: overzicht
  };
}

module.exports = { maakBankregie, MODI };
