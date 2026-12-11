'use strict';

/* Inhoud die een mens met andere gebruikers van DEZE app deelt. De app kan
   alleen een voorstel maken; publiceren vraagt de afzonderlijke RTG-deur.
   De bestaande app blijft eigenaar van deze opslag, geen nieuw sociaal netwerk. */
const crypto = require('crypto');
const GRENS = Object.freeze({ tekstBytes: 4096, bijdragen: 2000, perLid: 100, voorstellen: 100, voorstellenPerLid: 5, meldingenPerLid: 50, pagina: 30, meldingen: 1000, blokkades: 100 });
const nieuwId = () => crypto.randomBytes(12).toString('hex');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const nee = () => ({ status: 404, error: 'Deze inhoud is niet beschikbaar.' });
const fout = (error, status = 400) => ({ status, error });
const kopie = v => JSON.parse(JSON.stringify(v));

function maakSamen(kern, toegang) {
  const { app, versie, nu, save, distributie, boek } = kern;
  const staat = a => a.samen || (a.samen = { bijdragen: [], voorstellen: [], blokkades: [], meldingen: [], volgnummer: 0, cursorGeheim: nieuwId() });
  function mag(key, sleutel) {
    const r = toegang(key, sleutel);
    const a = app(sleutel), v = a && versie(a.live);
    return key && r && r.ok && r.machtigingen.includes('samen.deelnemen') && v?.manifest.machtigingen.includes('samen.deelnemen') ? null : fout('Open de app met de machtiging om samen te werken.', 403);
  }
  const binding = (key, sleutel) => {
    const g = kern.S ? kern.S().verleend?.[key]?.[sleutel] : null;
    return hash([g?.celId || null, g?.samenRevisie || 0]);
  };
  const eigen = (s, key, id) => s.bijdragen.find(b => b.key === key && b.id === id);
  const geblokkeerd = (s, key, b) => s.blokkades.some(x => (x.key === key && x.auteur === b.auteur) || (x.key === b.key && x.auteur === auteur(s, key, false)));
  function auteur(s, key, maak = true) {
    const b = s.bijdragen.find(x => x.key === key);
    return b ? b.auteur : maak ? nieuwId() : null;
  }
  function zichtbaar(a, s, key, b) {
    return b.stand === 'gedeeld' && !geblokkeerd(s, key, b) &&
      (b.publicatie === 'openbaar' || distributie.stand(a) === 'prive');
  }
  function toon(b, key) {
    return { id: b.id, auteur: b.auteur, vanMij: b.key === key, tekst: b.tekst,
      revisie: b.revisie, stand: b.stand, op: b.op, publicatie: b.publicatie,
      ...(b.key === key ? { reden: b.reden || null, bezwaar: b.bezwaar ? kopie(b.bezwaar) : null } : {}) };
  }
  function lijst(key, sleutel, args = {}) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const a = app(sleutel), s = staat(a);
    const na = args.na == null ? '' : args.na;
    if (na !== '' && (typeof na !== 'string' || !/^[a-f0-9]{64}$/.test(na))) return fout('Lees opnieuw vanaf het begin. De leespositie is ongeldig.');
    const cursor = hash([s.cursorGeheim, s.volgnummer, key]);
    // Een wijziging vraagt een volledige nieuwe pagina: ook verbergen, wissen
    // en blokkeren kunnen iets UIT een eerder gelezen lijst laten verdwijnen.
    const rijen = s.bijdragen.filter(b => (!args.id || b.id === args.id) && zichtbaar(a, s, key, b));
    const anker = args.voor ? rijen.find(b => b.id === args.voor) : null;
    if (args.voor && !anker) return fout('Deze pagina is veranderd. Lees opnieuw vanaf het begin.');
    const voor = anker ? anker.nummer : Infinity;
    const selectie = rijen.filter(b => b.nummer < voor).slice(-GRENS.pagina).reverse();
    return { status: 200, gewijzigd: na !== cursor, cursor,
      bijdragen: selectie.map(b => toon(b, key)), volgende: selectie.length === GRENS.pagina ? selectie.at(-1).id : null,
      let: 'Vervang je zichtbare lijst na verversen; verwijderde of verborgen inhoud mag niet blijven staan.' };
  }
  function voorstel(key, sleutel, args = {}) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const tekst = typeof args.tekst === 'string' ? args.tekst.trim() : '';
    if (!tekst || Buffer.byteLength(tekst) > GRENS.tekstBytes) return fout('Deel 1 tot ' + GRENS.tekstBytes + ' bytes tekst.');
    if (typeof args.verzoekId !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(args.verzoekId)) return fout('Geef een vaste verzoeksleutel van 8 tot 80 letters, cijfers of streepjes.');
    const a = app(sleutel), s = staat(a), v = versie(a.live), digest = hash(tekst);
    const bestaand = s.bijdragen.find(b => b.key === key && b.verzoekId === args.verzoekId);
    if (bestaand) return bestaand.digest === digest ? { status: 200, bijdrage: toon(bestaand, key), geplaatst: bestaand.stand !== 'gewist' } : fout('Deze verzoeksleutel hoort bij andere inhoud.', 409);
    const oud = s.voorstellen.find(b => b.key === key && b.verzoekId === args.verzoekId);
    if (oud && oud.digest !== digest) return fout('Deze verzoeksleutel hoort bij andere inhoud.', 409);
    if (oud && Date.parse(oud.tot) > Date.parse(nu()) && oud.versie === v.id && oud.binding === binding(key, sleutel) && oud.toegang === distributie.bewijs(key, sleutel)) return { status: 200, voorstel: projecteer(oud) };
    if (s.bijdragen.length >= GRENS.bijdragen || s.bijdragen.filter(b => b.key === key).length >= GRENS.perLid) return fout('De ruimte voor bijdragen is bereikt. Vraag RTG om beheer van de app.', 409);
    s.voorstellen = s.voorstellen.filter(p => p !== oud && Date.parse(p.tot) > Date.parse(nu()));
    if (s.voorstellen.length >= GRENS.voorstellen || s.voorstellen.filter(p => p.key === key).length >= GRENS.voorstellenPerLid) return fout('Er wachten te veel voorstellen. Probeer het later opnieuw.', 429);
    const p = { id: nieuwId(), key, tekst, digest, verzoekId: args.verzoekId, versie: v.id,
      publicatie: distributie.stand(a), binding: binding(key, sleutel), toegang: distributie.bewijs(key, sleutel), tot: new Date(Date.parse(nu()) + 600000).toISOString() };
    s.voorstellen.push(p); save(); return { status: 200, voorstel: projecteer(p) };
  }
  function projecteer(p) { return { id: p.id, tekst: p.tekst, publicatie: p.publicatie, tot: p.tot,
    publiek: p.publicatie === 'prive' ? 'Huidige en toekomstige toegelaten gebruikers van deze private app en haar moderator.' : 'Gebruikers van deze app en haar moderator.',
    let: 'Alleen de bevestiging in RTG deelt deze inhoud. Ontvangers kunnen een eigen kopie maken.' }; }
  function publiceer(key, sleutel, id) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const a = app(sleutel), s = staat(a), eerder = s.bijdragen.find(b => b.voorstelId === id && b.key === key);
    if (eerder) return { status: 200, bijdrage: toon(eerder, key), geplaatst: eerder.stand !== 'gewist' };
    const p = s.voorstellen.find(p => p.id === id && p.key === key);
    if (!p) return nee();
    if (Date.parse(p.tot) <= Date.parse(nu()) || p.versie !== a.live || p.binding !== binding(key, sleutel) || p.publicatie !== distributie.stand(a) || p.toegang !== distributie.bewijs(key, sleutel)) return fout('Het voorstel of de toegang is veranderd. Maak een nieuw voorstel en bekijk het opnieuw.', 409);
    if (s.bijdragen.length >= GRENS.bijdragen || s.bijdragen.filter(b => b.key === key).length >= GRENS.perLid) return fout('De ruimte voor bijdragen is bereikt.', 409);
    const b = { id: nieuwId(), key, auteur: auteur(s, key), tekst: p.tekst, digest: p.digest,
      verzoekId: p.verzoekId, voorstelId: p.id, publicatie: p.publicatie, bronVersie: p.versie,
      revisie: 1, stand: 'gedeeld', op: nu(), nummer: ++s.volgnummer };
    s.bijdragen.push(b); s.voorstellen = s.voorstellen.filter(x => x !== p);
    boek('app-inhoud-gedeeld', sleutel, null, { bijdrage: b.id }); save();
    return { status: 200, geplaatst: true, bijdrage: toon(b, key) };
  }
  function annuleer(key, sleutel, id) {
    const a = app(sleutel); if (!key || !a) return nee();
    const s = staat(a), p = s.voorstellen.find(p => p.id === id);
    if (p && p.key !== key) return nee();
    if (p) { s.voorstellen = s.voorstellen.filter(x => x !== p); save(); }
    return { status: 200, ok: true };
  }
  function mijn(key, sleutel) {
    const a = app(sleutel); if (!key || !a) return { status: 200, bijdragen: [], voorstellen: [], meldingen: [], blokkades: [] };
    const s = staat(a);
    return { status: 200, bijdragen: s.bijdragen.filter(b => b.key === key).map(b => toon(b, key)),
      voorstellen: s.voorstellen.filter(p => p.key === key).map(({ id, tekst, tot }) => ({ id, tekst, tot })),
      meldingen: s.meldingen.filter(m => m.key === key).map(({ id, bijdrage, reden, stand, antwoord }) => ({ id, bijdrage, reden, stand, antwoord })),
      blokkades: s.blokkades.filter(x => x.key === key).map(x => x.auteur) };
  }
  function wis(key, sleutel, id) {
    const a = app(sleutel); if (!key || !a) return nee();
    const s = staat(a), b = eigen(s, key, id); if (!b) return nee();
    if (b.stand !== 'gewist') { b.tekst = ''; b.stand = 'gewist'; b.reden = null; b.bezwaar = null; b.revisie++; s.volgnummer++;
      s.meldingen.filter(m => m.bijdrage === b.id).forEach(m => { m.stand = 'inhoud-gewist'; m.reden = ''; m.antwoord = 'De auteur heeft de inhoud gewist.'; });
      boek('app-inhoud-gewist', sleutel, null, { bijdrage: b.id }); save(); }
    return { status: 200, ok: true };
  }
  function wisLid(key, sleutel) {
    const a = app(sleutel); if (!key || !a) return;
    const s = staat(a); s.bijdragen.filter(b => b.key === key).forEach(b => wis(key, sleutel, b.id));
    s.voorstellen = s.voorstellen.filter(p => p.key !== key);
    s.meldingen = s.meldingen.filter(m => m.key !== key); s.blokkades = s.blokkades.filter(b => b.key !== key); s.volgnummer++; save();
  }
  const moderatie = require('./samen-moderatie').maakModeratie({ kern, mag, staat, zichtbaar, toon, nee, fout, nieuwId, GRENS });
  return { lijst, voorstel, publiceer, annuleer, mijn: (key, s) => kopie(mijn(key, s)), wis, wisLid, ...moderatie, GRENS };
}
module.exports = { maakSamen, GRENS };
