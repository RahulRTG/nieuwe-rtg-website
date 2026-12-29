/* AI (deelmodule): de VASTE ANTWOORDEN, voor een installatie zonder Claude
   API-sleutel -- en dat is elke demo en de hele toetssuite. Dit is dus niet het
   randgeval maar het gewone geval, en het is de tekst die in de praktijk het
   vaakst verstuurd wordt.

   Waarom apart van ./prompt: dat bestand gaat over de instructie AAN het model
   en dit over wat er uitgaat als er geen model is. Twee dingen, twee bestanden
   -- en prompt.js liep met deze tekst erbij over de 10 kB-grens (check.js
   regel 13), wat de natuurlijke naad alleen maar bevestigde. */
'use strict';

/* Regelgestuurde werkantwoorden wanneer er geen AI-provider is.

   HET REGISTER HOORT BIJ DE PAS, OOK HIER.

   AI_TONE in kern/ai.js is er stellig over: de RTG Pass tutoyeert (je/jij),
   Lifestyle en Business spreken met u. Die regel zat alleen in de SYSTEM
   PROMPT, en die geldt uitsluitend als er een API-sleutel is. Zonder sleutel
   -- de handmatige stand en de hele toetssuite -- kwamen deze vaste antwoorden eruit,
   en die stonden allemaal in de u-vorm. Een lid met een RTG Pass werd dus
   vousvoyeerd door de app die hem juist zou tutoyeren.

   Dat is dezelfde vorm als de fout die hieronder staat beschreven: de regel
   stond er wel, maar keek langs de tekst die in de praktijk verstuurd wordt.
   Vandaar dat het register nu in de antwoorden zelf zit, met de pas als
   invoer, en dat test/menselijkverkeer.test.js erop let.

   EN DE REIS HOORT BIJ HET LID, OOK HIER.

   Deze antwoorden waren woordelijk geschreven voor de DEMO-reis uit de seed:
   Ibiza in juli, 25-31 graden, een boot naar Formentera om 10:00 en een tafel
   bij Sal de Mar om 21:00. Elk lid kreeg ze, ook wie zich net had aangemeld en
   nergens heen ging. Rahul vertelde die mensen dus over een reis die niet
   bestond, met een temperatuur die niemand had gemeten -- en dat is precies wat
   de merkregel verbiedt.

   Nu draagt elk antwoord de reis van het lid mee (`reis`, uit
   kern/lid.js ledenInhoudVan). Is die er niet, dan zegt Rahul dat gewoon en
   vraagt hij waar het heen moet: een leeg dossier is een uitnodiging, geen
   gat om met verzinsels te vullen. */
