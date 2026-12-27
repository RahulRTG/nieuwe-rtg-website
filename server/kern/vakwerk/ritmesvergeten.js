/* Vergeten (../vergeten/zaken.js): de vaste afspraken en wachtlijstplekken van dit
   lid. Zonder dit plant de motor door voor een lid dat er niet meer is. `eigen` is
   de deur van ./pro3.js: die blijft de eigenaar van beide lijsten. */
'use strict';

module.exports = (eigen) => (key) => {
  for (const tak of ['vakRitmes', 'vakWachtlijst']) {
    const rijen = eigen.kijk(tak);
    if (rijen.some(x => x.customerKey === key)) eigen.zetBak(tak, rijen.filter(x => x.customerKey !== key));
  }
};
