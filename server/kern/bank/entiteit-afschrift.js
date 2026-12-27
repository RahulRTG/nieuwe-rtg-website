'use strict';
// Zuivere UTC-kalenderlezing van de bestaande rekening. De weergavecap is
// geen archief; een sluitend saldo bewijst geen externe SEPA-afwikkeling.
const kalenderdag = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
function boekingsdag(at) {
  const millis = typeof at === 'number' && Number.isSafeInteger(at);
  const iso = typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(at) &&
    kalenderdag(at.slice(0, 10)) && at.slice(11, 13) <= '23';
  if (!millis && !iso) return null;
  const tijd = new Date(at);
  if (!Number.isFinite(tijd.getTime())) return null;
  const datum = tijd.toISOString().slice(0, 10);
  return kalenderdag(datum) ? datum : null;
}
module.exports = ({ lezen, saldoVan }) => ({ entiteitBoekhoudAfschrift({ entiteitId, van, tot } = {}) {
  const ontbreekt = uitleg => ({ beschikbaar: false, compleet: false, regels: [], uitleg });
  if (typeof entiteitId !== 'string' || !entiteitId.trim() || !kalenderdag(van) || !kalenderdag(tot) || van > tot)
    return ontbreekt('Geef een entiteit en een geldige, oplopende kalenderperiode.');
  const rekeningen = Object.entries(lezen.rekeningen());
  const eigen = rekeningen.filter(([, r]) => r && r.codenaam === 'entiteit:' + entiteitId);
  if (eigen.length !== 1) return ontbreekt('Geen eenduidige RTG-rekening voor deze entiteit.');
  const [sleutel, rekening] = eigen[0], iban = rekening.iban;
  if (typeof iban !== 'string' || !iban || sleutel !== iban || rekeningen.some(([k, r]) => k !== sleutel && r?.iban === iban))
    return ontbreekt('De rekeningidentiteit sluit niet aan op de rekeningregistratie.');
  const alle = lezen.grootboek();
  if (!Array.isArray(alle)) return ontbreekt('De rekeninghistorie heeft geen geldige vorm.');
  let som = 0, beginMinor = 0, eindMinor = 0, geldig = alle.length < 100000;
  const regels = [], ids = new Set();
  for (const b of alle) {
    if (!b || typeof b.van !== 'string' || !b.van || typeof b.naar !== 'string' || !b.naar) { geldig = false; continue; }
    if (b.van !== iban && b.naar !== iban) continue;
    const datum = boekingsdag(b.at);
    const richting = b.naar === iban && b.van !== iban ? 1 : b.van === iban && b.naar !== iban ? -1 : 0;
    const goed = !!datum && !!richting && typeof b.id === 'string' && !!b.id && !ids.has(b.id) &&
      Number.isSafeInteger(b.centen) && b.centen > 0;
    if (!goed) geldig = false;
    ids.add(b.id);
    const mutatieMinor = goed ? richting * b.centen : 0;
    som += mutatieMinor;
    if (datum && datum < van) beginMinor += mutatieMinor;
    if (datum && datum <= tot) eindMinor += mutatieMinor;
    if (![som, beginMinor, eindMinor].every(Number.isSafeInteger)) geldig = false;
    if (!datum || (datum >= van && datum <= tot)) regels.push({ id: typeof b.id === 'string' ? b.id : null,
      datum, mutatieMinor, geldig: goed, soort: b.soort, omschrijving: b.oms || '', referentie: b.ref || null,
      tegenrekening: richting > 0 ? b.van : b.naar });
  }
  const actueel = saldoVan(iban), compleet = geldig && Number.isSafeInteger(actueel) && som === actueel;
  return { beschikbaar: true, compleet, iban, van, tot, beginMinor: compleet ? beginMinor : null,
    eindMinor: compleet ? eindMinor : null, regels: regels.sort((a, b) => String(a.datum).localeCompare(String(b.datum)) || String(a.id).localeCompare(String(b.id))),
    uitleg: compleet ? 'Geboekte rekeningbewegingen. Een SEPA-boeking bewijst hier geen externe afwikkeling.' :
      'De bewaarde rekeninghistorie is afgekapt, ongeldig of sluit niet aan op het actuele saldo; automatische periodecontrole is niet mogelijk.' };
} });
