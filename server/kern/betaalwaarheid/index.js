/* De RTG Payment Truth: één duurzame, provider-onafhankelijke staat per
   economische betaling. De browser kan starten en kijken, maar nooit zelf
   "betaald" zetten. Elke overgang krijgt een hash naar de vorige gebeurtenis;
   provider-id's en idempotentiesleutels blijven blijvend vindbaar. */
'use strict';

const { STATUS, providerStatus, mag, definitiefBetaald, stapVan } = require('./staten');
const { eigenVeld } = require('../util');
const beeld = require('./beeld');
const { datum: klokDatum } = require('../../lib/klok');

module.exports = function maakBetaalWaarheid({ d, save, crypto, betaal, nu, log, ververs, vast: legVast }) {
  const nuIso = nu || (() => klokDatum().toISOString());
  const afhandelaars = new Map();
  const startcontroles = new Map();

  /* Opzoeken, tellen en nalopen (doos) maakt niets aan; de kaart ontstaat bij de eerste betaling (./aanmaken.js). */
  const eigen = require('../eigencollectie')({ db: { get data() { return d(); } }, domein: 'kern/betaalwaarheid',
    bezit: { betaalWaarheid: 'kaart', betaalWaarheidMeldingen: 'kaart' } });
  const doos = () => eigen.kijk('betaalWaarheid');
  const hash = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
  const idVan = (actor, idem) => 'BW-' + hash(String(actor) + '|' + String(idem)).slice(0, 20).toUpperCase();

  function gebeurtenis(r, soort, extra) {
    if (!Array.isArray(r.gebeurtenissen)) r.gebeurtenissen = [];
    const vorig = r.gebeurtenissen.length ? r.gebeurtenissen[r.gebeurtenissen.length - 1].zegel : 'BEGIN';
    const basis = Object.assign({ nr: r.gebeurtenissen.length + 1, at: nuIso(), soort,
      status: r.status, vorig }, extra || {});
    basis.zegel = hash(JSON.stringify(basis));
    r.gebeurtenissen.push(basis);
    r.bijgewerktAt = basis.at;
    return basis;
  }

  const publiek = (r) => beeld.publiek(r, definitiefBetaald);
  const anker = require('./actueel')(doos);
  const bewijs = require('./bewijs')(betaal);
  // Een vroege vastlegging neemt het merk "afgehandeld" niet mee: het werk erachter staat dan nog los.
  const merken = require('./merken')({ vast: legVast, doos, save, gebeurtenis }), { vast } = merken;
  const afhandeling = require('./afhandeling')({ d, doos, save, nuIso, gebeurtenis,
    STATUS, log, afhandelaars, anker, vast, merken });

  const maak = require('./aanmaken')({ doos: () => eigen.bak('betaalWaarheid'), hash, idVan, nuIso, gebeurtenis, save, STATUS });

  function naar(r, status, extra) {
    if (!mag(r.status, status)) {
      gebeurtenis(r, 'VEROUDERDE_OF_ONGELDIGE_OVERGANG', Object.assign({ gevraagd: status }, extra || {}));
      return false;
    }
    const van = r.status;
    r.status = status;
    gebeurtenis(r, 'STATUS', Object.assign({ van, naar: status }, extra || {}));
    return true;
  }

  /* De uitkomst van de bank staat vast voordat het domein eraan begint (waarom: ./start.js), en haar bewijs ligt
     in dezelfde vastlegging. Weigert het bewijsvlak, dan staat de uitkomst er toch en krijgt de aanroeper dat nee. */
  const leg = async (r, bewijzen) => {
    let nee = null; save();
    if (bewijzen) try { bewijzen(); } catch (e) { nee = e; }
    if (vast) await vast(null, stapVan(r));
    if (nee) throw nee;
  };
  async function pasProviderToe(r, p, eventId, gebeurtenisType, providerProof) {
    if (!r) return null;
    const actueel = anker(r);
    r = actueel();
    if (r.provider && p.aanbieder && r.provider !== p.aanbieder)
      throw require('./actueel').conflict(); // nooit eerst de eigen provider overschrijven
    if (p.id && r.providerId && p.id !== r.providerId && p.id !== r.providerPaymentId) return publiek(r);
    if (Number.isFinite(p.bedrag) && Math.round(p.bedrag) !== r.centen) {
      r.blokkade = 'bedrag-wijkt-af';
      naar(r, STATUS.CONTROLE_NODIG, { bron: p.aanbieder, providerEventId: eventId,
        verwachtCenten: r.centen, ontvangenCenten: Math.round(p.bedrag) });
      await leg(r);
      return publiek(actueel());
    }
    if (p.valuta && String(p.valuta).toLowerCase() !== r.valuta) {
      r.blokkade = 'valuta-wijkt-af';
      naar(r, STATUS.CONTROLE_NODIG, { bron: p.aanbieder, providerEventId: eventId });
      await leg(r);
      return publiek(actueel());
    }
    r.provider = p.aanbieder || r.provider;
    /* providerId is de stabiele klantflow (bij Stripe bijvoorbeeld cs_...).
       Een latere webhook over de onderliggende geldbeweging (pi_...) mag die
       sleutel niet vervangen; die hoort apart in providerPaymentId. */
    r.providerId = r.providerId || p.id;
    r.providerPaymentId = p.betaalId || p.providerPaymentId || r.providerPaymentId || null;
    r.providerStatus = p.status || r.providerStatus;
    naar(r, providerStatus(r.provider, r.providerStatus, gebeurtenisType), {
      bron: r.provider, providerEventId: eventId || null, providerStatus: r.providerStatus });
    await leg(r, definitiefBetaald(r.status) && (() => bewijs.confirmed(r, eventId, providerProof, p)));
    r = actueel();
    await afhandeling.handelAf(r);
    return publiek(actueel());
  }

  const begin = require('./start')({ doos, save, nuIso, gebeurtenis, naar, STATUS, betaal, anker, ververs, vast,
    definitiefBetaald, publiek, startcontroles, bewijs, pasProviderToe, handelAf: r => afhandeling.handelAf(r) });

  const providerMelding = require('./inbox')({
    meldingenVan: () => eigen.bak('betaalWaarheidMeldingen'),
    doos, save, nuIso, handelAf: r => afhandeling.handelAf(r), pasProviderToe,
    providerProof: bron => bewijs.providerProof(bron), log
  });

  function van(id) { return eigenVeld(doos(), id) || null; }
  const lopendVoor = (soort, bronRef, gekend) => require('./bron').lopend(doos(), soort, String(bronRef), gekend) || null;
  /* De betaling die nu onder deze sleutel staat, of null: een herhaling herkent zo haar eigen werk, voor de toetsen
     op saldo, plafond of "er loopt al iets" die dat werk zelf heeft veranderd. */
  const opSleutel = (actor, idem) => van(maak.pogingVan(String(actor), String(idem)));
  function vanActor(id, actor) { const r = van(id); return r && r.actor === String(actor || '') ? r : null; }
  const herstel = require('./klantactie')({ vanActor, anker, betaal });
  function registreerAfhandeling(soort, fn) { afhandelaars.set(String(soort), fn); }
  function registreerStartcontrole(naam, fn) { startcontroles.set(String(naam), fn); }

  const gesprek = require('./gesprek')(nuIso);
  const terug = require('./terug')({ d, doos, save, nuIso, gebeurtenis, naar, STATUS,
    definitiefBetaald, publiek, betaal, hash, vast, gesprek });

  // gestrande afhandelingen, dan de veegronde zonder uitsluitsel (./hervat.js)
  const veeg = require('./hervat')({ doos, save, nuIso, gebeurtenis, STATUS, definitiefBetaald, log });
  // en de terugbetalingen die op een providerbevestiging wachten (./terugveeg.js)
  const terugveeg = require('./terugveeg')({ doos, save, nuIso, gebeurtenis, betaal, gesprek,
    providerTerugbetaling: terug.providerTerugbetaling, log });
  async function ronde(opties) {
    if (ververs) await ververs();
    const a = await afhandeling.ronde(opties);
    const h = await veeg.hervat(Object.assign({}, opties || {}, { begin }));
    const t = await terugveeg.veeg(opties || {});
    return Object.assign(a, { hervat: h, terug: t });
  }
  const openstaand = () => Object.assign(veeg.openstaand(), terugveeg.openstaand());
  // een betaling op controle afronden: alleen een mens op naam (./controle.js)
  const controle = require('./controle')({ doos, save, nuIso, gebeurtenis, STATUS });
  // de bank haalt geld terug: chargeback of geschil (./terugboeking.js)
  const terugboeking = require('./terugboeking')({ d, doos, save, nuIso, gebeurtenis, naar, STATUS, log });

  return { STATUS, maak, bereidVoor: veeg.bereidVoor, begin, herstel, publiek, van, opSleutel, vanActor, lopendVoor, providerMelding,
    terugbetalen: terug.terugbetalen, terugLoopt: gesprek.bezig, terugVrij: (id, op) => terug.vrij(van(id), op), providerTerugbetaling: terug.providerTerugbetaling,
    registreerAfhandeling, registreerStartcontrole, ronde, openstaand, definitiefBetaald,
    terugAfhandelen: terugveeg.terugAfhandelen, controleAfronden: controle.controleAfronden,
    providerTerugboeking: terugboeking.providerTerugboeking, terugboekingen: terugboeking.terugboekingen };
};
