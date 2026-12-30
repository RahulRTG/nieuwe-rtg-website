/* ============================================================================
   MUTATIECONTRACTEN -- LUSBESLUIT 2, DEEL A: DE POSTS DIE ALLEEN LEZEN.

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm.
   Twee lijnen bewijs per route: de kale ronde (twee gelijke oproepen zonder
   sleutel lieten niets achter) en de gelezen handler met de kern erachter.
   De meter ziet geen bestand en geen externe aanroep; daar staat alleen de
   lezing voor in. Een lezer die bij de eerste oproep iets klaarzet staat niet
   hier maar in deel B. Deel C draagt de routes die werkelijk iets veranderen.
   ========================================================================== */
'use strict';

const AF = { door: 'Claude, op grond van de route en de kern erachter; niet door een mens nagelezen', op: '2026-12-30' };
const KAAL = 'kale ronde zonder sleutel: twee geslaagde oproepen, geen van beide liet iets achter in de gemeten ' +
  'collecties (bestanden en externe aanroepen meet die ronde niet)';

const leest = (mutatieId, nagekeken, let_) => ({
  mutatieId, herkomst: 'mens',
  semantiek: { klasse: 'idempotent' },
  toegang: Object.assign({ klasse: 'AUTHENTICATED' }, let_ ? { let: let_ } : {}),
  stand: 'NOT_APPLICABLE', nagekeken,
  bewijs: { gemeten: KAAL, op: '2026-12-30' },
  afgetekend: AF
});

const PERSOONLIJK = 'supplierAuth; de handler weigert zonder persoonlijke personeelslogin met 403';
const BEVEILIGING = 'supplierAuth; eisBeveiliging in de handler laat alleen een beveiligingsbedrijf door';

