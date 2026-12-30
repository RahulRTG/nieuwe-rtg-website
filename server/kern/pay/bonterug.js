/* GELD TERUG VOOR EEN BON, EN ALLEEN VOOR WAT ECHT IS BETAALD.

   Een plek voor het lid dat annuleert (../ervaring/leden/annuleren.js) en voor de
   zaak die weigert of terugstort (../../routes/supplier/orders/afhandeling.js).
   Die laatste zette alleen "terugbetaald" op de bon en meldde het lid een bedrag,
   zonder dat er iets werd overgemaakt.

   `payBetaaldCenten` bepaalt of er iets te boeken valt, en niet `paid`: wie aan de
   balie afrekende, heeft via RTG niets betaald. Dan geeft de zaak het geld zelf terug
   en hoort het lid dat ook zo te lezen.

   De codenaam komt van de TRANSACTIE en niet uit de sessie: het geld hoort terug
   naar de wallet waar het vandaan kwam. De sleutel hangt aan de bon, dus lid en zaak
   kunnen samen nooit twee keer terugbetalen. */
'use strict';

/* `inhouden` is wat de zaak volgens een vooraf getoonde afspraak houdt (kosten van een rit). */
async function bonTerug(pay, item, oms, inhouden) {
  if (item.payBetaaldCenten == null) return { ok: true, overgeslagen: true };
  if (!pay || !pay.terugZaak) return { ok: true, overgeslagen: true };
  const r = await pay.terugZaak({
    codenaam: item.customerCodename, supplierCode: item.supplierCode,
    centen: item.payBetaaldCenten - (inhouden || 0), bijlageCenten: item.payBijgelegdCenten || 0,
    oms, ref: item.ref, idem: 'terug:' + item.ref
  });
  if (r.error) return r;
  const lidCenten = item.payBetaaldCenten == null ? 0 : item.payBetaaldCenten - (inhouden || 0);
  item.payTerugCenten = r.terugCenten;
  item.payBetaaldCenten = null;   // een bon gaat maar een keer retour
  item.payBijgelegdCenten = null;
  return { ...r, lidCenten };
}

/* Wat het lid te lezen krijgt: alleen een bedrag dat RTG ook echt heeft teruggeboekt. */
const terugTekst = r => (r.lidCenten > 0 ? 'Er staat \u20AC ' + (r.lidCenten / 100).toFixed(2).replace('.', ',') + ' terug op uw RTG-saldo.'
  : r.overgeslagen ? 'U heeft niet via RTG betaald; de zaak geeft het geld zelf aan u terug.' : 'Uw voordeel is teruggedraaid.');

module.exports = { bonTerug, terugTekst };
