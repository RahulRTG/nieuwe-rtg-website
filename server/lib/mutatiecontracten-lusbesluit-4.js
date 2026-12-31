/* ============================================================================
   MUTATIECONTRACTEN -- LUSBESLUIT 4: de routes die eerst hersteld moesten worden.

   Hier gaf een dubbeltik zonder sleutel er twee. Sinds 30 december 2026 vangt de
   verklaring in ./idemsleutels-lusdubbel.js een inhoudelijk gelijk verzoek binnen
   het dubbeltikvenster op. Wie na dat venster bewust nog een aanmaakt, krijgt er
   gewoon nog een.
   ========================================================================== */
'use strict';
const { ZAAK, met, sleutel, eens } = require('./mutatiecontracten-lusbesluit-3');

const TOETS = 'test/lus-dubbel-maken.test.js tegen een echte server: twee gelijke oproepen zonder sleutel geven er een, ' +
  'een andere inhoud geeft er een bij';
const maak = (mutatieId, waar, let_) => sleutel(mutatieId, met(ZAAK, let_), TOETS,
  waar + ' maakt per oproep een nieuwe rij; de sleutel komt uit ./idemsleutels-lusdubbel.js');
const BAAS = 'de handler laat alleen de manager door (managerOnly)';

const CONTRACTEN = {
  'POST /api/kmar/incident': maak('kmar.incident', 'incident() in kern/marechaussee.js', 'de poort laat alleen de brigade door'),
  'POST /api/supplier/hulp/melding/maak': maak('supplier.hulp.melding.maak', 'meldingMaak in kern/hulpdienst/meldkamer.js', 'isKorps in de handler'),
  'POST /api/supplier/beveiliging/pda/incident': maak('supplier.beveiliging.pda.incident', 'meldIncident in kern/beveiliging/pda/index.js', 'eisBeveiliging in de handler'),
  'POST /api/supplier/beveiliging/post': maak('supplier.beveiliging.post', 'zetPost in kern/beveiliging.js, zonder id,', 'eisBeveiliging en managerOnly in de handler'),
  'POST /api/supplier/def/eenheid/maak': maak('supplier.def.eenheid.maak', 'eenheidMaak in kern/defensie/beheer.js', BAAS),
  'POST /api/supplier/def/oefening/maak': maak('supplier.def.oefening.maak', 'oefeningMaak in kern/defensie/beheer.js', BAAS),
  'POST /api/supplier/groothandel/product': maak('supplier.groothandel.product', 'zetProduct in kern/groothandel/assortiment.js, zonder id,', BAAS),
  'POST /api/supplier/mob/voertuig': maak('supplier.mob.voertuig', 'assetZet in kern/mobiliteit/assets.js, zonder id,', BAAS),
  'POST /api/supplier/retail/collectie': maak('supplier.retail.collectie', 'zetCollectie in kern/retail/assortiment.js, zonder id,', BAAS),
  'POST /api/supplier/thuis/huis': maak('supplier.thuis.huis', 'huisZet in kern/thuis/aanbod.js, zonder id,', BAAS),
  'POST /api/sport/moment/maak': maak('sport.moment.maak', 'momentMaak in kern/sportclub/zakelijk.js', 'de poort laat alleen een sportclub door'),
  'POST /api/sport/team/maak': maak('sport.team.maak', 'teamMaak in kern/sportclub/sportief.js', 'de poort laat alleen een sportclub door'),
  'POST /api/sport/wedstrijd/maak': maak('sport.wedstrijd.maak', 'wedstrijdMaak in kern/sportclub/sportief.js', 'de poort laat alleen een sportclub door'),
  'POST /api/festival/scan/bundel': eens('festival.scan.bundel', met(ZAAK, 'alleen het eigen festival (mijn(req))'),
    'test/festival.test.js toets 18b: dezelfde bundel met een in- en een uitscan twee keer aangeboden laat twee scans staan en geen vier',
    'scanIn in kern/festival/toegang.js herkent een offline scan aan pas, plek, richting, moment en poort')
};

module.exports = { CONTRACTEN };
