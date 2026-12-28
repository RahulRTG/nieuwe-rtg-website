/* Scenario-inhoud voor de synthetische hospitalitysimulatie: routes,
   verstoringen en fases. De simulatiemotor voert de overgangen uit. */
'use strict';
const ROUTES={ __proto__: null,
  goud:{naam:'Gouden dienst',druk:64,chaos:0,tekst:'Een volledige gastreis met normale druk.'},
  rood:{naam:'Rode afwijking',druk:78,chaos:1,tekst:'Eén operationele fout vraagt zichtbaar herstel.'},
  zwart:{naam:'Zwarte samenloop',druk:96,chaos:3,tekst:'Meerdere verstoringen versterken elkaar.'},
  platina:{naam:'Platina herstel',druk:88,chaos:2,tekst:'Een zware dienst wordt uitzonderlijk goed hersteld.'}
};
const INCIDENTEN=[
  {id:'ziek',titel:'Kok meldt zich ziek',as:'mensen',zwaarte:18,keuzes:['herverdelen','menu verkleinen','extern oproepen']},
  {id:'allergie',titel:'Allergiecontrole op de pas',as:'veiligheid',zwaarte:24,keuzes:['menselijke dubbelcheck','gerecht vervangen','stop uitgifte']},
  {id:'regen',titel:'Terras sluit door regen',as:'capaciteit',zwaarte:20,keuzes:['herplaatsen','tijdsloten spreiden','partnerlocatie']},
  {id:'pin',titel:'Betaalprovider hapert',as:'geld',zwaarte:16,keuzes:['offline wachtrij','alternatieve provider','menselijke registratie']},
  {id:'koeling',titel:'Koeling buiten bandbreedte',as:'veiligheid',zwaarte:26,keuzes:['batch blokkeren','reservevoorraad','service beperken']},
  {id:'dubbel',titel:'Laatste tafel dubbel geclaimd',as:'belofte',zwaarte:19,keuzes:['eerlijk alternatief','wachtbeleving','partnerlocatie']},
  {id:'document',titel:'Onboardingdocument ontbreekt',as:'mensen',zwaarte:14,keuzes:['veilig blokkeren','persoonlijk aanvullen','start uitstellen']},
  {id:'levering',titel:'Leverancier komt te laat',as:'capaciteit',zwaarte:17,keuzes:['reservevoorraad','kaart beperken','partnerleverancier']},
  {id:'noshow',titel:'Reservering verschijnt niet',as:'gast',zwaarte:11,keuzes:['wachtlijst bellen','tafel vrijgeven','persoonlijk navragen']},
  {id:'privacy',titel:'Gast trekt aankomsttoestemming in',as:'veiligheid',zwaarte:12,keuzes:['tracking stoppen','handmatige ontvangst','gegevens minimaliseren']}
];
const FASES=['ontdekken & solliciteren','onboarding & reserveren','planning & levering','aankomst & ontvangst','bestellen & produceren','service & herstel','betalen & vertrek','nazorg & loon'];
module.exports = { ROUTES, INCIDENTEN, FASES };
