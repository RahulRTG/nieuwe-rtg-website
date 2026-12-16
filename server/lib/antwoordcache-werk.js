'use strict';
// Werkantwoorden controleren bij elke aanvraag de actuele bevoegdheid.
// De bestaande domeinbon blijft buiten antwoordcaches; de grootboeklezing ook.
module.exports = Object.freeze([
  // De domeinbon controleert eerst de actuele rol; een antwoordcache mag die niet overslaan.
  'POST /api/bedrijf/praktijk/delen',
  'POST /api/bedrijf/praktijk/leverancier',
  'POST /api/bedrijf/praktijk/betaalverzoek',
  'POST /api/werk-leverancier/beeld',
  'POST /api/werk-leverancier/besluit',
  'POST /api/werk-gast/betaling/start',
  'POST /api/werk-gast/betaling/status',
  'POST /api/bedrijf/praktijk/inrichten',
  'POST /api/bedrijf/praktijk/aanbod',
  'POST /api/bedrijf/praktijk/vraag',
  'POST /api/bedrijf/praktijk/stap',
  'POST /api/werk-gast/beeld',
  'POST /api/werk-gast/besluit',
  'POST /api/bedrijf/ondernemen',
  'POST /api/bedrijf/ondernemen/scenario',
  'POST /api/bedrijf/uitgave/maak',
  'POST /api/bedrijf/uitgave/beoordeling',
  'POST /api/bedrijf/uitgave/goedkeuring/intrekken',
  'POST /api/bedrijf/keur',
  'POST /api/bedrijf/keuring',
  'POST /api/bedrijf/uitgaven',
  'POST /api/bedrijf/uitgave/betaald',
  'POST /api/bedrijf/uitgave/betaal',
  'POST /api/bedrijf/ondernemen/grootboek/beeld'
]);
