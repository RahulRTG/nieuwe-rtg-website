'use strict';
// Ontvangstopgaven en geschillen horen bij de canonieke factuur. Een opgave
// van de verkoper is geen bankbevestiging. Correcties voegen een tegenboeking
// toe en wissen het oorspronkelijke bewijs niet.
const { datumIn } = require('../tijdzone');
const minor = n => Math.round(n * 100);
function saldo(f) {
  const regels = f.afwikkelingen || [], totaal = minor(f.totaal);
  const ontvangen = regels.reduce((n, r) => n + (r.soort === 'ontvangst' ? r.bedragMinor : r.soort === 'herstel' ? -r.bedragMinor : 0), f.afwikkelingBasis?.ontvangenMinor || 0);
  const credit = regels.reduce((n, r) => n + (r.soort === 'creditnota' ? r.bedragMinor : 0), 0);
  const terug = regels.reduce((n, r) => n + (r.soort === 'terugbetaling' ? r.bedragMinor : r.soort === 'terugbetaling-herstel' ? -r.bedragMinor : 0), 0);
  const rest = regels.length ? totaal - credit - ontvangen + terug : f.betaald === false ? totaal : 0;
  const open = Math.max(0, rest);
  const geschil = regels.findLast(r => r.soort === 'betwisting');
  const betwist = Math.min(open, geschil?.bedragMinor || 0);
  return { versie: regels.length, valuta: 'EUR', totaalMinor: totaal, ontvangenMinor: regels.length ? ontvangen : null,
    creditMinor: credit, nettoMinor: totaal - credit, terugbetaaldMinor: terug, saldoMinor: rest,
    terugTeBetalenMinor: Math.max(0, -rest), beginstand: f.afwikkelingBasis || null,
    openMinor: open, betwistMinor: betwist, verwachtMinor: open - betwist,
    geschil: geschil?.bedragMinor ? { reden: geschil.reden, at: geschil.at } : null,
    historie: regels, herkomst: 'Handmatige opgaven van de verkoper; geen bankkoppeling of zelfstandig betaalbewijs.' };
}
const fout = (error, status = 400) => ({ error, status });
module.exports = ({ vind, save, crypto, nu, inBundel }) => {
  function afwikkelInBundel(b) {
    if (!inBundel?.({ duurzaam: true })) return fout('Afwikkeling vraagt duurzame opslag.', 503);
    const f = vind(b.factuurId);
    if (!f) return fout('Factuur niet gevonden.', 404);
    if (!b.verkoperCode || f.verkoper.code !== b.verkoperCode || !b.actor) return fout('Alleen de bevoegde verkoper kan afwikkelen.', 403);
    if (f.documentSoort === 'creditnota') return fout('Wikkel de creditnota af via de oorspronkelijke factuur.', 409);
    const s = saldo(f);
    if (b.versie !== s.versie) return fout('De factuur is gewijzigd. Vernieuw eerst.', 409);
    if (!['ontvangst', 'terugbetaling', 'herstel', 'betwisting'].includes(b.soort)) return fout('Kies ontvangst, terugbetaling, herstel of betwisting.');
    const reden = typeof b.reden === 'string' ? b.reden.trim() : '';
    if (!reden || reden.length > 500) return fout('Geef een toelichting van maximaal 500 tekens.');
    if (s.versie >= 1000) return fout('Het bewaarlimiet voor deze factuur is bereikt.', 429);
    const r = { id: crypto.randomUUID(), soort: b.soort, reden, actor: b.actor, at: nu() };
    if (b.soort === 'herstel') {
      const oud = s.historie.find(x => x.id === b.correctieVan && ['ontvangst', 'terugbetaling'].includes(x.soort));
      if (!oud || s.historie.some(x => x.correctieVan === oud.id)) return fout('Kies een nog niet herstelde betaalopgave.', 409);
      if (oud.soort === 'ontvangst' && s.ontvangenMinor - oud.bedragMinor < s.terugbetaaldMinor)
        return fout('Herstel eerst de afhankelijke terugbetaalopgave.', 409);
      if (oud.soort === 'terugbetaling') r.soort = 'terugbetaling-herstel';
      Object.assign(r, { correctieVan: oud.id, bedragMinor: oud.bedragMinor });
    } else {
      const grens = b.soort === 'terugbetaling' ? s.terugTeBetalenMinor : s.openMinor;
      if (!Number.isSafeInteger(b.bedragMinor) || b.bedragMinor < (b.soort === 'betwisting' ? 0 : 1) || b.bedragMinor > grens)
        return fout('Het bedrag moet binnen het openstaande factuurbedrag liggen.');
      r.bedragMinor = b.bedragMinor;
      if (['ontvangst', 'terugbetaling'].includes(b.soort)) {
        const ref = typeof b.referentie === 'string' ? b.referentie.trim() : '';
        if (!ref || ref.length > 120) return fout('Geef de unieke afschriftreferentie van maximaal 120 tekens.');
        if (s.historie.some(x => x.referentie === ref)) return fout('Deze afschriftreferentie staat al op deze factuur.', 409);
        if (typeof b.datum !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.datum) ||
            !Number.isFinite(Date.parse(b.datum)) || new Date(b.datum).toISOString().slice(0, 10) !== b.datum || b.datum > datumIn(nu()))
          return fout('Geef een geldige datum voor de betaalopgave die niet in de toekomst ligt.');
        Object.assign(r, { referentie: ref, datum: b.datum });
      }
    }
    if (!s.versie && f.betaald !== false) return fout('De bestaande factuur is al betaald genoteerd. Herstel eerst die oorspronkelijke opgave.', 409);
    f.afwikkelingen = [...s.historie, r];
    const na = saldo(f); f.betaald = na.saldoMinor === 0; f.betaaldAt = f.betaald ? nu() : null;
    if (typeof save.sleutels === 'function') save.sleutels(['facturen']); else save();
    return { ok: true, factuurId: f.id, afwikkeling: saldo(f) };
  }
  return { afwikkelInBundel, afwikkeling: saldo };
};
module.exports.saldo = saldo;
