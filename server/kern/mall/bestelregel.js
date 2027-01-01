/* RTG Mall, deelbestand "bestelregel": DE GEDEELDE VORM van een regel in "wat u lopen
   heeft". Elke bron (./bestellingen.js en ./bestelbronnen.js) levert deze vorm; wat hij
   niet weet, laat hij null. Waarom dat er is, staat in de kop van ./bestellingen.js. */
'use strict';
const { stand } = require('../ervaring/afgerond');

const SOORT_LABEL = {
  order: 'Bestelling', boeking: 'Afspraak', ticket: 'Ticket',
  reservering: 'Tafel', reis: 'Reis', verblijf: 'Verblijf', ride: 'Rit', vracht: 'Zending',
  winkel: 'Bestelling', groothandel: 'Boodschappen', bezorging: 'Thuisbezorgd'
};

const tekst = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n || 120);

/* De gedeelde vorm. `bedrag` mag null zijn (een offerte zonder prijs, een
   tafel zonder aanbetaling) -- dat is iets anders dan nul. */
function regel(o) {
  const soort = o.soort;
  return {
    id: tekst(o.id, 60), koopbaarIds: o.koopbaarIds || (o.delen || []).map(d => d.koopbaarId),
    delen: o.delen || [],   // de artikelen, waar iets terug kan (kern/commerce/retourlus.js)
    bron: o.bron, soort, soortLabel: SOORT_LABEL[soort] || soort,
    titel: tekst(o.titel, 140),
    aanbieder: tekst(o.aanbieder, 80) || 'RTG',
    aanbiederCode: o.aanbiederCode || null,
    status: tekst(o.status, 40),
    statusLabel: tekst(o.statusLabel || o.status, 60), reden: o.reden ? tekst(o.reden, 200) : null,
    kanAnnuleren: !!o.kanAnnuleren,   // alleen waar de Mall zelf de bestelling beheert
    kanBetalen: !!o.kanBetalen, geldzin: o.geldzin || null, maand: o.maand || null, levering: o.levering || null,   // vooraf betalen (./winkelbetaling.js), maandbedrag (./winkelmaand.js)
    stand: stand(soort, o.status),
    betaald: o.betaald == null ? null : !!o.betaald,
    bedrag: o.bedrag == null ? null : Math.round(Number(o.bedrag) * 100) / 100,
    valuta: 'EUR',
    wanneer: o.wanneer || null,
    at: o.at || null,
    // waar deze regel werkelijk wordt beheerd; hier gebeurt niets
    pagina: o.pagina
  };
}

module.exports = { SOORT_LABEL, regel };
