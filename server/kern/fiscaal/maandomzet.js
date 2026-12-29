/* De omzet van een maand per belastingcategorie en historisch tarief.
   Welke verkoop telt en wanneer, zegt ./omzetposten.js; deze leesprojectie hangt er
   het tarief van die dag aan en rondt af per regel. Personeelskosten, kaartverplichtingen en rapporttekst
   blijven bij het maandrapport; dit bestand schrijft geen boekingen. */
'use strict';
const tarief = require('./tarief');
const { FIN_CAT } = require('./landen');
const { datumVan, inMaandVan } = require('../tijdzone');
/* Dezelfde afrondregel als de aangifte, altijd per regel. */
const { btwCenten } = require('../afgeleid');
const { omzetposten } = require('./omzetposten');

module.exports = ({ regelbron }) => (s, landCode, maand, bronnen) => {
  /* DEZELFDE KALENDER ALS DE FACTUUR. Een betaalmoment staat in UTC, de factuur draagt
     de Nederlandse dag. Uit de UTC-tekst gesneden viel een bon van net na middernacht
     op de eerste nog in de vorige maand, terwijl de aangifte hem in de nieuwe telt.
     Het tarief volgt dezelfde dag; de klok verspringt op hele uren, dus een uur is
     een keer opzoeken genoeg. */
  const inMaand = inMaandVan(maand), dagen = new Map();
  const dagVan = iso => {
    const uur = String(iso || '').slice(0, 13);
    if (!dagen.has(uur)) dagen.set(uur, datumVan(iso) || '');
    return dagen.get(uur);
  };
  /* De categorie en het tarief komen uit ./tarief.js -- DEZELFDE routine als
     waarmee kern/facturatie/motor.js de bon van de klant opmaakt. Ze stonden
     hier los van elkaar en liepen uiteen zodra de zaak buiten Nederland zat;
     zie de kop daar. */
  const basisCat = tarief.basisCat(s, bronnen.caps);
  /* Omzet per belastingcategorie EN PER TARIEF. Bar-items zijn drank,
     keuken-items eten -- en het percentage komt van de dag van de transactie
     zelf, niet van vandaag.

     DAAROM IS DE POT-SLEUTEL CATEGORIE + TARIEF. Verandert een tarief
     halverwege de maand, dan hoort de omzet van voor en na die dag niet op
     een hoop: dat zou een van beide helften tegen het verkeerde percentage
     afdragen. Twee regels in het overzicht is dan het juiste antwoord, en het
     is ook hoe de btw-aangifte zijn potten maakt (kern/fiscaal/btwtelling.js
     telt per tarief, niet per categorie). Verandert er niets, dan is er per
     categorie precies een pot en ziet niemand verschil. */
  const potten = {};
  const catVan = (naam, regel) => tarief.catVanItem(s, naam, basisCat, regel);
  const tel = (cat, bedrag, datum) => {
    /* Een tegenboeking is een negatief bedrag en moet dezelfde btw-pot weer
       verlagen. Alleen nul en ongeldige invoer dragen niets bij. */
    if (!Number.isFinite(bedrag) || bedrag === 0) return;
    const t = regelbron.tariefOp(landCode, cat, dagVan(datum));
    const sleutel = cat + '@' + t;
    const p = potten[sleutel] || (potten[sleutel] = { cat, tarief: t, omzet: 0, btwC: 0 });
    p.omzet += bedrag;
    /* DE BTW WORDT HIER AFGEROND EN NIET STRAKS OVER DE SOM. `tel()` wordt per
       REGEL aangeroepen, net als de aangifte per factuurregel telt, dus met
       dezelfde afrondregel (kern/afgeleid.js) komen beide kanten op exact
       hetzelfde getal uit. Splitsen over de opgetelde omzet deed dat niet: bij
       9% liep de aangifte er een cent naast. */
    p.btwC += btwCenten(bedrag, t);
  };
  /* Welke rij de omzet draagt, en op welk moment, staat in ./omzetposten.js. */
  for (const p of omzetposten(s, bronnen, inMaand))
    tel(p.cat || (p.item ? catVan(p.item.name, p.item) : basisCat), p.bedrag, p.at);
  return Object.values(potten)
    .map(p => {
      const omzet = Math.round(p.omzet * 100) / 100;
      const btwBedrag = p.btwC / 100;
      return { cat: p.cat, label: FIN_CAT[p.cat] || p.cat, omzet, tarief: p.tarief,
        grondslag: Math.round((omzet - btwBedrag) * 100) / 100, btw: btwBedrag };
    })
    .sort((a, b) => b.omzet - a.omzet);
};
