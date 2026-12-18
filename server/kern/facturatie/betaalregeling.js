'use strict';
const T = require('../tijdzone');
const { saldo } = require('./afwikkeling');
const { beeld, hash } = require('./betaalregeling-beeld');
const fout = (error, status = 400) => ({ error, status });
const tekst = (v, max) => typeof v === 'string' && v.trim().length <= max ? v.trim() : '';
const datum = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && T.datumVan(v, 'UTC') === v;
module.exports = ({ vind, save, crypto, nu, inBundel }) => {
  function voorbereiding(b) {
    const f = vind(b.factuurId);
    if (!f) return fout('Factuur niet gevonden.', 404);
    if (!b.actor || !b.verkoperCode || f.verkoper.code !== b.verkoperCode) return fout('Alleen de bevoegde verkoper kan de afspraak vastleggen.', 403);
    if (f.documentSoort === 'creditnota') return fout('Leg de betaalafspraak vast bij de oorspronkelijke factuur.', 409);
    if (!['regeling-vastleggen', 'regeling-stop'].includes(b.soort)) return fout('Kies een betaalafspraak vastleggen of stoppen.');
    const reden = tekst(b.reden, 500), h = f.betaalregelingen || [], s = saldo(f);
    if (!reden) return fout('Geef een toelichting van maximaal 500 tekens.');
    if (h.length >= 200 || (b.soort === 'regeling-vastleggen' && h.length >= 199)) return fout('Het bewaarlimiet voor betaalafspraken is bereikt. Archiveer gecontroleerd.', 429);
    const plan = { soort: b.soort, reden, actor: b.actor, verkoperCode: b.verkoperCode };
    if (b.soort === 'regeling-stop') {
      if (!h.length || h.at(-1).soort === 'regeling-stop') return fout('Er is geen bestaande betaalafspraak om te stoppen.', 409);
      plan.vervangt = h.at(-1).id;
    } else {
      if (!Number.isSafeInteger(s.verwachtMinor) || s.verwachtMinor <= 0) return fout('Er is geen onbetwist openstaand bedrag om te verdelen.', 409);
      if (!datum(b.afgesprokenOp) || b.afgesprokenOp > T.datumIn(nu(), 'UTC')) return fout('Geef de geldige datum waarop de klant de afspraak bevestigde; niet in de toekomst.');
      const klantBevestiging = tekst(b.klantBevestiging, 500);
      if (!klantBevestiging) return fout('Beschrijf waar het klantakkoord is vastgelegd, maximaal 500 tekens.');
      if (!Array.isArray(b.termijnen) || !b.termijnen.length || b.termijnen.length > 60) return fout('Geef 1 tot 60 termijnen.');
      const termijnen = [];
      for (const r of b.termijnen) {
        if (!r || !datum(r.datum) || r.datum < b.afgesprokenOp || (termijnen.length && r.datum <= termijnen.at(-1).datum))
          return fout('Termijnen hebben oplopende, geldige kalenderdatums op of na het klantakkoord.');
        if (!Number.isSafeInteger(r.bedragMinor) || r.bedragMinor < 1 || r.bedragMinor > s.verwachtMinor) return fout('Geef per termijn een positief bedrag binnen het onbetwiste saldo.');
        termijnen.push({ datum: r.datum, bedragMinor: r.bedragMinor });
      }
      if (termijnen.reduce((n, r) => n + r.bedragMinor, 0) !== s.verwachtMinor) return fout('De termijnen moeten precies het onbetwiste openstaande bedrag verdelen.', 409);
      Object.assign(plan, { afgesprokenOp: b.afgesprokenOp, klantBevestiging, termijnen, vervangt: h.at(-1)?.id || null,
        factuurMinor: Math.round(f.totaal * 100), openMinor: s.openMinor, betwistMinor: s.betwistMinor,
        afwikkelingVersie: (f.afwikkelingen || []).length, afwikkelingBron: hash(f.afwikkelingen || []) });
    }
    return { ok: true, plan, bronVersie: hash({ f, plan }),
      let: 'Dit legt uw opgave van het klantakkoord vast. De factuur blijft ongewijzigd. Een nieuwe afspraak vervangt de eerdere planning en bewaart de historie.' };
  }
  function regelingBoek(b) {
    if (!inBundel?.({ duurzaam: true })) return fout('Een betaalafspraak vraagt duurzame opslag.', 503);
    const p = voorbereiding(b); if (p.error) return p;
    if (!Object.hasOwn(b, 'akkoord') || b.akkoord !== true || b.bronVersie !== p.bronVersie) return fout('Controleer en bevestig het actuele voorbeeld van de betaalafspraak.', 409);
    const f = vind(b.factuurId), regel = { ...p.plan, id: crypto.randomUUID(), at: nu() };
    f.betaalregelingen = [...(f.betaalregelingen || []), regel];
    if (typeof save.sleutels === 'function') save.sleutels(['facturen']); else save();
    return { ok: true, factuurId: f.id, betaalregeling: beeld(f) };
  }
  return { betaalregeling: beeld, regelingVoorbeeld: voorbereiding, regelingInBundel: regelingBoek };
};
