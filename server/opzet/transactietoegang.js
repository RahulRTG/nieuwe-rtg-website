/* De opslaghandelingen die de leden- en zaakroutes nodig hebben. De zaak
   ontvangt geen ledenhistorie; het lid ontvangt geen algemene orderlijst van
   een zaak. Eigenaarscontrole, transacties en intrekking blijven bij de
   bestaande routes en opslagfuncties. Beide interfaces zijn onveranderlijk. */
'use strict';
module.exports = ({ orderMetRef, ordersVanKlant, ordersVoegToe, boekingMetRef, boekingenVanKlant, boekingenVanZaak, boekingenVoegToe, txLedgerActief, txLedgerVanKlant, txLedgerAlles, txLedgerSchrijf, txZonderVeeg, archiefHerschrijf, txLedgerTel, ordersVanZaak }) => Object.freeze({
  transactiesLid: Object.freeze({ orderMetRef, ordersVanKlant, ordersVoegToe, boekingMetRef, boekingenVanKlant, boekingenVanZaak, boekingenVoegToe, txLedgerActief, txLedgerVanKlant, txLedgerAlles, txLedgerSchrijf, txZonderVeeg, archiefHerschrijf, txLedgerTel }),
  transactiesZaak: Object.freeze({ orderMetRef, ordersVanZaak, ordersVoegToe, boekingMetRef, boekingenVanZaak, boekingenVoegToe })
});
