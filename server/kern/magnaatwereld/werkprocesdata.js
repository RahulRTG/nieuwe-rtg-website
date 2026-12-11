'use strict';
/* De eerste volledige verticale werkroute. Dit is bewust geen quiz: de speler
   opent drie bestaande RTG-schermen en legt tussendoor de intake, overdracht en
   terugkoppeling vast. Alle velden eindigen uitsluitend in het synthetische
   Magnaat-dossier. Nieuwe werkprocessen kunnen later uit de Capability Graph
   dezelfde stapsoorten gebruiken. */
const KANTOORWERKPROCESSEN = [{
  id: 'service-reiswijziging', naam: 'Reiswijziging volledig afhandelen',
  afdeling: 'klantenservice', afdelingNaam: 'Klantenservice', rol: 'Service-regisseur',
  codeFamilies: ['/api/member/berichten', '/api/mob/reis', '/api/bedrijf/mijnwerk'],
  spelvorm: 'gesprek', veiligheidsniveau: 'geel',
  briefing: 'Een reiziger heeft een wijziging met een strakke aansluiting. Neem het dossier aan, controleer de reisketen, wijs eigenaarschap toe en koppel de oplossing terug.',
  stappen: [
    { soort: 'software', doel: 'link:berichten', schermNaam: 'Berichten', vraag: 'Open Berichten en lees het beveiligde verzoek.', uitleg: 'Het oefenbericht is geopend zonder echte communicatie te laden.' },
    { soort: 'formulier', vraag: 'Leg de intake vast.', uitleg: 'Een bruikbare intake bevat urgentie, doel en alleen noodzakelijke gegevens.', velden: [
      { id: 'samenvatting', label: 'Kern van de vraag', type: 'tekst', verplicht: true, min: 12, max: 180, placeholder: 'Bijvoorbeeld: aansluiting na routewijziging controleren' },
      { id: 'urgentie', label: 'Urgentie', type: 'keuze', verplicht: true, opties: ['Normaal', 'Vandaag', 'Direct veiligheidsrisico'] },
      { id: 'toestemming', label: 'Alleen noodzakelijke dossiergegevens gebruiken', type: 'vink', verplicht: true }
    ] },
    { soort: 'software', doel: 'tab:reizen', schermNaam: 'Reizen', vraag: 'Open Reizen en controleer de route en afhankelijkheden.', uitleg: 'De synthetische reisketen is gecontroleerd.' },
    { soort: 'formulier', vraag: 'Leg de gecontroleerde oplossing vast.', uitleg: 'De oplossing noemt de route, het controlepunt en een terugvaloptie.', velden: [
      { id: 'oplossing', label: 'Voorgestelde oplossing', type: 'tekst', verplicht: true, min: 16, max: 240, placeholder: 'Nieuwe aansluiting, bevestiging en terugvaloptie' },
      { id: 'ketencheck', label: 'Aansluiting, partner en tijdvenster gecontroleerd', type: 'vink', verplicht: true }
    ] },
    { soort: 'software', doel: 'os:werk', schermNaam: 'Werk', vraag: 'Open Werk en leg de interne overdracht vast.', uitleg: 'De werkvoorraad is geopend in de trainingskopie.' },
    { soort: 'formulier', vraag: 'Wijs een eigenaar en controlemoment toe.', uitleg: 'Een dossier blijft pas beheersbaar als duidelijk is wie en wanneer controleert.', velden: [
      { id: 'eigenaar', label: 'Dossiereigenaar', type: 'keuze', verplicht: true, opties: ['Ikzelf', 'Reisregie', 'Partner-support'] },
      { id: 'controle', label: 'Volgend controlemoment', type: 'keuze', verplicht: true, opties: ['Binnen 15 minuten', 'Binnen 1 uur', 'Voor vertrek'] }
    ] },
    { soort: 'software', doel: 'link:berichten', schermNaam: 'Berichten', vraag: 'Ga terug naar Berichten voor de afsluiting.', uitleg: 'Het beveiligde oefenkanaal is opnieuw geopend.' },
    { soort: 'formulier', vraag: 'Koppel de oplossing terug en sluit het dossier.', uitleg: 'De reiziger weet nu wat is geregeld, wie eigenaar is en wanneer opnieuw wordt gecontroleerd.', velden: [
      { id: 'terugkoppeling', label: 'Bericht aan de reiziger', type: 'tekst', verplicht: true, min: 20, max: 300, placeholder: 'Wat is geregeld, wie bewaakt het en wat is de volgende stap?' },
      { id: 'bevestigd', label: 'Oplossing, eigenaar en volgende stap zijn genoemd', type: 'vink', verplicht: true }
    ] }
  ]
}];

module.exports = { KANTOORWERKPROCESSEN };
