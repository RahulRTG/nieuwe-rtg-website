/* Schoolcontracten uit de proefronde: één schoolcode-grens, met het
   onderscheid tussen eigen herhaalbescherming en alleen de platformsleutel.
   De bouwers en bewijsteksten blijven centraal; dit verandert geen oordeel. */
'use strict';
module.exports = ({ gemerkt, metSleutel }) => {
  gemerkt('POST /api/foundation/school/bijdrage/maak', 'foundation.school.bijdrage.maak');
  gemerkt('POST /api/foundation/school/directie/mededeling', 'foundation.school.directie.mededeling');
  gemerkt('POST /api/foundation/school/excursie/maak', 'foundation.school.excursie.maak');
  gemerkt('POST /api/foundation/school/huiswerk/maak', 'foundation.school.huiswerk.maak');
  gemerkt('POST /api/foundation/school/les/geheugen', 'foundation.school.les.geheugen');
  gemerkt('POST /api/foundation/school/mededeling', 'foundation.school.mededeling');
  gemerkt('POST /api/foundation/school/nieuwsbrief', 'foundation.school.nieuwsbrief');
  gemerkt('POST /api/foundation/school/telefoonboom/maak', 'foundation.school.telefoonboom.maak');
  metSleutel('POST /api/foundation/school/aandacht', 'foundation.school.aandacht');
  metSleutel('POST /api/foundation/school/aanwezigheid/klas', 'foundation.school.aanwezigheid.klas');
  metSleutel('POST /api/foundation/school/belasting/klas', 'foundation.school.belasting.klas');
  metSleutel('POST /api/foundation/school/bijdrage/overzicht', 'foundation.school.bijdrage.overzicht');
  metSleutel('POST /api/foundation/school/denkfout/klas', 'foundation.school.denkfout.klas');
  metSleutel('POST /api/foundation/school/excursie/lijst', 'foundation.school.excursie.lijst');
  metSleutel('POST /api/foundation/school/hr/vervanging', 'foundation.school.hr.vervanging');
  metSleutel('POST /api/foundation/school/hulplijn/bewaking', 'foundation.school.hulplijn.bewaking');
  metSleutel('POST /api/foundation/school/hulplijn/klas', 'foundation.school.hulplijn.klas');
  metSleutel('POST /api/foundation/school/hulplijn/mijn', 'foundation.school.hulplijn.mijn');
  metSleutel('POST /api/foundation/school/klas', 'foundation.school.klas');
  metSleutel('POST /api/foundation/school/klas/team', 'foundation.school.klas.team');
  metSleutel('POST /api/foundation/school/koppel', 'foundation.school.koppel');
  metSleutel('POST /api/foundation/school/les/concept', 'foundation.school.les.concept');
  metSleutel('POST /api/foundation/school/les/start', 'foundation.school.les.start');
  metSleutel('POST /api/foundation/school/taalbeleid', 'foundation.school.taalbeleid');
  metSleutel('POST /api/foundation/school/telefoonboom', 'foundation.school.telefoonboom');
  metSleutel('POST /api/foundation/school/toets/bibliotheek', 'foundation.school.toets.bibliotheek');
  metSleutel('POST /api/foundation/school/toets/lijst', 'foundation.school.toets.lijst');
  metSleutel('POST /api/foundation/school/uitnodiging/antwoord', 'foundation.school.uitnodiging.antwoord');
  metSleutel('POST /api/foundation/school/vervanging/briefing', 'foundation.school.vervanging.briefing');
};
