/* VERGETEN BIJ EEN AANKOMST (AVG art. 17): DE WENSEN DIE EEN GAST VOORAF OPGAF.

   Een aankomst staat naast een tafel (routes/supplier/horeca/invisible-arrival.js) en draagt een
   allergie, een toegankelijkheidswens en een gelegenheid, met per wens een belofte van de zaak.
   De wensen gaan eruit, de aankomst blijft.

   VOOR DE BELOFTEN KOMT ER EEN TERUG: OPNIEUW VRAGEN. Zonder open belofte zou niemand de
   aankomst nog kunnen afronden. De stand komt van de RESERVERING (`standen`, per id): de aankomst
   zelf loopt daar niet in mee, en een afgezegde tafel mag niet weer opengaan.

   `eigen` is van ../horeca.js, dat de collectie bezit. Geen save(): ../vergeten.js legt een
   wissing in een keer vast. */
'use strict';

const WENSEN = ['toegankelijk', 'allergie', 'moment'];

module.exports = (eigen) => function vergeetAankomsten(standen) {
  const uit = [];
  for (const [supplierCode, doos] of Object.entries(standen.size ? eigen.kijk('horeca') : {})) {
    for (const a of Object.values((doos && doos.arrivals) || {})) {
      if (!a || !standen.has(a.reserveringId)) continue;
      const beloften = a.beloften || [], stond = beloften.some(b => WENSEN.includes(b.id));
      a.wensen = { toegankelijk: false, allergie: false, gelegenheid: null, zone: (a.wensen || {}).zone || null };
      const status = standen.get(a.reserveringId);
      if (stond) a.beloften = beloften.filter(b => !WENSEN.includes(b.id));
      if (stond && ['aangevraagd', 'bevestigd'].includes(status)) a.beloften.push({ id: 'wensen', label: 'Wensen opnieuw vragen', status: 'wacht-op-mens', bewijs: null });
      uit.push({ supplierCode, wat: 'de aankomst van ' + a.datum + ' om ' + a.tijd, datum: a.datum, status, stond });
    }
  }
  return uit;
};
