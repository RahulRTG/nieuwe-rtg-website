/* RTG Werk OS: WIE EEN GEBEURTENIS MAG LEZEN.

   De rij mogen zien is niet genoeg. Een gebeurtenis draagt soms wat de gewone weg
   naar die rij afschermt, en hier gelden dan dezelfde rechten:
     - hoe een budget zover kwam: `geld` (projectZicht in ./project.js);
     - wat er met een klant is afgesproken: `klant`, en geen externen (./praktijk.js);
     - waarom iemands werk is overgenomen: `mens`, en geen externen
       (./overdracht-beeld.js);
     - welk besluit achter een nieuwe werkinstructie zit: `besluit` (./besluitlijst.js).

   DE REDEN IS EEN ZIN, EN DIE GAAT OVER DE HELE HANDELING. Wie budget en status in een
   keer wijzigt, geeft een reden, en die staat op allebei de regels. Zij is dus zo
   gesloten als de meest gesloten regel waar zij op staat: mag u die niet lezen, dan
   staat de zin bij de andere er ook niet. Dat er een reden is, blijft wel staan
   (`redenAfgeschermd`): leeg zou betekenen dat niemand er een gaf.

   Afgesplitst van ./gebeurtenis-lezen.js: daar staat wat er gebeurde, hier wie dat ziet. */
'use strict';

const heeft = (g, recht) => (g.rechten || []).includes(recht);
const vast = (g, recht) => !(g.l && g.l.extern) && heeft(g, recht);

function regelMag(g, e) {
  if (/^werk\/praktijk/.test(e.bron || '') && !vast(g, 'klant')) return false;
  if (e.bron === 'werk/overdracht' && !vast(g, 'mens')) return false;
  return heeft(g, 'geld') || !/budget/i.test(e.eventType);
}

function redenMag(g, e) {
  if (/eigenaar/i.test(e.eventType) && !vast(g, 'mens')) return false;
  return e.bron !== 'workos/loop' || heeft(g, 'besluit');
}

/* `regels` zijn alle gebeurtenissen van de objecten die deze lezer ziet, oud naar nieuw.
   Het log zelf blijft heel: wat hier verandert, is een afschrift. */
function eventsVoor(g, regels) {
  const zin = e => e.objectId + ' ' + e.reden;
  const dicht = new Set(regels.filter(e => e.reden && !(regelMag(g, e) && redenMag(g, e))).map(zin));
  return regels.filter(e => regelMag(g, e)).map(e => {
    const uit = Object.assign({}, e);
    if (e.reden && dicht.has(zin(e))) Object.assign(uit, { reden: null, redenAfgeschermd: true });
    if (!heeft(g, 'geld') && e.naar && e.naar.budgetCenten !== undefined) {
      uit.naar = Object.assign({}, e.naar);             // het budget waarmee een project begon
      delete uit.naar.budgetCenten;
    }
    return uit;
  });
}

/* WAT ER NIET STAAT, WORDT GEZEGD. Zonder deze zin leest een lege lijst als "er is niets
   gebeurd". Een aantal noemen we niet: dat zou zelf al vertellen dat er iets was. */
const ACHTER = { geld: 'budgetten', klant: 'afspraken met klanten', mens: 'waarom werk van iemand anders werd', besluit: 'het besluit achter een werkinstructie' };
function nietGetoond(g) {
  const mist = Object.keys(ACHTER).filter(r => !(r === 'klant' || r === 'mens' ? vast(g, r) : heeft(g, r)));
  return mist.length ? ' Wat uw rechten niet tonen, staat er niet bij (' + mist.map(r => ACHTER[r]).join('; ')
    + '). Een lege lijst betekent voor u dus niet dat er niets gebeurde.' : '';
}

module.exports = { eventsVoor, nietGetoond };
