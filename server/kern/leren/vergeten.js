/* Leren (deelmodule): VERGETEN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   WAT HIJ SCHREEF EN ZIJN OVERHOORLIJSTEN GAAN WEG. Een overhoorduel met hem ook: zonder
   tegenspeler is er geen duel.

   EEN PROJECT IS VAN WIE EROP STAAT. Hij gaat eraf, een taak die hij op zich nam komt vrij, en
   wat hij noteerde blijft staan zonder zijn naam. Was het project van hem, dan gaat het over
   naar het volgende lid: alleen wie het startte kan het opruimen (./projecten.js). Staat er
   niemand meer op, dan gaat het weg. */
'use strict';
const doorgang = require('../vergeten/doorgang');
const { WEG } = require('../../lib/heelnaam');

const kaart = (x) => (x && typeof x === 'object' ? x : {});
const lijst = (x) => (Array.isArray(x) ? x : []);

module.exports = ({ db }) => function lerenVergeet(key, codenaam) {
  const tak = doorgang(db);
  const { schrijfsels, lijsten, sessies, projecten } = kaart(tak('leren'));
  const eruit = (alle, vanHem) => { for (const [id, r] of Object.entries(kaart(alle))) if (r && vanHem(r)) delete alle[id]; };
  delete kaart(schrijfsels)[key];
  eruit(lijsten, (l) => l.van === key);
  eruit(sessies, (s) => lijst(s.spelers).includes(key) || lijst(s.uitgenodigd).includes(key));

  const zonder = (wie) => wie.filter((k) => k !== key);
  for (const [id, p] of Object.entries(kaart(projecten))) {
    if (!p) continue;
    if (lijst(p.uitgenodigd).includes(key)) p.uitgenodigd = zonder(p.uitgenodigd);
    if (!lijst(p.leden).includes(key)) continue;
    p.leden = zonder(p.leden);
    if (!p.leden.length) { delete projecten[id]; continue; }
    if (p.door === key) p.door = p.leden[0];
    for (const t of lijst(p.taken)) if (codenaam && t && t.wie === codenaam) t.wie = null;
    for (const n of lijst(p.notities)) if (codenaam && n && n.van === codenaam) n.van = WEG;
  }
};
