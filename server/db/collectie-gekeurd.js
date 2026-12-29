/* Een tekst die de keuring van ./collectie-contract.js al haalde, hoeft niet nog
   eens ontleed EN gekeurd: dezelfde tekst geeft via JSON.parse dezelfde waarde, en
   het oordeel hangt alleen daarvan en van het type af. Alleen teksten die hier zelf
   gekeurd zijn tellen mee; wat een ander proces schreef is een andere tekst en
   krijgt gewoon de volle keuring. */
'use strict';
module.exports = function maakGekeurd() {
  const bekend = new Map(); // type + naam -> laatst gekeurde tekst
  const naam = (contract, k) => contract.invoer[k] + ':' + k;
  return {
    keur(contract, k, waarde, json) {
      if (!contract.getypeerd || bekend.get(naam(contract, k)) === json) return;
      contract.controleer(k, waarde);
      bekend.set(naam(contract, k), json);
    },
    onthoud(contract, k, json) { if (contract.getypeerd) bekend.set(naam(contract, k), json); }
  };
};
