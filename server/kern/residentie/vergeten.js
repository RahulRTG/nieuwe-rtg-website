/* De Residence, deelbestand "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   ZIJN SUITE GAAT WEG, met de inrichting en met het adres: dat draagt zijn codenaam, en stond de
   suite open, dan bleef zij in de gids van het huis staan. Uit de zalen is hij weg zoals wanneer
   hij het huis uit loopt (./index.js): het paar is los en een potje waar hij in zat stopt. Wat
   hij in een zaal zei staat er nog even, zonder zijn naam. */
'use strict';
const doorgang = require('../vergeten/doorgang');
const { WEG } = require('../../lib/heelnaam');

const kaart = (x) => (x && typeof x === 'object' ? x : {});

module.exports = ({ db }) => function residentieVergeet(key, codenaam) {
  const tak = doorgang(db);
  const r = tak('residentie');
  if (!r) return;
  const kamers = kaart(r.kamers), potjes = kaart(r.potjes), paren = kaart(r.paren), verzoeken = kaart(r.paarVerzoek);

  delete kaart(r.suites)[key];
  for (const [naam, wie] of Object.entries(kaart(r.wie))) {
    if (wie !== key) continue;
    delete r.wie[naam];
    delete kamers['suite:' + naam];
    delete potjes['suite:' + naam];
  }
  for (const k of Object.values(kamers)) {
    delete kaart(kaart(k).leden)[key];
    for (const c of kaart(k).chat || []) if (c && codenaam && c.codenaam === codenaam) c.codenaam = WEG;
  }
  for (const [id, p] of Object.entries(potjes)) if (p && (p.spelers || []).some((s) => s && s.key === key)) delete potjes[id];
  if (paren[key]) { delete paren[paren[key]]; delete paren[key]; }
  delete verzoeken[key];
  for (const [aan, v] of Object.entries(verzoeken)) if (v && v.van === key) delete verzoeken[aan];
};
