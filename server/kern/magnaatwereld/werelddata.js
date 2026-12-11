'use strict';
const STEDEN = [
  { id: 'amsterdam', naam: 'Amsterdam', land: 'Nederland', zone: 'Europa', vraag: 78, kosten: 72, impact: 66 },
  { id: 'barcelona', naam: 'Barcelona', land: 'Spanje', zone: 'Europa', vraag: 74, kosten: 61, impact: 69 },
  { id: 'dubai', naam: 'Dubai', land: 'Verenigde Arabische Emiraten', zone: 'Midden-Oosten', vraag: 81, kosten: 77, impact: 48 },
  { id: 'new-york', naam: 'New York', land: 'Verenigde Staten', zone: 'Noord-Amerika', vraag: 88, kosten: 86, impact: 57 },
  { id: 'nairobi', naam: 'Nairobi', land: 'Kenia', zone: 'Afrika', vraag: 67, kosten: 43, impact: 84 },
  { id: 'singapore', naam: 'Singapore', land: 'Singapore', zone: 'Azië', vraag: 83, kosten: 81, impact: 71 },
  { id: 'tokyo', naam: 'Tokyo', land: 'Japan', zone: 'Azië', vraag: 85, kosten: 79, impact: 76 },
  { id: 'sao-paulo', naam: 'São Paulo', land: 'Brazilië', zone: 'Zuid-Amerika', vraag: 72, kosten: 54, impact: 79 }
];

/* Eén transparant wereldsignaal per dag. Plaatsnamen zijn echt; situaties en
   gevolgen blijven speldata. Het signaal bepaalt het eerste dossier van de
   dagdienst en geeft alle drie dossiers een gedeelde operationele context. */
const WERELDGEBEURTENISSEN = [
  {
    id: 'drukte-amsterdam', stadId: 'amsterdam', spelvorm: 'operatie',
    titel: 'Topdrukte rond Amsterdam', label: 'Capaciteit',
    beschrijving: 'Een grote zakelijke aankomstgolf zet partners, personeel en beschikbaarheid tegelijk onder druk.',
    effect: 'Vraag +8 · kosten +3'
  },
  {
    id: 'route-barcelona', stadId: 'barcelona', spelvorm: 'planning',
    titel: 'Routewijzigingen rond Barcelona', label: 'Reisketen',
    beschrijving: 'Meerdere synthetische reisdossiers hebben vandaag een gewijzigde aansluiting en een strakke overdracht nodig.',
    effect: 'Vraag +5 · ketendruk +7'
  },
  {
    id: 'betaalpiek-dubai', stadId: 'dubai', spelvorm: 'controle',
    titel: 'Betaalpiek in Dubai', label: 'Controle',
    beschrijving: 'Een hogere virtuele omzet levert extra signalen op die zorgvuldig moeten worden onderzocht zonder klanten te blokkeren.',
    effect: 'Omzet +9 · risico +4'
  },
  {
    id: 'service-new-york', stadId: 'new-york', spelvorm: 'gesprek',
    titel: 'Servicedruk in New York', label: 'Relatie',
    beschrijving: 'Reizigers stellen tegelijk veel wijzigingsvragen. Snelheid telt, maar privacy en persoonlijk eigenaarschap blijven leidend.',
    effect: 'Berichten +11 · reputatiegevoelig'
  },
  {
    id: 'impact-nairobi', stadId: 'nairobi', spelvorm: 'impact',
    titel: 'Nieuwe Foundation-kans in Nairobi', label: 'Impact',
    beschrijving: 'Een lokale doelgroep heeft behoefte aan een aantoonbaar bruikbare route van leren naar werk.',
    effect: 'Impactkans +12 · bewijs vereist'
  },
  {
    id: 'product-singapore', stadId: 'singapore', spelvorm: 'puzzel',
    titel: 'Productvraag uit Singapore', label: 'Product',
    beschrijving: 'Spelers lopen vast tussen twee bestaande RTG-stappen. De kleinste veilige productverbetering moet worden gevonden.',
    effect: 'Innovatiekans +8 · complexiteit +3'
  }
];

module.exports = { STEDEN, WERELDGEBEURTENISSEN };
