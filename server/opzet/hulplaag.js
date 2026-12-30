/* ============================================================================
   DE HULPLAAG -- de ledenbalie en RTG Service, samen opgehangen.

   WAAROM SAMEN. Ze delen de ZETEL. Het RTG-kantoor is een ongedeelde ruimte met
   een code die iedereen kent, en zo'n code wijst niemand aan; werk aan het
   account van een lid hoort herleidbaar te zijn tot een mens. De balie kreeg
   daarvoor een zetel op naam, en RTG Service hangt aan diezelfde zetel in plaats
   van er een vierde kantoorpoort naast te zetten.

   WAAROM EEN EIGEN BESTAND. ./kernlaag7.js stond met 10.141 byte al op 99% van
   de grens van keuringsregel 13. Dezelfde reden en dezelfde vorm als
   ./theater.js: een eigen onderwerp, uit de laag getild zonder dat er een tweede
   lijst met doorgegeven namen ontstaat.

   DE VOLGORDE IS GEDRAG. De balie eerst, Service daarna: de klacht bestaat en
   krijgt er een envelop omheen, niet andersom. De envelop wordt daarom als
   FUNCTIE meegegeven (./servicelaag.js) -- de laag die hem maakt bestaat op dat
   moment nog niet.
   ========================================================================== */
'use strict';

module.exports = function hangHulplaagOp(kern, hulp) {
  const { accounts, db, onboarding, save } = hulp;

  /* De ledenbalie (kern/ledenbalie*.js): de afdeling die een lid mag HELPEN --
     zoeken op codenaam of steuncode, het dossier inzien met een reden erbij, een
     wachtwoordherstel in gang zetten, een klacht vastleggen en een abo-wijziging
     VOORSTELLEN.

     Wat hij met opzet NIET kan (merkregels, geen voorzichtigheid): een naam,
     adres of nummer zien; een wachtwoord zien of zetten; Lifestyle of Business
     toekennen. herstelStart komt uit routes/auth/herstel.js -- DEZELFDE stroom als
     /api/auth/forgot, geen tweede kopie. Late binding, want die route hangt later. */
  Object.assign(kern, require('../kern/ledenbalie')({
    db, save, accounts, onboarding,
    geldPasprijzen: () => (kern.geldPasprijzen ? kern.geldPasprijzen() : null),
    magBoardroom: (k) => (kern.magBoardroom ? kern.magBoardroom(k) : false),
    herstelStart: (u, req) => (kern.herstelStart ? kern.herstelStart(u, req) : null),
    // een klacht krijgt een servicezaak omheen; hij blijft van de balie zelf.
    // Een functie, want die laag hangt hieronder en bestaat hier nog niet.
    serviceEnvelop: require('./servicelaag').envelopVoorBalie(kern),
    /* Een klacht van een lid gaat over iets van HEM: gezocht in dezelfde lijsten die
       hij zelf ziet (Mijn Mall en zijn ritten), dus nooit in die van een ander. */
    meld: (key, note) => (kern.meldLid ? kern.meldLid(key, note) : null),
    // het geld van een verblijf bij RTG Thuis wacht op het besluit over een klacht
    verblijfgeld: { taken: () => kern.thuis.thuisGeldTaken(), stand: ref => kern.thuis.thuisGeldStand(ref), besluit: (ref, terug, sleutel) => kern.thuis.thuisGeldBesluit(ref, terug, sleutel) },
    eigenHandeling: (sessie, soort, code) => {
      if (soort === 'rit') {
        const o = ((kern.mobiliteitLid && kern.mobiliteitLid.mobMijn(sessie).ritten) || []).find(x => x.ref === code);
        return o ? { soort, code, titel: 'uw rit naar ' + String((o.naar && o.naar.label) || 'uw bestemming').slice(0, 80) } : null;
      }
      const mijn = kern.mall && kern.mall.mallBestellingen;
      const r = mijn && mijn.mijn(sessie.key, kern.liveCodename && kern.liveCodename(sessie)).bestellingen.find(x => x.id === code && x.soort === soort);
      if (r) return { soort, code, titel: (r.titel + ' bij ' + r.aanbieder).slice(0, 120) };
      // een verblijf in het huis dat dit lid verhuurt: dezelfde weg, zonder greep op het geld
      const h = soort === 'verblijf' && kern.thuis.thuisHostVerblijf(kern.liveCodename && kern.liveCodename(sessie), code);
      return h ? { soort, code, titel: h.titel, kant: 'host' } : null;
    }
  }));

  /* Wat een medewerker na een gegronde melding met een lid kan doen (kern/moderatie-maatregel.js).
     Beëindigen loopt over de opzegweg die er al was, met bevestiging en al; een pas zonder
     afspraak gaat langs de bestaande weg van het kantoor naar gast. */
  const accountId = key => Number(String(key).replace(/^user-/, ''));
  kern.gedragsmaatregel = require('../kern/moderatie-maatregel')({ db, save, notify: (k, m) => kern.notify(k, m),
    pasVan: key => (accounts.getUserById(accountId(key)) || {}).tier || 'guest',
    audit: (wie, wat) => kern.afdelingen && kern.afdelingen.audit(wie, wat),
    opzeggen: async (key, { door, reden }) => {
      const id = accountId(key), { lidAbonnement, naarGast } = kern.aanmeldingen, u = accounts.getUserById(id);
      if (!u || u.tier === 'guest') return { ok: true }; // het lid zei zelf al op
      const v = lidAbonnement.opzegVoorbeeld(id);
      return v.status === 404 ? naarGast.kantoor(id, door, reden) : v.error ? v : naarGast.lidEinde(id, v);
    } });

  /* RTG Service (kern/service/): de gedeelde envelop over de vier hulplijnen
     die dit huis al had -- de AI van de RTG Pass, de menselijke concierge, de
     balie hierboven en RTG Bijstand. Die vier blijven bepalen wat iets
     BETEKENT; Service bepaalt wie eraan werkt, met welke bevoegdheid, en wat
     de melder ziet. Het werk staat in ./servicelaag.js. */
  require('./servicelaag').hangOp(kern, hulp);
};
