/* RTG Evening OS: DE SAMENSTELLER -- van een wens naar een plan.

   "Ik wil zaterdag een ontspannen avond met vier vrienden, goed eten, niet te
   druk, budget tachtig euro per persoon en uiterlijk half een thuis."

   DE ENIGE REGEL DIE ER ECHT TOE DOET: deze laag stelt alleen voor wat er
   BESTAAT. Geen verzonnen zaken, geen bedachte cocktailbar, geen taxi van een
   vervoerder die we niet hebben. Een avondplanner die gaten opvult met
   plausibele namen is precies het soort software dat één keer werkt in een demo
   en daarna iemand voor een dichte deur zet. Kan een stap niet worden gevuld,
   dan zegt het plan dat -- met wat er wél kon.

   HOE HIJ KIEST, en waarom dat expliciet is. Er zit geen leeralgoritme achter
   dat uit je bestelgeschiedenis afleidt wat je wilt. Hij kijkt naar drie dingen
   die de gast zelf heeft opgeschreven of gevraagd: de voorkeuren uit de
   Hospitality DNA, het budget, en de klok. Elke keuze draagt zijn REDEN mee, en
   die reden is na te lezen -- een voorstel waarvan je de grond niet kunt
   nakijken is een orakel (dezelfde regel als bij Rahul in de wereldlaag).

   WAT HIJ NIET DOET: hij boekt niets. Hij zet een plan neer waar de stappen als
   `voorstel` in staan; aanvragen is een aparte handeling van het lid, en een
   tafel wordt daarna nog steeds door de ZAAK beslist. */
'use strict';

/* Ruwe duur per soort, in minuten. Bewust grof en bewust zichtbaar: een planner
   die doet alsof hij weet dat een diner 97 minuten duurt, is nauwkeuriger dan
   hij kan zijn. Deze getallen zijn een aanname en staan in het plan als zodanig. */
const DUUR = { eten: 105, uitgaan: 120, vervoer: 0, verblijf: 0, thuis: 0 };

module.exports = ({ findSupplier, planlaag, voorkeuren, polsVan }) => {
  const { eetzaken, prijsPP, polsPunten, weeg } = require('./keuzeweging');

  /* ---------- het voorstel ----------
     Geeft een PLAN-invoer terug (nog geen opgeslagen avond) plus wat er niet
     ingevuld kon worden. De aanroeper maakt er een echte avond van. */
  function stel(key, wens, alleZaken) {
    const w = wens || {};
    const plafondPP = Math.max(0, parseInt(w.plafondPP, 10) || 0);
    const eigen = voorkeuren ? voorkeuren.van(key) : { waarden: {} };
    const voorkeurTekst = [eigen.waarden && eigen.waarden.sfeer, eigen.waarden && eigen.waarden.tafel]
      .filter(Boolean).join(', ');

    const kandidaten = eetzaken(alleZaken)
      .map(s => Object.assign({ zaak: s },
        weeg(s, { plafondPP, voorkeurTekst, sfeer: w.sfeer, gemeten: polsVan ? polsVan(s.code) : null })))
      .sort((a, b) => b.punten - a.punten);

    const gaten = [];
    const stappen = [];
    const uitleg = [];

    const eten = kandidaten[0];
    if (!eten) {
      gaten.push({ soort: 'eten', reden: 'Er staat hier geen zaak met een kaart waar je kunt eten.' });
    } else {
      stappen.push({ soort: 'eten', titel: 'Eten bij ' + eten.zaak.name, zaak: eten.zaak.code,
        van: w.start, duurMin: DUUR.eten, centenPP: eten.prijsPP });
      uitleg.push({ stap: 'eten', zaak: eten.zaak.code, waarom: eten.redenen.length
        ? eten.redenen : ['de enige zaak met een kaart die hierbij past'] });
    }

    /* Uitgaan erna, maar alleen als er ECHT een tweede plek is die niet
       dezelfde zaak is. Liever een avond met één stap dan een verzonnen bar.

       Deze kandidaten komen NIET uit `eetzaken`: een club heeft in RTG geen
       kaart, en dat is geen reden om er niet heen te gaan. De etenskeuze
       hierboven eist wél een kaart, want zonder kaart is een diner een gok. */
    const uitzaken = (alleZaken || [])
      .filter(s => /bar|club|beach/i.test(String(s.type || '') + ' ' + String(s.name || '')))
      .map(s => Object.assign({ zaak: s },
        weeg(s, { plafondPP, voorkeurTekst, sfeer: w.sfeer, gemeten: polsVan ? polsVan(s.code) : null })))
      .sort((a, b) => b.punten - a.punten);
    const uit = uitzaken.find(k => eten && k.zaak.code !== eten.zaak.code);
    if (w.uitgaan !== false) {
      if (uit) {
        /* Geen kaart, geen prijs. `null` en niet 0: een club die als gratis in
           het budget staat, laat het bedrag onder het plan kloppen terwijl het
           niet klopt. */
        stappen.push({ soort: 'uitgaan', titel: 'Nog wat drinken bij ' + uit.zaak.name, zaak: uit.zaak.code,
          duurMin: DUUR.uitgaan, reisMin: 15, centenPP: uit.prijsPP ? Math.round(uit.prijsPP / 2) : null });
        uitleg.push({ stap: 'uitgaan', zaak: uit.zaak.code,
          waarom: uit.redenen.concat(uit.prijsPP ? [] : ['deze zaak heeft geen kaart in RTG, dus wat je hier uitgeeft zit niet in het budget']) });
      } else {
        gaten.push({ soort: 'uitgaan', reden: 'Er is hier geen tweede zaak om na het eten heen te gaan. Dit deel is leeg gelaten in plaats van ingevuld met iets wat er niet is.' });
      }
    }

    if (w.thuisOm && stappen.length) {
      stappen.push({ soort: 'vervoer', titel: 'Terug naar huis', reisMin: 20, duurMin: 0, centenPP: 0 });
      uitleg.push({ stap: 'vervoer', waarom: ['je wilde om ' + w.thuisOm + ' thuis zijn; de rit wordt pas aangevraagd als je het plan aanneemt'] });
    }

    return {
      invoer: { titel: w.titel || 'Een avond', datum: w.datum, start: w.start, thuisOm: w.thuisOm,
        personen: w.personen, plafondPP: plafondPP, gezelschap: w.gezelschap, stappen },
      uitleg, gaten,
      aannames: ['Een diner duurt ongeveer ' + DUUR.eten + ' minuten en een tweede plek ongeveer ' +
        DUUR.uitgaan + '. Dat is een aanname, geen meting.']
        /* De vijftien minuten tussen twee plekken stonden er als FEIT in de
           tijdlijn en nergens als aanname; de reden bij de stap zei zelfs "op
           loopafstand", terwijl er geen enkele afstand wordt berekend. Zo'n
           zin klinkt behulpzaam en is verzonnen. Nu staat het getal waar het
           hoort: bij de aannames. */
        .concat(uit ? ['Tussen het eten en de tweede plek is 15 minuten gerekend. Dat is een aanname en geen route.'] : [])
    };
  }

  return { DUUR, eetzaken, prijsPP, polsPunten, weeg, stel };
};
