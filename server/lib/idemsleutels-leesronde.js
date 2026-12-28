/* ============================================================================
   DE LEESRONDE VAN 28 DECEMBER 2026: ACHTTIEN VRAGEN DIE NIETS VERANDEREN.

   #813 en #826 bleven elk onder de schuldgrens van scripts/idemschuld.js en
   kwamen er samen dertien boven. Deze routes gebruiken POST omdat hun client een
   JSON-lijf meestuurt (een klascode, een dossiernummer, een werkruimte). De
   handlers schrijven niets, dus een herhaling leest gewoon de stand van nu.

   Elke regel is in de bron nagelezen, tot en met de functie eronder. Van de tien
   School-routes, afgekeurd en personalos/contract zag de herhalingsproef
   bovendien dat de opslag niet veranderde (IDEMPROEF.json, `opslag` leeg).

   DRIE DIE ER NIET BIJ STAAN, terwijl hun naam naar lezen klinkt:
     /api/asset/aanvragen             werkt eerst de betaalstand van het lid bij;
     /api/rtfos/opvang/voorzieningen  laat verlopen reserveringen vervallen;
     /api/office/service/rahul/...    vraagt het model om een antwoord.
   ========================================================================== */
'use strict';

const LEEST = { leest: true };

const SLEUTELS = {
  // School: de leraar en de leerling zien hun klas; server/school/
  'POST /api/foundation/school/leerplan/keur': LEEST,
  'POST /api/foundation/school/leerplan/raakt': LEEST,
  'POST /api/foundation/school/leerplan/officieel': LEEST,
  'POST /api/foundation/school/leerplan/school': LEEST,
  'POST /api/foundation/school/module/lijst': LEEST,
  'POST /api/foundation/school/module/mijn': LEEST,
  'POST /api/foundation/school/opdracht/lijst': LEEST,
  'POST /api/foundation/school/opdracht/inzending': LEEST,
  'POST /api/foundation/school/opdracht/mijn': LEEST,
  // een vaste vorm uit de leerstof, zonder AI; hij staat pas vast bij klaarzetten
  'POST /api/foundation/school/opdracht/rubric-concept': LEEST,

  // het nakijken van leerstof: het oordeel zelf (/oordeel) schrijft en staat hier niet
  'POST /api/leerstof/nakijken': LEEST,
  'POST /api/leerstof/nakijken/stuk': LEEST,
  'POST /api/office/leerstof/afgekeurd': LEEST,

  // het eigen project van een maker: een kopie van concept of gepubliceerde bundel
  'POST /api/appstore/persoon/project/lees': LEEST,
  'POST /api/appstore/uitgever/project/lees': LEEST,

  'POST /api/office/tarieven': LEEST,
  'POST /api/supplier/samenwerking/dossier': LEEST,
  'POST /api/personalos/contract': LEEST,
};

module.exports = { SLEUTELS };
