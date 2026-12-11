/* De pasgebonden vermogens en hun bestaande toelichting. rechten.js berekent
   overerving, modi en lagen; dit register verleent zelf geen toegang. */
'use strict';
const ERBIJ = {
  /* De gratis pas. Een volwaardig sociaal netwerk, geen uitgeklede demo:
     plaatsen, lezen, reageren, verhalen, genootschappen, chatten. Wat hij niet
     krijgt is de professionele wereld en het gereedschap eromheen. */
  rtg: [
    'feed.lezen', 'feed.plaatsen', 'feed.reageren',
    'verhalen', 'snaps', 'genootschap', 'chat', 'profiel.persoonlijk',
    'zoeken.eenvoudig'
  ],
  /* Lifestyle: de professionele wereld gaat open, plus het gereedschap dat bij
     andere platformen achter een abonnement zit. Inbegrepen, niet verkocht. */
  lifestyle: [
    'modus.business', 'zakelijk.feed', 'zakelijk.gids', 'zakelijk.verbinden',
    'profiel.professioneel', 'profiel.creator',
    'zoeken.geavanceerd', 'inzicht.profielbezoek', 'inzicht.bereik',
    'netwerk.analyse', 'kansenbord.plaatsen', 'ai.netwerk'
  ],
  /* Business: de kant van de onderneming. Werven, verkopen, en het bedrijf
     zelf als profiel. */
  business: [
    'profiel.ondernemer', 'werving.talentpool', 'werving.suite', 'sales.leads',
    'inzicht.bedrijf', 'ai.recruiter', 'ai.sales'
  ]
};

const BESCHRIJVEND = {
  'modus.business': 'Wordt in dit bestand zelf afgedwongen (MODI + modusOpen); de scan telt rechten.js bewust niet mee.',
  'feed.lezen': 'De feed is een leeslaag; de poort zit op de modus (modus.business) en op de bron.',
  'feed.plaatsen': 'Plaatsen loopt nooit via deze laag -- De Salon, Pulse en het prikbord keuren hun eigen posts.',
  'feed.reageren': 'Reageren hoort bij de app die de post bezit, met de keuring van die app.',
  'verhalen': 'De 24-uurs verhalen hebben hun eigen poort in kern/sociaal/snaps.js (de vriendengraaf).',
  'snaps': 'Idem: een snap is een een-op-een-ding en wordt daar bewaakt, niet hier.',
  'chat': 'Berichten is een EIGEN app (comm.html) met een eigen deelnemerspoort; zie kern/wereld/koppel.js.',
  'zoeken.eenvoudig': 'Zoeken op codenaam zit in de vriendenlaag en is er voor iedereen; dit zegt alleen dat de gratis pas het heeft.',
  'zakelijk.gids': 'Zelfde deur als zakelijk.feed: routes/zakelijk.js poort het hele domein in een keer.',
  'zakelijk.verbinden': 'Zelfde deur als zakelijk.feed; verbinden rijdt bovendien mee op de gewone vriendengraaf.',
  'profiel.persoonlijk': 'De profiellagen worden niet met magVan gepoort maar met lagenVoor(); dat is dezelfde lijst, een andere ingang.',
  'profiel.professioneel': 'Ook een laag: gepoort met lagenVoor(), en de inhoud komt uit RTG Zakelijk.',
  'profiel.creator': 'Ook een laag: gepoort met lagenVoor(); het gereedschap zelf woont bij de zaak.',
  'profiel.ondernemer': 'Ook een laag: gepoort met lagenVoor(), gevuld uit de sleutelbos van kern/eenaccount.js.',
  // Besluit 23 september 2026, ARBEID.md par. 7a: geen poort op de pas.
  'werving.suite': 'De keten van vacature tot loon (werving, aanname, dienstverband via kern/concern/aanname.js, ' +
    'contract, loonrun) wordt bij de ZAAK gepoort; een werknemer koopt nooit een pas. Assessments met opzet niet: ' +
    'een cijfer op een mens is een grens.'
};

const TRAP = ['rtg', 'lifestyle', 'business'];
module.exports = { ERBIJ, BESCHRIJVEND, TRAP };
