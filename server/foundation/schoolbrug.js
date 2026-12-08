/* School start vóór de onderwijskern en RTMAIL. Deze brug houdt alleen de
   late verbindingen bij: getters voor het leerpaspoort en de leerstof, een
   levend object voor de mailroutes. Geen kopie van een dienst bij montage.
   Zonder onderwijskern kan school starten; later becijferd bewijs moet bij
   de dan aangesloten kern landen en niet bij een oude null-verwijzing. */
'use strict';
module.exports = () => {
  let onderwijsKern = null, leerstofKern = null;
  const schoolMailBrug = { dienst: null };
  function setOnderwijs(o, l) { onderwijsKern = o; if (l) leerstofKern = l; }
  function setSchoolMail(dienst) { schoolMailBrug.dienst = dienst || null; }
  return { schoolMailBrug, setOnderwijs, setSchoolMail,
    onderwijs: () => onderwijsKern, leerstof: () => leerstofKern };
};
