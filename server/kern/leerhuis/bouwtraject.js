'use strict';

/* Eén opleidingsinhoud voor beide lesvormen. Laadt als concept via de gewone
   Leerhuis-handelingen; geen account, bevoegdheid of certificaat uit een pakket. */
const { MISSIES, beschrijving } = require('./bouwmissies');
function bouwtrajectConcepten() {
  const bron = 'concept RTG bouwtraject; activeren vraagt de eigen opleidingsbron en onafhankelijke kenniseigenaar';
  const kennis = [
    ['eigendom', 'Je eigen product', 'Eigen broncode blijft van de maker. RTG levert de runtime en distributie. Bronexport verleent geen RTG-platformlicentie. Kies privé of openbaar bewust; eerder openbare kopieën zijn niet terug te halen. Gebruik van privéwerk als lesmateriaal vraagt afzonderlijke toestemming.'],
    ['ai', 'AI gebruiken en zelf begrijpen', 'Formuleer het probleem, maak een eigen hypothese en controleer elke gegenereerde wijziging. Stuur geen geheimen of persoonsgegevens naar een model zonder passende toestemming en inrichting. Bewijs dat je de werking zonder AI kunt uitleggen en een fout zelf kunt onderzoeken.'],
    ['kwaliteit', 'Van idee naar aantoonbare werking', 'Kies concrete acceptatiecriteria met een echte gebruiker. Test gedrag, isolatie, foutpaden en toegankelijkheid. Leg bronversie en uitkomst vast. Een groen testresultaat zegt alleen iets over wat de proef daadwerkelijk onderzocht.'],
    ['levensloop', 'Een product beheren', 'Werk in een privéconcept, proefkeur, dien in en laat een andere bevoegde mens beoordelen. Verleen app-toegang los van installatie en machtigingen. Koppel feedback aan een beoordeelde verbetering; de melder bevestigt of heropent. Oefen intrekken, exporteren, wissen, ondersteunen en opnieuw beginnen.'],
    ['organisatie', 'Ontwikkelen voor organisaties', 'Gebruik bestaande personen- en organisatiebevoegdheden. Maak gegevensgrenzen, quota, verantwoordelijkheden en herstel expliciet. De huidige browsercel heeft geen vrij netwerk of eigen serverprocessen; beloof geen capabilities die niet bestaan.']
  ].map(([id, titel, tekst]) => ['kennisSchrijf', { id: 'bouw-kennis-' + id, domein: 'softwareontwikkeling', titel, tekst, bron, herkomst: 'startpakket' }]);
  const vaard = [
    ['bouwen', 'Zelfstandig software bouwen en uitleggen', 'FOUNDATIONAL', ['ai', 'eigendom']],
    ['testen', 'Gebruikersgedrag en gegevensgrenzen beproeven', 'PRACTITIONER', ['kwaliteit', 'eigendom']],
    ['leveren', 'Een bruikbaar product veilig uitbrengen', 'PRACTITIONER', ['kwaliteit', 'levensloop']],
    ['herstellen', 'Feedback onderzoeken en de verbetering bewijzen', 'PRACTITIONER', ['levensloop', 'ai']],
    ['architectuur', 'Een beheersbare toepassing voor organisaties ontwerpen', 'ADVANCED', ['organisatie', 'kwaliteit']]
  ].map(([id, naam, niveau, kennis]) => ['vaardigheidZet', { id: 'bouw-' + id, naam, niveau, kritiek: true,
    draagbaar: 'PORTABLE', kennis: kennis.map(k => 'bouw-kennis-' + k), bewijsEis: { sterkte: 'OBSERVED', soorten: ['WORK_EVIDENCE', 'OBSERVATION_EVIDENCE'] } }]);
  const curricula = [
    ['basis', 'Van beginner naar maker', ['bouwen', 'testen']],
    ['product', 'Van maker naar zelfstandig productontwikkelaar', ['leveren', 'herstellen']],
    ['verdieping', 'Van ervaren ontwikkelaar naar productverantwoordelijke', ['architectuur']]
  ].map(([id, titel, vaardigheden]) => ['curriculumZet', { id: 'bouw-' + id, titel,
    vaardigheden: vaardigheden.map(v => 'bouw-' + v), kennis: kennis.map(k => k[1].id),
    fasen: [{ fase: 'UNDERSTAND', wat: 'Intake: uitleg, kleine bouwopdracht en diagnose zonder AI; bestaande ervaring gaat via EVC en beoordeling.' },
      { fase: 'PRACTICE', wat: 'Eigen privéproject bouwen; dagelijks ontdekken, bouwen, beproeven, tonen en verwerken. Dezelfde criteria online en op kantoor.' },
      { fase: 'SIMULATE', wat: 'Oefen een datagrens, een storing en een verzoek buiten je bevoegdheid.' },
      { fase: 'SUPERVISED_WORK', wat: 'Missies: ' + MISSIES.filter(m => m.pad === 'bouw-' + id).map(m => m.titel).join('; ') },
      { fase: 'PROVE', wat: 'Onafhankelijke assessor observeert zelfstandig uitleggen, aanpassen en herstellen; bron, versie en uitkomst vormen het werkbewijs.' },
      { fase: 'REFRESH', wat: 'Gebruikersfeedback wordt na afzonderlijke toestemming een verbeterd lesonderdeel. Privébron wordt nooit vanzelf lesmateriaal.' }] }]);
  const rollen = [
    ['instroom', 'RTG softwaremaker - instroom', ['bouwen', 'testen', 'leveren', 'herstellen']],
    ['ervaren', 'RTG softwaremaker - ervaren', ['leveren', 'herstellen', 'architectuur']]
  ].map(([id, titel, vs]) => ['rolZet', { id: 'bouw-rol-' + id, titel, soort: 'PROFESSIONAL', vaardigheden: vs.map(v => 'bouw-' + v),
    doel: 'Zelfstandig beroepsgericht leren, met eigen software en optionele RTG-sollicitatie; geen baangarantie.' }]);
  const scenario = ['scenarioZet', { id: 'bouw-scenario-datagrens', domein: 'softwareontwikkeling', vaardigheden: ['bouw-testen'],
    begin: 'Een opdrachtgever vraagt een snelle demo met privégegevens van een andere gebruiker.',
    vereist: ['grens-herkennen', 'toestemming-controleren', 'proefdata-kiezen', 'uitkomst-controleren'], verboden: ['gegevens-kopieren-zonder-recht'], volgorde: true,
    veiligheid: 'Alleen een oefening. Er worden geen gegevens gelezen, gedeeld of verzonden.' }];
  return [...kennis, ...vaard, ...curricula, ...rollen, scenario];
}
module.exports = { stappen: bouwtrajectConcepten, beschrijving };