function cannedAnswer(q, tier, reis) {
  const l = String(q || '').toLowerCase().trim();
  // rtg tutoyeert; lifestyle en business (en alles wat we niet kennen) niet
  const jij = tier === 'rtg';
  const kies = (uVorm, jeVorm) => (jij ? jeVorm : uVorm);
  const je = (u, j) => (jij ? j : u);           // los voornaamwoord in een zin
  const r = reis && reis.dest ? reis : null;
  const waarheen = r ? r.dest + (r.dates ? ' (' + r.dates + ')' : '') : null;
  // het onderdeel dat nog niet vaststaat: daar wacht Rahul echt op
  const inAanvraag = r && (r.items || []).find(i => i.status === 'req');
  // "waar wil je heen": de vaste wedervraag zodra er nog geen reis is
  const vraagReis = kies(
    'Zet eerst uw reis in RTG Reizen, dan weet ik waar het om gaat. Waar mag het heen?',
    'Zet eerst je reis in RTG Reizen, dan weet ik waar het om gaat. Waar mag het heen?');

  /* DIT ANTWOORD BEGON MET "GEREGELD." EN DAT WAS NIET WAAR.

     Het gaat uit zodra een lid ja zegt op een aanbod ("ja", "graag", "doe
     maar", "regel het") en het beweerde dat de paklijst klaarstond en het
     dagplan was INGEPLAND, tot en met een boot van 10:00 en een tafel om
     21:00. Er wordt hier niets geboekt: dit is het vaste antwoord voor een
     installatie zonder API-sleutel, en dat is de handmatige stand en de suite.

     De merkregel is dat de AI nooit bevestigt dat iets geregeld is. De prompt
     draagt die regel sinds de vorige ronde, en juist dit antwoord ontsnapte:
     de toets die erop let filtert regels die met een quote beginnen, en deze
     begint met `return`. De grendel stond er dus, en keek langs de enige
     tekst die in de praktijk verstuurd wordt.

     Ook "ik zet het voor u in gang" was niet waar: er ging geen aanvraag uit.
     Nu zegt hij dat er niets is verstuurd, en waar het lid het zelf aanvraagt. */
  if (/^(ja|graag|ja graag|doe maar|prima|goed|regel het|ja, regel het)\b/.test(l)) {
    if (!r) return kies(
      'Er staat nog geen reis van u in het systeem, dus er is niets in aanvraag en niets bevestigd. ' + vraagReis,
      'Er staat nog geen reis van je in het systeem, dus er is niets in aanvraag en niets bevestigd. ' + vraagReis);
    return kies(
      'Ik kan hier zelf niets aanvragen: er is dus niets verstuurd en niets bevestigd. U vraagt het aan bij het onderdeel zelf in het menu. Wat er al loopt voor ' + waarheen + ', staat in uw reisoverzicht.',
      'Ik kan hier zelf niets aanvragen: er is dus niets verstuurd en niets bevestigd. Je vraagt het aan bij het onderdeel zelf in het menu. Wat er al loopt voor ' + waarheen + ', staat in je reisoverzicht.');
  }

  if (l.includes('inpak') || l.includes('paklijst') || l.includes('koffer')) {
    if (!r) return kies(
      'Een paklijst maak ik op de bestemming, het seizoen en wat u daar gaat doen -- anders is het een willekeurig lijstje. ' + vraagReis,
      'Een paklijst maak ik op de bestemming, het seizoen en wat je daar gaat doen -- anders is het een willekeurig lijstje. ' + vraagReis);
    return kies(
      'Voor ' + waarheen + ': kleding voor de dagen buiten, iets nets voor de avonden, en de documenten en medicijnen apart. Kijk vlak voor vertrek nog naar het weer.',
      'Voor ' + waarheen + ': kleding voor de dagen buiten, iets nets voor de avonden, en de documenten en medicijnen apart. Kijk vlak voor vertrek nog naar het weer.');
  }

  if (l.includes('visum') || l.includes('paspoort') || l.includes('document')) {
    if (!r) return kies(
      'Welke documenten u nodig heeft hangt af van waar u heen gaat en met welk paspoort u reist. De Reiswijzer laat het per land zien. ' + vraagReis,
      'Welke documenten je nodig hebt hangt af van waar je heen gaat en met welk paspoort je reist. De Reiswijzer laat het per land zien. ' + vraagReis);
    return kies(
      'Voor ' + r.dest + ' staan de visumregels in de Reiswijzer, bedoeld voor een Nederlands paspoort. Controleer ze voor vertrek bij het reisadvies van Buitenlandse Zaken; zelf nazoeken kan ik nu niet.',
      'Voor ' + r.dest + ' staan de visumregels in de Reiswijzer, bedoeld voor een Nederlands paspoort. Controleer ze voor vertrek bij het reisadvies van Buitenlandse Zaken; zelf nazoeken kan ik nu niet.');
  }

  if (l.includes('weer')) {
    return 'Ik heb geen weerbericht om uit te putten en ga er niet naar raden. Kijk vlak voor vertrek bij het KNMI of de weerdienst van ' + (r ? r.dest : je('uw', 'je') + ' bestemming') + '.';
  }

  if (l.includes('plan') || l.includes('dag') || l.includes('doen')) {
    return kies(
      'Een dagplan ' + (r ? 'voor ' + r.dest + ' ' : '') + 'begint met rust: doe de drukste plek vroeg en houd de middag vrij. Aanvragen doet u bij het onderdeel zelf in het menu; ik leg hier niets vast.',
      'Een dagplan ' + (r ? 'voor ' + r.dest + ' ' : '') + 'begint met rust: doe de drukste plek vroeg en houd de middag vrij. Aanvragen doe je bij het onderdeel zelf in het menu; ik leg hier niets vast.');
  }

  if (l.includes('restaurant') || l.includes('eten') || l.includes('diner')) {
    if (inAanvraag) return kies(
      inAanvraag.title + ' staat nog in aanvraag; zodra de partner reageert, ziet u dat in uw reisoverzicht.',
      inAanvraag.title + ' staat nog in aanvraag; zodra de partner reageert, zie je dat in je reisoverzicht.');
    return kies(
      'Welke restaurants bij RTG zijn aangesloten, ziet u in de app; daar vraagt u ook een tafel aan. Ik kan er hier geen voor u reserveren.',
      'Welke restaurants bij RTG zijn aangesloten, zie je in de app; daar vraag je ook een tafel aan. Ik kan er hier geen voor je reserveren.');
  }

  return kies(
    'De vrije AI-verrijking is nu niet actief. Alle onderdelen blijven beschikbaar via de schermen en vaste opdrachten. Ik kan u hier direct helpen met paklijsten, documenten, planning en aanvragen; voor een andere vraag kiest u het betreffende onderdeel in het menu.',
    'De vrije AI-verrijking is nu niet actief. Alle onderdelen blijven beschikbaar via de schermen en vaste opdrachten. Ik kan je hier direct helpen met paklijsten, documenten, planning en aanvragen; voor een andere vraag kies je het betreffende onderdeel in het menu.');
}

module.exports = { cannedAnswer };
