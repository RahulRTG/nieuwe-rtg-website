/* ============================================================================
   VIJFTIEN "MAAK"-ROUTES WAAR EEN DUBBELTIK ER TWEE GAF.

   Gevonden op 30 december 2026, toen de herhaalproef hier voor het eerst bij het
   werk kwam: zonder sleutel maakte de tweede oproep een tweede incident, post,
   voertuig of product. De schermen sturen geen sleutel mee.

   WAAROM `velden` EN NIET `zelfdeVerzoek`: bij een melding is de tekst juist wat
   twee meldingen onderscheidt, en die hoort dus mee te tellen. `nietMet: 'id'`:
   met een id werkt de route iets bij, en dat voert altijd uit.
   ========================================================================== */
'use strict';

const SLEUTELS = {
  'POST /api/agenda/bewaar': { velden: ['titel', 'datum', 'tijd', 'eind', 'plek', 'herhaal'], nietMet: 'id' },
  'POST /api/supplier/boerderij/ai': { zelfdeVerzoek: true },
  'POST /api/kmar/incident': { velden: ['zone', 'soort', 'tekst'] },
  'POST /api/supplier/hulp/melding/maak': { velden: ['tekst', 'plek', 'prio'] },
  'POST /api/supplier/beveiliging/pda/incident': { velden: ['postId', 'post', 'soort', 'ernst', 'tekst'] },
  'POST /api/supplier/beveiliging/post': { velden: ['naam', 'adres', 'klant'], nietMet: 'id' },
  'POST /api/supplier/def/eenheid/maak': { velden: ['naam', 'soort', 'sterkte'] },
  'POST /api/supplier/def/oefening/maak': { velden: ['naam', 'wanneer', 'locatie', 'doel'] },
  'POST /api/supplier/groothandel/product': { velden: ['naam', 'categorie', 'eenheid', 'inkoopPrijs', 'consumentPrijs'], nietMet: 'id' },
  'POST /api/supplier/mob/voertuig': { velden: ['categorie', 'naam', 'registratie'], nietMet: 'id' },
  'POST /api/supplier/retail/collectie': { velden: ['action', 'naam', 'seizoen', 'jaar'], nietMet: 'id' },
  'POST /api/supplier/thuis/huis': { velden: ['huis'], nietMet: 'id' },
  'POST /api/sport/moment/maak': { velden: ['tekst', 'beeld'] },
  'POST /api/sport/team/maak': { velden: ['naam', 'categorie', 'competitie', 'trainer'] },
  'POST /api/sport/wedstrijd/maak': { velden: ['teamId', 'tegenstander', 'thuis', 'datum', 'tijd', 'veld'] }
};

module.exports = { SLEUTELS };
