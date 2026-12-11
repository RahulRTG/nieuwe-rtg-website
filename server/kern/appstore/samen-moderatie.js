'use strict';

/* Productinhoud heeft een retourlus naar melder EN auteur. De uitgeverspoort
   blijft de bevoegdheidsbron; bezwaar wordt apart vastgelegd en beoordeeld. */
function maakModeratie({ kern, mag, staat, zichtbaar, toon, nee, fout, nieuwId, GRENS }) {
  const { app, save, nu, norm, boek } = kern;
  const redenVan = v => typeof v === 'string' && v.trim().length >= 5 && v.trim().length <= 1000 ? v.trim() : null;
  function meld(key, sleutel, args = {}) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const a = app(sleutel), s = staat(a), b = s.bijdragen.find(b => b.id === args.id);
    if (!b || b.key === key || !zichtbaar(a, s, key, b)) return nee();
    const reden = redenVan(args.reden); if (!reden) return fout('Beschrijf in 5 tot 1000 tekens wat er mis is.');
    const oud = s.meldingen.find(m => m.key === key && m.bijdrage === b.id);
    if (oud) return oud.reden === reden ? { status: 200, ok: true, id: oud.id } : fout('Je hebt deze bijdrage al gemeld. Volg het antwoord in Mijn gedeelde inhoud.', 409);
    if (s.meldingen.length >= GRENS.meldingen || s.meldingen.filter(m => m.key === key).length >= GRENS.meldingenPerLid) return fout('De meldingenruimte is vol. Neem contact op met RTG Service.', 409);
    const m = { id: nieuwId(), key, bijdrage: b.id, reden, op: nu(), stand: 'open', antwoord: null };
    s.meldingen.push(m); b.revisie++; save(); return { status: 200, ok: true, id: m.id };
  }
  function blokkeer(key, sleutel, args = {}) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const a = app(sleutel), s = staat(a);
    if (typeof args.aan !== 'boolean') return fout('Kies blokkeren of de blokkade opheffen.');
    const oud = s.blokkades.find(b => b.key === key && b.auteur === args.auteur);
    if (!args.aan && oud) { s.blokkades = s.blokkades.filter(b => b !== oud); s.volgnummer++; save(); }
    if (!args.aan || oud) return { status: 200, ok: true };
    const b = s.bijdragen.find(b => b.auteur === args.auteur && b.key !== key && zichtbaar(a, s, key, b));
    if (!b) return nee();
    if (s.blokkades.filter(x => x.key === key).length >= GRENS.blokkades) return fout('Je hebt het maximum aan blokkades bereikt.', 409);
    s.blokkades.push({ key, auteur: b.auteur }); s.volgnummer++; save(); return { status: 200, ok: true };
  }
  function bezwaar(key, sleutel, args = {}) {
    const a = app(sleutel); if (!a || !key) return nee();
    const s = staat(a), b = s.bijdragen.find(b => b.id === args.id && b.key === key);
    if (!b) return nee();
    const reden = redenVan(args.reden); if (!reden) return fout('Licht je bezwaar toe in 5 tot 1000 tekens.');
    if (b.bezwaar?.reden === reden && b.bezwaar.stand === 'open') return { status: 200, ok: true };
    if (b.stand !== 'verborgen' || args.revisie !== b.revisie || b.bezwaar) return fout('Lees de huidige uitkomst. Tegen dit besluit staat geen nieuw bezwaar open.', 409);
    b.bezwaar = { reden, stand: 'open', op: nu(), antwoord: null }; b.revisie++; save();
    return { status: 200, ok: true };
  }
  function moderatieInzage(org, sleutel) {
    const a = app(sleutel); if (!a || a.org !== norm(org)) return nee();
    const s = staat(a, true);
    return { status: 200, bijdragen: s.bijdragen.filter(b => b.stand !== 'gewist').map(b => ({
      ...toon(b, null), reden: b.reden || null, bezwaar: b.bezwaar ? { ...b.bezwaar } : null,
      meldingen: s.meldingen.filter(m => m.bijdrage === b.id).map(({ id, reden, stand, antwoord }) => ({ id, reden, stand, antwoord })) })) };
  }
  function besluit(org, actor, sleutel, args = {}) {
    const a = app(sleutel); if (!a || a.org !== norm(org) || !actor) return nee();
    const s = staat(a), b = s.bijdragen.find(b => b.id === args.id);
    if (!b || b.stand === 'gewist') return nee();
    const reden = redenVan(args.reden); if (!reden) return fout('Een besluit vraagt een uitleg van 5 tot 1000 tekens.');
    if (!['verberg', 'behoud', 'herstel'].includes(args.besluit)) return fout('Kies verberg, behoud of herstel.');
    if (b.revisie !== args.revisie) return fout('De inhoud of melding is veranderd. Lees opnieuw.', 409);
    if (actor === b.key) return fout('Een ander bevoegd mens beoordeelt de eigen bijdrage.', 403);
    if (b.bezwaar?.stand === 'open' && b.beoordeeldDoor === actor) return fout('Een ander bevoegd mens beoordeelt het bezwaar tegen dit besluit.', 403);
    if (args.besluit === 'herstel' && b.stand !== 'verborgen') return fout('Deze bijdrage is niet verborgen.', 409);
    if (args.besluit === 'behoud' && b.stand !== 'gedeeld' && b.bezwaar?.stand !== 'open') return fout('Er staat geen besluit open om te behouden.', 409);
    if (args.besluit === 'verberg') b.stand = 'verborgen';
    if (args.besluit === 'herstel') b.stand = 'gedeeld';
    b.reden = reden; b.revisie++; b.beoordeeldDoor = actor;
    if (b.bezwaar?.stand === 'open') Object.assign(b.bezwaar, { stand: 'beoordeeld', antwoord: reden });
    else if (args.besluit === 'verberg') b.bezwaar = null;
    s.meldingen.filter(m => m.bijdrage === b.id).forEach(m => { m.stand = b.stand; m.antwoord = reden; });
    s.volgnummer++; boek('app-inhoud-beoordeeld', sleutel, norm(org), { bijdrage: b.id, besluit: args.besluit, revisie: b.revisie, intern: { doorKey: actor } }); save();
    return { status: 200, ok: true };
  }
  return { meld, blokkeer, bezwaar, beheer: moderatieInzage, besluit };
}
module.exports = { maakModeratie };
