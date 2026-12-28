/* Het exacte snelpad voor de lege verversing van een kaartcollectie.

   De betaalketen roept de collectiepoort aan met een bewerker die niets doet:
   alleen de samenvoeging van levende stand en databaserij moet landen voordat
   de provider-I/O begint. Het gewone pad ontleedt, keurt, voegt samen en
   serialiseert daarvoor de hele collectie meermaals; op 380 kB kostte dat
   ruim 40 ms synchroon op de lus (De Beproeving, december 2026).

   Dit pad bewijst per record wat die samenvoeging zou opleveren, en wordt
   alleen genomen als de uitkomst letterlijk de levende tekst is. Bij elke
   twijfel geeft beslis() null terug en loopt het gewone pad in dezelfde
   transactie; dat gooit dan zelf de fout die erbij hoort, of slaagt (zie
   hieronder). Het snelpad gooit dus nooit een eigen contractfout.

   Wat gelijk blijft: de rij wordt gelezen onder hetzelfde BEGIN IMMEDIATE, de
   schrijfregel en de versieophoging zijn die van het gewone pad, en de
   publicatie laat tracker, cache en voorcheck achter zoals
   ./collectie-publicatie.js bij een commit die gelijk is aan de basis. De
   mutatietracker wordt nergens gevraagd of iets ongewijzigd is, en er is geen
   blijvende staat buiten de tellers in het bewijs.

   Drie grenzen aan "exact". De eerste geldt een levende waarde waarvan
   keuring of serialisatie zelf iets DOET: een lijst met een tellende toJSON
   op haar prototype, of een Proxy met tellende vallen; de keuring laat beide
   door. Genomen wordt zo'n waarde hier een keer geserialiseerd, en sinds
   28 december 2026 ook in het gewone pad (de publicatie leest een ongewijzigde
   commit niet meer terug). Valt het snelpad door NA haar keuring en
   serialisatie, ook bij een serialisatie zonder tekst, dan neemt het gewone
   pad oordeel en uitkomst over uit `doorval`: zo'n waarde wordt even vaak en
   in dezelfde volgorde aangeraakt als zonder snelpad, en rij en versie komen
   uit dezelfde eerste serialisatie. Gooit haar keuring of serialisatie hier
   zelf (fout-live-contract), dan keurt en serialiseert het gewone pad haar
   zelf, en telt die tweede uitkomst: gooit ze alleen de eerste keer, dan
   slaagt de verversing waar ze zonder snelpad gooide.
   Uitzondering op beide: haalt de basis de keuring niet, dan gooit het
   gewone pad op de basis voor het de levende waarde aanraakt, maar het
   snelpad raakte haar al: een keer gekeurd en geserialiseerd (fout-basis,
   basisvorm, fout-uitkomst-contract), of tot waar haar keuring of
   serialisatie gooide (fout-live-contract). Fout en staat zijn dan gelijk.
   De toets pint genomen, doorgevallen, de eenmalige fout en elk van deze
   uitzonderingen vast. De tweede: een aanroeper die zelf al tegen de
   stapelgrens zit, kan hier slagen waar merge3 overloopt. De derde:
   vervuilde ingebouwde prototypes, zie ./collectie-snelpad-bewijs.js. */
'use strict';
const { merge3 } = require('./merge');
const bewijs = require('./collectie-snelpad-bewijs');
const { ALLEEN_VERVERSEN, teller, weiger, mergeVast, deelrij, voorvoegsel, erft } = bewijs;
const { melder } = require('./botsing');
const { serialiseerVoorOpslag } = require('./mutatietracker');

/* De plaatshouder voor een record dat in basis en live dezelfde tekst heeft.
   Voor merge3 is een symbool een scalar die aan alle kanten gelijk is: hij
   komt ongewijzigd terug, op de plek van het record zelf. */
const ZELFDE = Symbol('zelfde record');

/* Beslist VOOR de eerste schrijfactie. Geeft een stand terug als het snelpad
   bewezen dezelfde uitkomst heeft als het gewone pad, anders null. */
