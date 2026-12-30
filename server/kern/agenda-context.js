/* Agenda bezit het bronbeeld voor Rahul. Alleen de persoonlijke bron of eigen
   uitnodigingskopie: geen boekingsprojectie, gezins- of zaakagenda. Datum is de
   basisdatum van de reeks, geen berekende volgende herhaling. Vrije tekst,
   deelnemers en bronverwijzingen reizen niet mee; dit verleent geen schrijfrecht. */
'use strict';
const maakOpslag = require('./agenda-opslag');
function datum(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(v + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : undefined;
}
const tijd = v => typeof v === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined;
module.exports = ({ db }) => {
  const opslag = maakOpslag({ db });
  return {
    soort: 'afspraak',
    velden: ['datum', 'tijd', 'eind', 'herhaal', 'herhaalTot', 'revisie', 'uitnodiging', 'status'],
    zoek(id) {
      if (!/^ag[a-f0-9]{8}$/.test(id)) return null;
      let gevonden = null;
      for (const [ownerKey, items] of opslag.agendaLades()) {
        if (!ownerKey.startsWith('lid:') || ownerKey.length <= 4) continue;
        for (const item of items) {
          if (!item || item.id !== id) continue;
          if (gevonden) return null; // een dubbel bron-id is geen eenduidige verwijzing
          gevonden = { ownerKey, item };
        }
      }
      return gevonden;
    },
    eigenaar: rij => rij.ownerKey.slice(4),
    mag: (rij, sessie) => !!sessie && rij.ownerKey === 'lid:' + sessie.key &&
      opslag.agendaLees(rij.ownerKey).includes(rij.item),
    beeld({ item }) {
      return { datum: datum(item.datum), tijd: tijd(item.tijd), eind: tijd(item.eind),
        herhaal: ['geen', 'dag', 'week', 'maand', 'jaar'].includes(item.herhaal) ? item.herhaal : undefined,
        herhaalTot: datum(item.herhaalTot),
        revisie: item.revisie === undefined ? 0 : Number.isSafeInteger(item.revisie) && item.revisie >= 0 ? item.revisie : undefined,
        uitnodiging: !!item.vanKey,
        status: item.vanKey && ['uitgenodigd', 'ja', 'nee'].includes(item.status) ? item.status : undefined };
    }
  };
};
