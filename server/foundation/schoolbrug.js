/* School start vóór de onderwijskern en RTMAIL. Deze brug houdt alleen de
   late verbindingen bij: getters voor het leerpaspoort en de leerstof, een
   levend object voor de mailroutes. Geen kopie van een dienst bij montage.
   Zonder onderwijskern kan school starten; later becijferd bewijs moet bij
   de dan aangesloten kern landen en niet bij een oude null-verwijzing. */
'use strict';
module.exports = () => {
  let onderwijsKern = null, leerstofKern = null, nakijkKern = null;
  const schoolMailBrug = { dienst: null };
  /* Bijlagen bij een opdracht: de opslag en de scanner komen van het huis
     (opzet/kernlaag3b.js), de veeg komt van school (school/opdracht-bijlage.js),
     en `vast` legt een verwijzing meteen vast (../foundation.js). */
  /* `teksten` leest wat een maker in LibraryOS voor deze school vrijgaf (opzet/library.js). */
  const bijlageBrug = { opslag: null, veeg: null, vast: null, teksten: null };
  function setOnderwijs(o, l) { onderwijsKern = o; if (l) leerstofKern = l; }
  function setSchoolMail(dienst) { schoolMailBrug.dienst = dienst || null; }
  function setNakijk(n) { nakijkKern = n || null; }
  return { schoolMailBrug, bijlageBrug, setOnderwijs, setSchoolMail, setNakijk,
    onderwijs: () => onderwijsKern, leerstof: () => leerstofKern,
    // het oordeel van vakspecialisten; zonder die kern is alles nog 'open'
    nakijkStand: (over) => nakijkKern ? nakijkKern.stand(over) : { stand: 'open', op: null, redenen: [] } };
};
