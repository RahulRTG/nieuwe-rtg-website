'use strict';

/* Leeropdrachten en dagritme vormen het leesbare programma. Dezelfde missies
   voeden het eigen leerpad en de curriculumconcepten; dit register verleent
   geen opleidingsrol en produceert geen bewijs van vakmanschap. */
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
module.exports = { MISSIES, beschrijving };
