/* DE KETEN ZAAK <- ONDERNEMING <- ENTITEIT <- WERKRUIMTE, voor toetsen die
   server/bedrijf/zaakketen.js zonder server willen lopen.

   Standaard klopt alles: account 7 is directielid van de werkruimte, bezit
   entiteit E1 en onderneming O1, is beheerder van zaak ZAAK en zette in de
   werkruimte aan dat die zaak meeleest. Een toets die wil zien dat de keten
   breekt, verandert precies EEN schakel -- zo zegt een lege lijst iets over die
   schakel en niet over een opzet die toevallig nergens op uitkomt.

   Alles begon op BEGIN en de keuze viel daarna: het lid had zijn rol toen al, en hij
   stond al in het personeelsregister. Een keuze telt alleen als dat zo is
   (server/bedrijf/rollen-beleid.js `keuzeGeldt`).

   De werkruimte staat onder haar EIGEN code. Tot 22 december 2026 zetten deze
   toetsen haar onder de zaakcode neer, precies zoals de code haar zocht; een
   echte werkruimte heet nooit zo, dus dat bewees alleen de opzet. */
'use strict';
const { uitgezet } = require('../../server/accounts/sessiegrens');
const pak = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
const LID = 'user-7', BEGIN = '2026-11-01T09:00:00.000Z';

const entiteit = (id, over) => Object.assign({ id, eigenaar: LID, onderneming: 'O1' }, over);
const onderneming = (id, over) => Object.assign({ id, eigenaar: LID, supplierCode: 'ZAAK' }, over);
const lid = (id, over) => Object.assign({ id, naam: 'Lid ' + id, rtgKey: LID, status: 'actief', rollen: [{ id: 'directie', at: BEGIN }] }, over);
const keuze = (over) => Object.assign({ zaak: 'ZAAK', entiteit: 'E1', lid: 'L1', at: '2026-12-01T10:00:00.000Z' }, over);

/* Wat de andere lagen teruggeven: Concern, Onderneming, het personeelsregister
   (`staf[zaakcode][accountId]`; een regel zonder datum staat er sinds BEGIN) en de
   accounts zelf (`rekeningen[accountId]`). */
function kern({ entiteiten, ondernemingen, staf, rekeningen } = {}) {
  const e = entiteiten || { E1: entiteit('E1') };
  const o = ondernemingen || { O1: onderneming('O1') };
  const s = staf || { ZAAK: { 7: { role: 'manager' } } };
  const r = rekeningen || { 7: { id: 7, actief: 1 }, 8: { id: 8, actief: 1 } };
  return {
    concernWerk: { entiteitVind: (id) => pak(e, id) },
    ondernemingVind: (id) => pak(o, id),
    accounts: { staffByMember: (code, id) => { const rij = pak(pak(s, code), id); return rij && Object.assign({ created_at: BEGIN }, rij); }, getUserById: (id) => pak(r, id), isActief: (u) => !!u && !uitgezet(u) }
  };
}

const ruimte = (code, over) => Object.assign({ code, entiteitId: 'E1', leden: { L1: lid('L1') }, zaakLeest: keuze() }, over);

module.exports = { LID, BEGIN, entiteit, onderneming, lid, keuze, kern, ruimte };
