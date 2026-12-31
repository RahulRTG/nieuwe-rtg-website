/* RTG Podium, deelbestand "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   ZIJN KANAAL GAAT WEG, met de chat. Uitzenden kan er niemand meer op, maar het bleef in de zaal
   staan met de naam en het verhaal dat hij erbij schreef. Wat een ander aan dat kanaal betaalde
   staat in diens eigen overzicht van RTG Pay.

   BIJ HET KANAAL VAN EEN ANDER is hij geen kijker, abonnee of genodigde meer. Wat hij daar zei
   en kocht blijft bij de maker staan, zonder hem.

   EEN MELDING BLIJFT BIJ HET KANTOOR, ook als zij over zijn kanaal gaat: met weggaan wist
   niemand een klacht. Er staat dan niet meer in hoe het kanaal of de melder heette.

   Krijgt de opslag van kern/podium/index.js. */
'use strict';
const { WEG } = require('../../lib/heelnaam');

module.exports = ({ opslag: P }) => function podiumVergeet(key, codenaam) {
  const chat = P.kijk('podiumChat');
  const zijn = new Set(P.kijk('podiumKanalen').filter((k) => k && k.key === key).map((k) => k.id));
  P.ruim('podiumKanalen', (k) => zijn.has(k.id));
  for (const id of zijn) delete chat[id];

  for (const k of P.kijk('podiumKanalen')) {
    if (!k) continue;
    for (const tak of ['kijkers', 'boom', 'abonnees', 'kaartjes']) if (k[tak]) delete k[tak][key];
    for (const tak of ['genodigd', 'geblokkeerd']) if (Array.isArray(k[tak])) k[tak] = k[tak].filter((w) => w !== key);
    if (k.kaartPogingen) k.kaartPogingen = k.kaartPogingen.filter((p) => p.koper !== key);
    // een bewaard antwoord op een dubbele tik heet '<soort>:<sleutel>:<nummer>'
    for (const s of Object.keys(k.idems || {})) if (s.split(':')[1] === key) delete k.idems[s];
    for (const v of k.kaartVerkoop || []) if (v && v.koper === key) v.koper = null;
    for (const v of k.verkopen || []) if (v && v.koper === key) { v.koper = null; v.codenaam = WEG; }
  }
  for (const rij of Object.values(chat)) for (const r of rij || []) if (r && r.van === key) { r.van = null; r.codenaam = WEG; }
  for (const m of P.kijk('podiumMeldingen')) {
    if (m && zijn.has(m.kanaalId)) m.kanaal = WEG;
    if (m && m.dossier && m.dossier.key === key) {
      Object.assign(m.dossier, { key: null, codenaam: WEG, tekst: WEG }); delete m.dossier.weg; delete m.dossier.bezwaar;
    }
    if (m && codenaam && m.van === codenaam) m.van = WEG;
  }
};
