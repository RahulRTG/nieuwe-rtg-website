'use strict';
const KANSEN = [
  {
    sleutel: 'toegankelijk-op-reis', spoor: 'rtf', naam: 'RTF Toegankelijk op reis',
    ontbreekt: ['toegankelijkheid', 'ondersteunende-technologie'],
    nodig: ['tickets', 'ov', 'onderweg'],
    probleem: 'Reizigers met een zicht-, gehoor- of prikkelbeperking moeten informatie nu vaak zelf uit meerdere stappen samenvoegen.',
    doelgroep: 'Reizigers die extra ondersteuning nodig hebben',
    oplossing: 'Een rustige reisassistent met stap-voor-stap informatie, toegankelijkheidsvoorkeuren en een menselijke overdracht.',
    impact: 'Meer zelfstandigheid en minder uitval onderweg', risico: 'hoog; toegankelijkheidsclaims moeten met de doelgroep worden getest'
  },
  {
    sleutel: 'groene-reisketen', spoor: 'rtg', naam: 'RTG Reisimpact Planner',
    ontbreekt: ['co2', 'duurzaam', 'emissie'],
    nodig: ['tickets', 'ov', 'onderweg'],
    probleem: 'De reisketen kan vervoer plannen, maar maakt de verwachte milieu-impact nog niet als één begrijpelijke keuze zichtbaar.',
    doelgroep: 'Leden en bedrijven die aantoonbaar bewuster willen reizen',
    oplossing: 'Vergelijk routes op tijd, prijs, toegankelijkheid en geschatte impact, met transparante aannames.',
    impact: 'Betere keuzes en een meetbare verduurzamingsroute', risico: 'middel; brondata en rekenmethode moeten uitlegbaar blijven'
  },
  {
    sleutel: 'foundation-groeipad', spoor: 'rtf', naam: 'RTF GroeiPad',
    ontbreekt: ['mentor', 'groeipad', 'leerroute'],
    nodig: ['foundation-school', 'werk-rtf', 'member-werk'],
    probleem: 'Leren, vrijwilligerswerk en betaald werk bestaan, maar vormen nog geen doorlopende route voor iemand die wil doorgroeien.',
    doelgroep: 'Jongeren, herstarters en mensen met afstand tot werk',
    oplossing: 'Een persoonlijk groeipad dat oefeningen, begeleiding, praktijkervaring en passende vacatures veilig verbindt.',
    impact: 'Van losse kansen naar aantoonbare ontwikkeling', risico: 'middel; voorkom automatische selectie of uitsluiting'
  },
  {
    sleutel: 'kleine-zaak-cockpit', spoor: 'rtg', naam: 'RTG Kleine Zaak Cockpit',
    ontbreekt: ['zzp-cockpit', 'eenmanszaak'],
    nodig: ['supplier-finance', 'supplier-pos', 'staff'],
    probleem: 'Kleine partners hebben dezelfde operationele onderdelen als grote zaken, maar niet dezelfde tijd of specialisten.',
    doelgroep: 'Zelfstandigen en kleine lokale reis- en horecapartners',
    oplossing: 'Eén rustige dagcockpit voor omzet, bezetting, open acties en eenvoudige vooruitblik.',
    impact: 'Minder administratie en snellere bijsturing', risico: 'laag; start alleen met afgeleide, niet-bindende inzichten'
  }
];

module.exports = { KANSEN };
