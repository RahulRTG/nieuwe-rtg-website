'use strict';

/* Eén opleidingsinhoud voor beide lesvormen. Laadt als concept via de gewone
   Leerhuis-handelingen; geen account, bevoegdheid of certificaat uit een pakket. */
const MISSIES = [
  ['basis', 'Je eerste eigen app', 'Maak vandaag iets bruikbaars voor één persoon. Verander de bron, bewaar het privé en leg zonder AI uit hoe de knop werkt.', 'Een werkend privéconcept, eigen bronexport en een uitleg van invoer naar resultaat.'],
  ['basis', 'De gebruiker verrast je', 'Laat iemand een taak uitvoeren zonder aanwijzingen. Noteer waar die vastloopt en verbeter dat ene moment.', 'Een waarneming met toestemming, een wijziging en een tweede gebruiksproef.'],
  ['basis', 'AI krijgt ongelijk', 'Laat een AI een oplossing voorstellen. Zoek een geval waarin die faalt; schrijf een controle die het verschil zichtbaar maakt.', 'De hypothese, falende proef, eigen correctie en controle van de uitkomst.'],
  ['basis', 'Jouw data, jouw grens', 'Bouw met eigen opslag. Probeer bewust het potje van een ander te bereiken en test weigeren, intrekken en wissen.', 'Bewijs van isolatie, eigen export en een herstelroute zonder gegevensverlies.'],
  ['product', 'Een echte opdrachtgever', 'Onderzoek één echte behoefte en maak met de gebruiker drie controleerbare acceptatiecriteria. Spreek eigendom en wat je niet bouwt af.', 'Een begrensde opdracht; de maker houdt zijn eigen werk en deelt alleen met toestemming.'],
  ['product', 'De storingsoefening', 'Laat een fout optreden, ontdek de oorzaak en herstel. Bewijs dat een herhaling geen dubbele handeling veroorzaakt.', 'Een reproduceerbare fout, diagnose, herstel en controle door een ander.'],
  ['product', 'Iedereen kan meedoen', 'Loop de hoofdtaak met toetsenbord en schermlezer door. Herstel een blokkade en laat dezelfde taak opnieuw uitvoeren.', 'De gemeten taak, hulpmiddelen, bevindingen en hercontrole; geen keurmerk op eigen verklaring.'],
  ['product', 'De eerste besloten release', 'Dien je versie in, verwerk de onafhankelijke beoordeling, nodig een tester uit en laat die zelf installeren en machtigingen kiezen.', 'Een beoordeelde versie, aangenomen uitnodiging en gecontroleerde intrekking.'],
  ['product', 'Van feedback naar bevestiging', 'Laat de tester een probleem delen. Onderzoek het, publiceer een beoordeelde verbetering en vraag de tester de uitkomst te controleren.', 'Bronversie, melding, nieuwe versie en bevestiging of heropening door de tester.'],
  ['verdieping', 'Bouwen voor een organisatie', 'Ontwerp tenantgrenzen, beheer, verbruiksbudget en overdracht. Toon welke benodigde capabilities vandaag wel en niet bestaan.', 'Een architectuurbesluit, grensproeven en eerlijk zichtbaar gedrag bij ontbrekende voorzieningen.'],
  ['verdieping', 'De omgekeerde demo', 'Een ander probeert je app kapot te maken. Verdedig je keuzes zonder AI-hulp en herstel daarna één gevonden probleem met AI waar zinvol.', 'Een onafhankelijke observatie van begrip, tests, herstel en eigenaarschap.'],
  ['verdieping', 'Jouw product blijft van jou', 'Kies privé blijven of openbaar indienen, draag beheer over, exporteer je bron en oefen stoppen en opnieuw beginnen.', 'Een eigen portfolio, beheerplan, gegevensuitgang en optionele afzonderlijke RTG-sollicitatie.']
].map(([pad, titel, opdracht, resultaat], i) => ({ nummer: i + 1, pad: 'bouw-' + pad, titel, opdracht, resultaat }));
const DAG = [
  'Ontdek: kies met je begeleider één vraag die vandaag aantoonbaar verschil maakt.',
  'Bouw: maak de kleinste werkende verandering en leg de eigen keuzes vast.',
  'Beproef: laat een mens of een controle je aanname proberen te weerleggen.',
  'Toon: demonstreer wat werkt, wat nog niet werkt en waar je hulp nodig hebt.',
  'Verwerk: bewaar het bewijs en kies op basis daarvan de volgende stap.'
];
function beschrijving(paden) {
  const set = new Set(paden);
  return { titel: 'Niet wachten op de toekomst, leer haar zelf bouwen', dag: DAG,
    online: 'Samen starten via de afgesproken verbinding, zelfstandig bouwen, gedeelde review en persoonlijke terugkoppeling.',
    kantoor: 'Samen starten op kantoor, zelfstandig bouwen, een live gebruiksproef en persoonlijke terugkoppeling.',
    grens: 'Je begeleider bepaalt met jou tempo en begeleiding. Dezelfde bewijscriteria gelden online en op kantoor. Een Store-keuring is geen beoordeling van jouw vakmanschap.',
    missies: MISSIES.filter(m => set.has(m.pad)) };
}
function stappen() {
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
module.exports = { stappen, beschrijving };