const CONTRACTEN = {
  'POST /api/partner/types': leest('partner.types',
    'routes/member/partneraanmelding.js bouwt de keuzelijst van zaaksoorten uit het genreregister en geeft hem terug; er wordt niets gezet of bewaard.',
    'partnerSessie in de handler: een geldige sessie die een zaak mag aanmelden, anders 403'),
  'POST /api/pin/status': leest('pin.status',
    'routes/algpin.js roept pinInfo (kern/algpin.js), die alleen vertelt of er een pin staat. Zetten, wissen en controleren zijn eigen routes.',
    'auth; de handler eist een echt account'),
  'POST /api/podium/kanalen': leest('podium.kanalen',
    'kern/podium/lijsten.js filtert de kanalen op zone en leeftijd en maakt er een beeld van. lijsten() zorgt hooguit dat de lege collecties bestaan, zonder save.',
    'auth; een gast wordt in de route geweigerd'),
  'POST /api/rtf/overzicht': leest('rtf.gezin.overzicht',
    'gastOverzicht (foundation/gasten/koppeling.js) leest de koppeling en de meldingen van dit lid. Gelezen zetten en ontkoppelen zijn eigen routes.'),
  'POST /api/rtfos/ruil/lijst': leest('rtfos.ruil.lijst',
    'kern/rtfos/ruil.js geeft het aanbod terug zonder schrijfweg; de leesrem telt alleen in het geheugen.',
    'auth; een gast wordt in de route geweigerd'),
  'POST /api/sleutelwoorden/status': leest('sleutelwoorden.status',
    'kern/sleutelwoorden.js leest of er woorden staan en geeft de stand, niet de woorden. Zetten en wissen zijn eigen routes.',
    'auth; de handler eist een echt account'),
  'POST /api/staff/doe/kaart': leest('staff.doe.kaart',
    'de padenkaart (kern/stuur/paden.js) loopt de geregistreerde routes langs en versmalt die lijst naar beleid en isolatiestand. Er wordt niets uitgevoerd of klaargezet.',
    PERSOONLIJK),
  'POST /api/staff/flits/rond': leest('staff.flits.rond',
    'rond() in kern/flits.js zoekt de staande meldingen bij een plek en geeft ze terug. De meegestuurde plek wordt niet bewaard; melden en bevestigen zijn eigen routes.'),
  'POST /api/staff/fluister/profiel': leest('staff.fluister.profiel',
    'fluisterProfiel (kern/fluister/seintjes.js) leest met kijk() de weetjes, de tellers en de seintjes; de save in dat bestand hoort bij het pushen. ' +
    'In de tweede kale oproep wijzigde wel de collectie rtgai; in de gelezen handler en kern staat geen schrijfweg daarheen.',
    PERSOONLIJK),
  'POST /api/staff/mine': leest('staff.mine',
    'routes/staff/dienst.js stelt het eigen dagbeeld samen uit klok, taken, verlof en vertrouwenslijn. Elke handeling daarop heeft een eigen route.',
    PERSOONLIJK),
  'POST /api/staff/mob/mijn': leest('staff.mob.mijn',
    'routes/mobiliteit.js leest de lopende ritten van deze zaak en merkt welke van deze chauffeur zijn; dispatchBeeld rekent en bewaart niets.',
    'supplierAuth; wie de chauffeur is komt uit de sessie en nooit uit de body'),
  'POST /api/staff/oog': leest('staff.oog.overzicht',
    'routes/staff/oog.js geeft voertuigen en spullen uit kern/oog.js, dat hier met kijk() leest.'),
  'POST /api/staff/oog/nulmeting/van': leest('staff.oog.nulmeting.lezen',
    'kern/oog.js zoekt de bewaarde nulmeting van een voertuig op; vastleggen gebeurt op /api/staff/oog/nulmeting.'),
  'POST /api/staff/oog/schouwen': leest('staff.oog.schouwen',
    'kern/oog.js filtert het schouwjournaal van deze zaak; een schouw toevoegen gebeurt op /api/staff/oog/schouw.'),
  'POST /api/staff/trust/thread': leest('staff.trust.thread',
    'routes/staff/dienst-vertrouwen.js leest de eigen vertrouwenslijn; een bericht sturen heeft een eigen route.',
    PERSOONLIJK),
  'POST /api/supplier/beveiliging/aanvragen': leest('supplier.beveiliging.aanvragen',
    'de kern filtert de inhuuraanvragen aan deze zaak. bak() maakt hooguit een lege lijst aan, zonder save; antwoorden is een eigen route.', BEVEILIGING),
  'POST /api/supplier/beveiliging/command': leest('supplier.beveiliging.command',
    'bevCommand telt diensten, rondes en incidenten op tot het meldkamerbeeld; daarna haalt de handler kloktijden weg die deze kijker niet mag zien. Geen schrijfweg.', BEVEILIGING),
  'POST /api/supplier/beveiliging/pda/diensten': leest('supplier.beveiliging.pda.diensten',
    'bevMijnDiensten leest de eigen diensten en de lopende ronde; in- en uitklokken en een ronde starten zijn eigen routes.', BEVEILIGING),
  'POST /api/supplier/beveiliging/rooster': leest('supplier.beveiliging.rooster',
    'bevRooster legt posten en diensten over de gevraagde dagen; de handler versmalt het antwoord per kijker. Inplannen is een eigen route.', BEVEILIGING),
  'POST /api/supplier/boerderij/overzicht': leest('supplier.boerderij.overzicht',
    'kern/boerderij/erf.js leest met kijk() en berekent gewasfasen, tellingen en briefing in het antwoord.',
    'supplierAuth; isBoer in de handler'),
  'POST /api/supplier/care/gemist': leest('supplier.care.gemist',
    'careGemist (kern/care/wachtlijst.js) zoekt afspraken die voorbij zijn zonder uitkomst. Het markeren en het vrijgeven gebeuren elders.',
    'supplierAuth; de kern weigert een zaak die geen zorgaanbieder is'),
  'POST /api/supplier/def/overzicht': leest('supplier.def.overzicht',
    'kern/defensie/index.js leest met kijk() en telt paraatheid en oefeningen in het antwoord.',
    'supplierAuth; isDef in de handler'),
  'POST /api/supplier/ghost': leest('supplier.ghost',
    'ghostSimuleer (kern/ghost.js) rekent een voorspelling uit bestaande ritten, evenementen en het demoweer en bewaart haar niet.'),
  'POST /api/supplier/groothandel/overzicht': leest('supplier.groothandel.overzicht',
    'de handler leest functies, producten en binnengekomen bestellingen via ghKijk en ghInkomend; wijzigen gebeurt op eigen routes.',
    'supplierAuth; eisGroothandel in de handler')
};

module.exports = { CONTRACTEN: Object.assign(CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-2b').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-2c').CONTRACTEN) };
