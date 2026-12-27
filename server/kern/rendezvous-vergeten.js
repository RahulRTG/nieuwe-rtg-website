/* Rendez-vous, deelbestand "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ./vergeten/eigenladen.js.

   ZIJN PROFIEL BLEEF STAAN EN DEED GEWOON MEE. De kandidatenlijst kijkt naar de profielen en
   niet of het account er nog is: een ander las na het verwijderen nog wat hij over zichzelf
   schreef, wat hij zocht en waar hij wanneer is.

   EEN MATCH IS VAN TWEE, en zonder de een is er geen. Zij gaat weg zoals na een blokkade: de
   ander krijgt geen bericht en ziet hem niet meer. Zijn stoel aan een tafel en zijn plek in een
   Circle komen vrij, en zijn eigen vragen aan de Concierge gaan mee.

   EEN ARRANGEMENT DAT DE RECHTERHAND AL REGELT BLIJFT IN DE RIJ, ZONDER HEM. Daar wacht een
   ander lid op, en er kan een tafel staan die iemand moet afzeggen. Het staat er dan als "kan
   niet doorgaan"; bij de ander heet de avond niet langer naar hem.

   EEN VEILIGHEIDSMELDING BLIJFT bij het kantoor, zonder zijn codenaam: die kan later van een
   ander zijn. */
'use strict';
const doorgang = require('./vergeten/doorgang');
const heelnaam = require('../lib/heelnaam');
const { WEG } = heelnaam;

const kaart = (x) => (x && typeof x === 'object' ? x : {});
const rijen = (x) => Object.values(kaart(x)).filter((r) => r && typeof r === 'object');

module.exports = ({ db }) => function rendezvousVergeet(key, codenaam) {
  const tak = doorgang(db);
  const r = tak('rendezvous');
  if (!r) return;
  const naam = heelnaam(codenaam);

  // zijn eigen profiel en keuzes, en waar een ander hem koos, wegveegde of blokkeerde
  for (const deel of ['profielen', 'likes', 'passes', 'blokkades', 'samen']) delete kaart(r[deel])[key];
  for (const deel of ['likes', 'passes', 'blokkades']) for (const rij of rijen(r[deel])) delete rij[key];
  for (const [wie, s] of Object.entries(kaart(r.samen))) if (s && s.met === key) delete r.samen[wie];

  // wat van hem en een ander samen is: de sleutel van de rij is het paar
  for (const deel of ['introducties', 'ontmoetingen', 'voorstellen']) {
    for (const [paar, v] of Object.entries(kaart(r[deel]))) {
      const twee = paar.split('|');
      if (!twee.includes(key)) continue;
      delete r[deel][paar];
      if (deel === 'voorstellen' && v && v.bijRechterhand) voorKantoor(r.voorstellen, v, twee.find((k) => k !== key));
    }
  }
  function voorKantoor(alle, v, ander) {
    const f = kaart(v.fulfilment), at = new Date().toISOString();
    let id = WEG + '|' + ander;
    for (let n = 2; alle[id]; n++) id = WEG + ' ' + n + '|' + ander;   // een tweede verdringt de eerste niet
    alle[id] = { ...v, id, akkoord: {}, toestemming: {}, fulfilment: { ...f, state: 'CANNOT_FULFIL', updatedAt: at,
      confirmation: naam.zonder(f.confirmation, WEG), history: [...(f.history || []), { state: 'CANNOT_FULFIL', at }] } };
  }
  // de avond in het dossier van de ander, daar neergezet door ./rendezvous-arrange.js
  for (const d of rijen(tak('lifestyle'))) for (const t of rijen(d.tables)) {
    if (/^Rendez-vous met /.test(t.naam)) t.naam = naam.zonder(t.naam, WEG);
  }

  for (const t of rijen(r.tafels)) delete kaart(t.genodigden)[key];
  for (const c of rijen(r.circles)) {
    delete kaart(c.members)[key];
    for (const g of rijen(c.gatherings)) delete kaart(g.rsvp)[key];
  }
  if (Array.isArray(r.concierge)) r.concierge = r.concierge.filter((x) => !x || x.member !== key);
  for (const m of rijen(r.meldingen)) for (const veld of ['van', 'over']) if (codenaam && m[veld] === codenaam) m[veld] = WEG;
};
