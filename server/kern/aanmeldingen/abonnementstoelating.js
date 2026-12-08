/* Toelating tot een aanbod is geen contract, betaling of rechtentoekenning.
   Business en Lifestyle houden het bestaande menselijke besluit op de eigen
   aanvraag. Alleen RTG-zelfservice mag hier een nieuw aanvraagdossier maken;
   de aanroeper publiceert dat uitsluitend in een geslaagde collectietransactie. */
'use strict';
const crypto = require('node:crypto');
const vorm = require('./abonnementsaanbod-vorm');

function dossier(data, id, b, at) {
  if (b.aanmeldingId) {
    const a = data.aanmeldingen.find(a => a.id === b.aanmeldingId && a.accountId === id && a.pas === b.pas);
    if (!a) return vorm.fout(404, 'Geen eigen aanmelding voor deze pas gevonden.');
    if (['afgewezen', 'ingetrokken'].includes(a.status)) return vorm.fout(409, 'Deze aanmelding kan geen aanbod ontvangen.');
    if (['business', 'lifestyle'].includes(b.pas)) {
      const d = a.besluit;
      if (a.status !== 'geaccepteerd' || !d || d.besluit !== 'geaccepteerd' ||
          typeof d.door !== 'string' || d.door.trim().length < 2 ||
          /gedeelde code|RTG-personeel|^AI$|getekend en betaald contract/i.test(d.door) || !Number.isFinite(Date.parse(d.at)))
        return vorm.fout(403, 'Deze pas vereist eerst herleidbare menselijke toelating op de eigen aanvraag.');
    }
    if (b.pas === 'business-lite' && !vorm.object(a.bedrijf))
      return vorm.fout(409, 'Business Lite vereist een eigen bedrijfsaanvraag.');
    return a;
  }
  if (b.pas !== 'rtg') return vorm.fout(409, 'Deze pas vereist een eigen bestaande aanmelding.');
  const a = { id: crypto.randomUUID(), accountId: id, pas: b.pas, naam: '', contact: '',
    status: 'in behandeling', besluit: null, reis: [], bron: 'zelfservice-abonnement', at, bijgewerkt: at };
  data.aanmeldingen.unshift(a);
  return a;
}
module.exports = dossier;
