/* ZIJN WOORDEN UIT HET GROOTBOEK EN HET ARCHIEF (AVG art. 17), voor ./vergeetrest.js.

   Een bestelling en een boeking staan behalve in het werkgeheugen ook in het grootboek
   (server/db/tx) en, als ze oud zijn, in een maandbestand (server/archief.js). Die twee draaien
   niet mee terug als een wissing botst, dus dit loopt pas als hij vaststaat, en opnieuw als het
   niet lukte. Twee keer is geen fout: wat leeg is blijft leeg.

   DE NIEUWSTE STAND WINT. Wat in het werkgeheugen staat is daar al schoon en gaat zo het
   grootboek in; alleen wat daar niet meer staat wordt hier zelf schoongemaakt. De veegronde
   wacht zolang, anders schrijft zij een oude stand terug.

   `lees` geeft de rijen uit het grootboek, voor wat er nog loopt (kern/vergeten/bestellingen.js). */
'use strict';
const { KAAL } = require('../kern/vergeten/zaakrij');

module.exports = (kern, opslag = require('../db')) => {
  const NAMEN = Object.keys(KAAL);
  const NU = { orders: (key) => opslag.ordersVanKlant(key), boekingen: (key) => opslag.boekingenVanKlant(key) };

  async function lees(key) {
    const uit = {};
    for (const naam of NAMEN) uit[naam] = await opslag.txLedgerAlles(naam, key);
    // tellen en niets wijzigen: staat hij alleen nog in een maandbestand, dan moet hij daar later ook los
    uit.archief = 0;
    if (kern.archief) for (const naam of NAMEN) kern.archief.herschrijf(naam, key, () => { uit.archief++; return false; });
    return uit;
  }
  const wis = (key) => opslag.txZonderVeeg(async () => {
    const oud = await lees(key);
    for (const naam of NAMEN) {
      const nu = NU[naam](key), kent = new Set(nu.map((r) => r.ref));
      const rijen = [...nu, ...oud[naam].filter((r) => !kent.has(r.ref))];
      for (const r of rijen) KAAL[naam](r);
      if (rijen.length) await opslag.txLedgerSchrijf(naam, rijen);
      kern.archief.herschrijf(naam, key, (r) => { const was = JSON.stringify(r); KAAL[naam](r); return JSON.stringify(r) !== was; });
    }
  });

  /* Na de termijn (./vergeetlos.js): `pas` over wat alleen nog in het grootboek en het archief staat.
     `nieuw` zijn de rijen uit het werkgeheugen, die daar al los zijn. */
  const oudLos = (key, nieuw, pas) => opslag.txZonderVeeg(async () => {
    const oud = await lees(key);
    for (const naam of NAMEN) {
      const kent = new Set(nieuw[naam].map((r) => r.ref));
      const rijen = [...nieuw[naam], ...oud[naam].filter((r) => !kent.has(r.ref) && pas(r))];
      if (rijen.length) await opslag.txLedgerSchrijf(naam, rijen);
      kern.archief.herschrijf(naam, key, pas);
    }
  });

  return { lees, wis, oudLos };
};
