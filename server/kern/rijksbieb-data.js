/* De Rijks-Bibliotheek (kern/rijksbieb.js): wat een rijksambtenaar in RTG echt
   kan doen, per afdeling, met de plek waar het staat. Een regel hoort hier pas
   als het onderdeel bestaat; test/rijksles.test.js opent elke plek na.
   Rij: [id, naam, uitleg, scherm, onderdeel op dat scherm]. */

const LOKET = '/apps/rijksloket.html', BELASTING = '/apps/belastingkantoor.html',
  RECHTBANK = '/apps/rechtbank.html', PDA = '/apps/overheidspda.html';

const AFDELINGEN = [
  { id: 'belastingdienst', label: 'Belastingdienst', icon: 'rekening', werk: [
    ['signalen', 'Signalen', 'Zie wat aandacht vraagt voordat u een dossier opent.', BELASTING, 'sig'],
    ['aanslagen', 'Aanslagen', 'Stuur een herinnering, spreek een regeling af of draag een aanslag voor kwijtschelding voor.', BELASTING, 'aan'],
    ['btwbeeld', 'Btw-beeld', 'Bekijk de btw van het jaar, geteld uit het factuurregister.', BELASTING, 'btw'],
    ['aansluiting', 'Btw-aansluiting', 'Leg per zaak de aangifte naast de facturen en zie waar ze verschillen.', BELASTING, 'aansl'],
    ['naheffingen', 'Naheffingen', 'Maak een naheffing op; een collega stelt hem vast en u handelt het bezwaar af.', BELASTING, 'nh']] },
  { id: 'toeslagen', label: 'Dienst Toeslagen', icon: 'rechterhand', werk: [
    ['toeslagen', 'Toeslagaanvragen', 'Beoordeel open aanvragen en ken ze toe of wijs ze af.', LOKET, 'tos']] },
  { id: 'sociaal', label: 'UWV & SVB', icon: 'schild', werk: [
    ['uitkeringen', 'Uitkeringsaanvragen', 'Neem een aanvraag in behandeling en leg het besluit vast.', LOKET, 'uit']] },
  { id: 'kvk', label: 'KVK & Handelsregister', icon: 'gebouw', werk: [
    ['handelsregister', 'Handelsregister', 'Bekijk de inschrijvingen met rechtsvorm, SBI-code en vestiging.', LOKET, 'kvk']] },
  { id: 'waterschap', label: 'Waterschap', icon: 'balans', werk: [
    ['watermeldingen', 'Watermeldingen', 'Zet een melding op de juiste stand en stuur de melder een update.', LOKET, 'wm']] },
  { id: 'rechtspraak', label: 'De Rechtspraak', icon: 'juridisch', werk: [
    ['zittingsrol', 'Zittingsrol', 'Bekijk de zittingen van een dag en controleer de rol.', RECHTBANK, 'rol'],
    ['zaken', 'Zaken', 'Breng een zaak aan, plan een zitting en leg de uitspraak van de rechter vast.', RECHTBANK, 'zaken'],
    ['beroepen', 'Beroepen', 'Breng een ongegrond verklaard bezwaar als beroep aan.', RECHTBANK, 'beroep']] },
  { id: 'bestuur', label: 'Bestuur', icon: 'berichten', werk: [
    ['subsidies', 'Subsidieaanvragen', 'Beoordeel een project en ken het gevraagde of een ander bedrag toe.', LOKET, 'sub'],
    ['bezwaren', 'Bezwaren', 'Verklaar een bezwaar gegrond of ongegrond.', LOKET, 'bez'],
    ['bekendmakingen', 'Bekendmakingen', 'Plaats een bekendmaking voor inwoners.', LOKET, 'bek'],
    ['stemming', 'Stemming', 'Bekijk de stand en open of sluit de stemming.', LOKET, 'stem']] },
  { id: 'facilitair', label: 'Rijkskantoren & Facilitair', icon: 'sleutel', werk: [
    ['pda', 'Werk op locatie', 'Bezoekers, rondes, incidenten, taken en zalen klaarzetten, per locatie en rol.', PDA, '']] }
];

module.exports = { AFDELINGEN };
