'use strict';
// Een rekeningmutatie bewijst alleen wat haar eigen grootboek/rail bevestigt.
// Een storting, tarief of terugboeking is niet vanzelf een klantbetaling.
module.exports = ({ opdrachten, hash }) => (b, iban, grootboek) => {
  if (!b) return { geldig: false, stand: 'bron-ontbreekt', uitleg: 'De rekeningmutatie ontbreekt in het huidige grootboek.' };
  const richting = b.naar === iban && b.van !== iban ? 'ontvangst' : b.van === iban && b.naar !== iban ? 'terugbetaling' : null;
  const basis = { id: b.id, richting, bedragMinor: b.centen, soort: b.soort, omschrijving: b.oms || '', at: b.at,
    tegenrekening: richting === 'ontvangst' ? b.van : b.soort === 'sepa-uit' ? b.ref : b.naar };
  let geldig = !!richting && Number.isSafeInteger(b.centen) && b.centen > 0, stand = 'niet-ondersteund', uitleg = 'Deze mutatiesoort is geen ondersteund klantbetaalbewijs.';
  let rail = null;
  if (['overboeking', 'incasso'].includes(b.soort) && !/^(extern|rtg):/.test(basis.tegenrekening || '')) {
    stand = 'intern-geboekt'; uitleg = 'Geboekt in het RTG-rekeninggrootboek.';
  } else if (b.soort === 'sepa-uit' && richting === 'terugbetaling') {
    const r = opdrachten.lijst({ ledgerRef: b.id, bron: iban, limit: 2 });
    const o = r.aantal === 1 && r.opdrachten[0];
    rail = o ? { id: o.id, status: o.status, centen: o.centen, bron: o.bron, bestemming: o.bestemming,
      afwikkelingNodig: !!o.afwikkelingNodig, afwikkelingVerwerktAt: o.afwikkelingVerwerktAt || null } : null;
    geldig = geldig && !!o && o.status === 'AFGEWIKKELD' && o.centen === b.centen && o.bron === iban &&
      o.bestemming === b.ref && (!o.afwikkelingNodig || !!o.afwikkelingVerwerktAt) && !grootboek.some(x => x.soort === 'sepa-terug' && x.ref === b.id);
    stand = geldig ? 'rail-afgewikkeld' : 'rail-onzeker';
    uitleg = geldig ? 'De betaalrail bevestigt de afwikkeling.' : 'De betaalrail bevestigt geen passende, volledig afgewikkelde opdracht.';
  } else geldig = false;
  return { ...basis, geldig, stand, uitleg, rail, bronVersie: hash({ b, rail, geldig }) };
};
