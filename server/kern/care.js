/* Toren 4: RTG Care. Zorg & welzijn: spa's, wellness en klinieken in het
   ecosysteem. Een lid boekt een behandeling bij een behandelaar in een
   tijdslot; de agenda van die behandelaar is de schaarste (een behandeling
   per behandelaar per slot). Betalen loopt via RTG Pay.

   Twee dingen maken deze toren bijzonder, en allebei staan ze in dienst van
   de zorgvolle keten die al door het hele ecosysteem loopt:

   1. Het zorgprofiel reist mee. Allergenen, dieet en aandachtspunten die het
      lid al deelt (met toestemming), gaan automatisch mee naar de behandelaar
      (een aromamassage met een notenallergie hoort de spa te weten).

   2. Veilige, aparte dossierdeling. Voor een kliniek is het gewone
      zorgprofiel niet genoeg: daar deelt het lid apart en uitdrukkelijk een
      intake (medische context) met precies die ene aanbieder, met een
      einddatum, en het lid of de aanbieder kan het altijd stoppen. Precies
      hetzelfde toestemmingsmodel als het live meekijken met de locatie:
      niets zonder een "ja", en niet langer dan nodig.

   Alleen voor leden (geen gasten). */
module.exports = ({ db, save, crypto, schoon, notify, zorgVoor, zorgMee, metingVanBehandelaar, meetbaar = {}, betaalZaak, terugZaak, demoAanbod = false, persoonseis, healthVault, stopVastleggen }) => {
  const nu = () => new Date().toISOString();
  const vandaag = () => new Date().toISOString().slice(0, 10);
  const eur = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');
  const INTAKE_DAGEN = 90; // een gedeelde intake vervalt vanzelf na een kwartaal

  // de collecties van RTG Care, met hun vorm (./care/opslag.js); de deelbestanden krijgen ctx.opslag
  const C = require('./care/opslag')({ db });
  const lijsten = () => {
    C.bak('careBoekingen');
    C.bak('careIntake');
    if (demoAanbod === true && !C.bak('careAanbieders').length) {
      C.zetBak('careAanbieders', [
        {
          id: 'zenith', demonstratie: true, naam: 'Zenith Spa & Wellness', soort: 'spa', icon: 'beauty', waar: 'Talamanca, Ibiza',
          supplierCode: 'ZENITH', // gekoppeld leveranciersaccount voor de aanbieder-agenda
          beschrijving: 'Rustige dagspa aan zee: massages, sauna en gezichtsbehandelingen.',
          behandelaars: [
            { id: 'zb1', naam: 'Nadia Sol', functie: 'Massagetherapeut' },
            { id: 'zb2', naam: 'Bram Veer', functie: 'Huidtherapeut' }
          ],
          behandelingen: [
            { id: 'zt1', naam: 'Aromamassage', soort: 'wellness', duurMin: 60, prijs: 95, behandelaarId: 'zb1', tijden: ['10:00', '12:00', '14:00', '16:00'] },
            { id: 'zt2', naam: 'Hot stone massage', soort: 'wellness', duurMin: 90, prijs: 135, behandelaarId: 'zb1', tijden: ['11:00', '15:00'] },
            { id: 'zt3', naam: 'Gezichtsbehandeling', soort: 'wellness', duurMin: 45, prijs: 80, behandelaarId: 'zb2', tijden: ['10:30', '13:30', '15:30'] }
          ]
        },
        {
          id: 'clara', demonstratie: true, naam: 'Kliniek Clara Ibiza', soort: 'kliniek', icon: 'zorg', waar: 'Vila, Ibiza',
          supplierCode: 'CLARA',
          beschrijving: 'Privékliniek voor consulten, kleine ingrepen en herstelbegeleiding.',
          behandelaars: [
            { id: 'cb1', naam: 'Dr. Elena Ruiz', functie: 'Huisarts' },
            { id: 'cb2', naam: 'Dr. Tomas Blad', functie: 'Fysiotherapeut' }
          ],
          behandelingen: [
            { id: 'ct1', naam: 'Consult huisarts', soort: 'medisch', duurMin: 20, prijs: 65, behandelaarId: 'cb1', tijden: ['09:00', '09:30', '10:00', '11:00'] },
            { id: 'ct2', naam: 'Fysiotherapie', soort: 'medisch', duurMin: 30, prijs: 55, behandelaarId: 'cb2', tijden: ['13:00', '14:00', '16:00'] }
          ]
        }
      ]);
      save();
    }
  };

  const aanbiederVan = id => C.kijk('careAanbieders').find(a => a.id === String(id || ''));
  const behandelingVan = (a, id) => a && (a.behandelingen || []).find(b => b.id === String(id || ''));

  /* ---- de intake: een lid deelt medische context met een aanbieder ----
     Apart van het algemene zorgprofiel: uitdrukkelijk, per aanbieder, met een
     einddatum en altijd te stoppen (door het lid of door de aanbieder). */
  const intakeActief = (key, aanbiederId) => {
    lijsten();
    return C.bak('careIntake').find(i => i.key === key && i.aanbiederId === aanbiederId &&
      i.status === 'actief' && !Object.hasOwn(i, 'migratieGeblokkeerd') && i.vervaltOp >= vandaag());
  };

  /* De ledenlaag en de aanbieder/pakketlaag draaien als submodules op een
     gedeelde context, een keer opgebouwd bij het opstarten; de ledenlaag
     gaat eerst de context in omdat de pakketlaag careBoek/careBetaal
     hergebruikt. */
  const ctx = { db, opslag: C, save, crypto, schoon, notify, zorgVoor, zorgMee, meetbaar, betaalZaak, terugZaak, demoAanbod, persoonseis, healthVault,
    nu, vandaag, eur, INTAKE_DAGEN, lijsten, aanbiederVan, behandelingVan, intakeActief,
    // de medische context van een intake, per veld versleuteld (./care/intakesleutel.js)
    intakesleutel: require('./care/intakesleutel')() };
  /* De wachtlijst gaat VOOR de ledenlaag de context in: careAnnuleer meldt een
     vrijgekomen slot en pakt slotVrij op aanroepmoment uit diezelfde context. */
  const deelWacht = require('./care/wachtlijst')(ctx);
  Object.assign(ctx, deelWacht);
  const deelLeden = require('./care/leden')(ctx);
  Object.assign(ctx, deelLeden);
  const deelZaak = require('./care/zaak')(ctx);
  Object.assign(ctx, deelZaak);
  /* De derde herkomst: een behandelaar die iets vastlegt. Staat NA de zaaklaag
     omdat hij aanbiedersVanSupplier gebruikt. De metingen-deur komt laat
     gebonden binnen (zie opzet/kernlaag4.js): die laag hangt verderop. */
  const deelVast = require('./care/vastleggen')({ ...ctx, metingVanBehandelaar });
  ctx.vastleggingActief = deelVast.vastleggingActief; // de agenda toont de knop alleen met toestemming
  const { careIntakeDeel, careIntakeStop, careOverzicht, careBoek, careBetaal, careAnnuleer, careMijn, aanbiedersVanSupplier } = deelLeden;
  const { careZaakTerug, careTerugRonde, careTermijnZet } = ctx.annuleren;
  const { careAgenda, careAfronden, carePakketOverzicht, carePakketBoek, carePakketBetaal, carePakketMijn, boekBehandelingActie } = deelZaak;

  /* INTREKKEN TELT PAS ALS DE OPSLAG HET BEVESTIGT. Een intrekking die met "ok"
     terugkwam en na een herstart weg was, gaf de kliniek haar leesrecht terug.
     De deling is hier meteen dicht; blijft de bevestiging uit, dan houdt zij het
     merk waarmee dezelfde intrekking opnieuw mag. */
  const bevestigd = (tak, stop) => !stopVastleggen ? stop : async (key, id) => {
    const r = await stopVastleggen(() => stop(key, id));
    if (!r || r.opslagUitkomst !== 'onzeker') return r;
    const rij = C.bak(tak).find(x => x.id === String(id || '') && x.key === key);
    if (rij) rij.stopOnbevestigd = true;
    return { status: 503, opslagUitkomst: 'onzeker', error: 'De deling is hier geblokkeerd, maar de opslag van uw intrekking is nog niet bevestigd. Probeer opnieuw.' };
  };
  const careVergeet = require('./care/vergeten')({ C, aanbiederVan, healthVault });

  return {
    careVergeet, careOverzicht, careBoek, careBetaal, careAnnuleer, careZaakTerug, careTerugRonde, careTermijnZet, careMijn,
    careIntakeDeel, careIntakeStop: bevestigd('careIntake', careIntakeStop), boekBehandelingActie,
    careAgenda, careAfronden, aanbiedersVanSupplier,
    carePakketOverzicht, carePakketBoek, carePakketBetaal, carePakketMijn,
    // een afspraak die niet doorging: gemist, geannuleerd of terugbetaald
    careUitval: { nietVerschenen: deelWacht.careNietVerschenen, gemist: deelWacht.careGemist, terug: careZaakTerug, termijnZet: careTermijnZet },
    aanbiederVan, ...deelVast, vastleggingStop: bevestigd('careVastlegging', deelVast.vastleggingStop), ...deelWacht
  };
};