function beslis({ werk, contract, db, lees, uitStore, laatsteJson, doorval = new Map() }) {
  if (werk !== ALLEEN_VERVERSEN) return null;
  if (!contract.getypeerd || contract.sleutels.length !== 1) return weiger('contract');
  const k = contract.sleutels[0];
  if (Array.isArray(contract.leeg(k)) || contract.isTeller(k)) return weiger('contract');
  let fase = 'lezen';
  try {
    const gevonden = lees.get(k);
    if (!gevonden) return weiger('geen-rij');
    if (gevonden.deleted) return weiger('grafsteen');
    const jsonVoor = uitStore(gevonden.val);
    /* Het bewijs `zelfdeBasis` van het gewone pad: de rij is letterlijk wat dit
       proces het laatst schreef of las, dus cache- en databasebasis zijn een. */
    if (typeof jsonVoor !== 'string' || laatsteJson.get(k) !== jsonVoor) return weiger('andere-basis');
    if (!Object.hasOwn(db.data, k) || db.data[k] == null) return weiger('geen-live');

    /* De levende waarde krijgt dezelfde keuring als in het gewone pad, op het
       levende object zelf: undefined, functies, getters en gaten staan niet in
       de tekst en zijn alleen hier te zien. */
    fase = 'live-contract';
    const vlag = { vreemd: false };
    contract.controleer(k, db.data[k], vlag);
    const liveJson = serialiseerVoorOpslag(db.data[k]);
    /* Live is de basis plus hooguit MAX_NIEUW records achteraan? Dan is de
       uitkomst hieronder bewezen liveJson (./collectie-snelpad-bewijs.js). De
       ruwe waarde, langs de aanwijzer: een Proxy daarin weigert het bewijs. */
    if (voorvoegsel(jsonVoor, liveJson, Object.getOwnPropertyDescriptor(db.data, k).value, vlag)) {
      teller.genomen++;
      return { k, gevonden, jsonVoor, jsonNa: liveJson, versieNa: null, geschreven: false };
    }
    /* Gekeurd en geserialiseerd: weigert het snelpad hierna, dan neemt het
       gewone pad dit over (zie de kop). */
    doorval.set(k, liveJson);
    /* Wordt het snelpad genomen, dan is de samengevoegde waarde tekstgelijk
       aan `live`. De keuring die het gewone pad daarop twee keer doet, loopt
       hier dus een keer op dezelfde structuur. */
    fase = 'uitkomst-contract';
    const live = JSON.parse(liveJson);
    contract.controleer(k, live);

    fase = 'basis';
    const sleutels = Object.keys(live), tekst = new Map();
    for (const s of sleutels) tekst.set(s, JSON.stringify(live[s]));
    let zelfde = deelrij(jsonVoor, sleutels, tekst), basisParen;
    if (zelfde) basisParen = [...zelfde].map(s => [s, ZELFDE]);
    else {
      const basis = JSON.parse(jsonVoor);
      if (basis === null || typeof basis !== 'object' || Array.isArray(basis)) return weiger('basisvorm');
      /* De HELE ontlede basis krijgt de keuring van het gewone pad: dezelfde
         tekst is niet dezelfde waarde. 1e999 wordt ontleed Infinity en in
         tekst weer null, en stond zo ongekeurd naast een levende null. Een
         deelrij is letterlijk de tekst van gekeurde levende records. */
      contract.controleer(k, basis);
      zelfde = new Set();
      basisParen = Object.keys(basis).map(s => {
        if (JSON.stringify(basis[s]) === tekst.get(s)) { zelfde.add(s); return [s, ZELFDE]; }
        return [s, basis[s]];
      });
    }

    fase = 'samenvoegen';
    if (erft()) return weiger('prototype');
    for (const s of zelfde) if (!mergeVast(live[s])) return weiger('niet-vast');
    /* De ECHTE merge3 doet de kaart zelf, met de basis ook als `theirs` zoals
       in het gewone pad: gewijzigde, nieuwe en verwijderde records volgen zijn
       regels, en de sleutelvolgorde van de uitkomst is de zijne. Alleen records
       met dezelfde tekst zijn vervangen door de plaatshouder; daarvoor bewees
       mergeVast hierboven dat merge3 hun tekst behoudt. */
    const basisKaart = Object.fromEntries(basisParen);
    const samen = merge3(basisKaart,
      Object.fromEntries(sleutels.map(s => [s, zelfde.has(s) ? ZELFDE : live[s]])), basisKaart, melder(k));
    const uit = Object.fromEntries(Object.keys(samen).map(s => [s, samen[s] === ZELFDE ? live[s] : samen[s]]));
    /* Alleen als de samengevoegde tekst letterlijk de levende tekst is,
       schrijft en publiceert het gewone pad wat hierna gebeurt. */
    if (JSON.stringify(uit) !== liveJson) return weiger('andere-uitkomst');
    teller.genomen++;
    return { k, gevonden, jsonVoor, jsonNa: liveJson, versieNa: null, geschreven: false };
  } catch (e) {
    return weiger('fout-' + fase);
  }
}

/* De schrijfregel van het gewone pad: alleen bij een andere tekst een nieuwe
   versie en een nieuwe rij. Een fout hier hoort de transactie terug te rollen
   en staat daarom buiten de vangst van beslis(). */
function schrijf(stand, { bump, huidig, up, naarStore }) {
  if (stand.jsonNa !== stand.jsonVoor) {
    bump.run(); stand.versieNa = huidig.get().v;
    up.run(stand.k, naarStore(stand.jsonNa, stand.k), stand.versieNa);
    stand.geschreven = true;
  } else stand.versieNa = stand.gevonden.ver;
}

/* Na de COMMIT. Commit en publicatiebasis zijn hier dezelfde tekst; dan geeft
   de commit-wint-samenvoeging de levende waarde zelf terug en kent de
   publicatie die opnieuw toe. Die toekenning is zichtbaar (de tracker noteert
   de collectie als geraakt, zodat de volgende save gericht kijkt) en blijft
   dus staan. De cacheregel is die van ./collectie-publicatie.js. */
function publiceer(stand, { db, toegepast, laatsteJson, voorcheck }) {
  const dataNu = db.data, levend = dataNu[stand.k];
  dataNu[stand.k] = levend;
  const nummer = stand.versieNa == null ? null : Number(stand.versieNa);
  const bekend = Number(toegepast.get(stand.k) || 0);
  if (Number.isFinite(nummer) && nummer >= bekend) {
    laatsteJson.set(stand.k, stand.jsonNa);
    toegepast.set(stand.k, nummer);
  }
  voorcheck.vergeet(stand.k);
}

module.exports = { ALLEEN_VERVERSEN, beslis, schrijf, publiceer, mergeVast, deelrij,
  meting: bewijs.meting, voorvoegselTelling: bewijs.voorvoegselTelling };
