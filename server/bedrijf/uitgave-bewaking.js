'use strict';
const crypto = require('node:crypto');
const rollen = require('./rollen-beleid');
const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const iban = x => String(x || '').replace(/\s/g, '').toUpperCase();
const nummer = x => String(x || '').trim().normalize('NFKC').toUpperCase();
// Een rekening of expliciet contract met factuurnummer vormt een exacte controle binnen de werkruimte.
// Een vrije leveranciersnaam identificeert geen rechtspersoon.
function dubbel(w, invoer) {
  const rekening = iban(invoer.iban), factuur = nummer(invoer.factuur);
  if (!factuur) return null;
  const rekeningGeldig = /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(rekening);
  return Object.values(w.uitgaven || {}).find(u => ((rekeningGeldig && iban(u.iban) === rekening) || (invoer.contractId && u.contractId === invoer.contractId)) && nummer(u.factuur) === factuur) || null;
}
module.exports = sctx => {
  const bevoegdheid = (w, l) => hash({ rollen: l.rollen || [], tekengrens: l.tekengrensCenten ?? null, entiteitId: w.entiteitId || null });
  function onbruikbaar(w, u, k) {
    if (k.vervallen) return k.vervallen.reden || 'Ingetrokken';
    const l = Object.hasOwn(w.leden || {}, k.lidId) && w.leden[k.lidId];
    if (!l || l.status !== 'actief' || l.extern || rollen.leest(l, sctx.dag())) return 'De goedkeurder heeft geen actief schrijvend lidmaatschap.';
    if (!rollen.mag(l, k.recht, sctx.dag())) return 'De goedkeurder draagt dit recht nu niet.';
    if (k.lidId === u.door?.lidId || Number(k.bijWaardeCenten) !== Number(u.waardeCenten)) return 'De goedkeuring past niet bij indiener of bedrag.';
    if (k.bevoegdheid && k.bevoegdheid !== bevoegdheid(w, l)) return 'Rollen, tekengrens of entiteit zijn gewijzigd; opnieuw beoordelen.';
    const grens = sctx.tekengrensWeigering({ w, l }, u, k.recht);
    return grens?.error || null;
  }
  return { bevoegdheid, onbruikbaar, dubbel, versie: (w, u) => hash({ u, stand: sctx.regelStand(w, 'uitgave', u) }) };
};
module.exports.dubbel = dubbel;
