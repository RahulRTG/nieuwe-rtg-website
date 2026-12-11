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
    return hash([g?.celId || null, g?.samenRevisie || 0, g?.runtimeRevisie || 0]);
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
  function mediaZichtbaar(key, sleutel, id) {
    if (mag(key, sleutel)) return false;
    const a = app(sleutel), s = staat(a);
    return s.bijdragen.some(b => b.mediaIds?.includes(id) && zichtbaar(a, s, key, b));
  }
  function toon(b, key) {
    return { id: b.id, auteur: b.auteur, vanMij: b.key === key, tekst: b.tekst,
      media: kern.appMedia?.beschrijf(b.app, b.mediaIds) || [],
      revisie: b.revisie, stand: b.stand, op: b.op, publicatie: b.publicatie,
      ...(b.key === key ? { reden: b.reden || null, bezwaar: b.bezwaar ? kopie(b.bezwaar) : null } : {}) };
  }
  function lijst(key, sleutel, args = {}) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const a = app(sleutel), s = staat(a);
    const na = args.na == null ? '' : args.na;
    if (na !== '' && (typeof na !== 'string' || !/^[a-f0-9]{64}$/.test(na))) return fout('Lees opnieuw vanaf het begin. De leespositie is ongeldig.');
    const cursor = hash([s.cursorGeheim, s.volgnummer, key, a.live, distributie.stand(a), binding(key, sleutel), distributie.bewijs(key, sleutel)]);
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
  const { voorstel, publiceer, annuleer } = require('./samen-publicatie').maakPublicatie({ kern, mag, staat, binding, auteur, toon, nee, fout, nieuwId, hash, GRENS });
  function mijn(key, sleutel) {
    const a = app(sleutel); if (!key || !a) return { status: 200, bijdragen: [], voorstellen: [], meldingen: [], blokkades: [], media: [] };
    const s = staat(a);
    return { status: 200, media: kern.appMedia?.mijn(key, sleutel).media || [], bijdragen: s.bijdragen.filter(b => b.key === key).map(b => toon(b, key)),
      voorstellen: s.voorstellen.filter(p => p.key === key).map(({ id, tekst, tot, mediaIds }) => ({ id, tekst, tot, mediaIds: mediaIds || [] })),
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
  return { staat, mag, binding, mediaZichtbaar, wacht: require('./samen-live').maakSamenLive(lijst), lijst, voorstel, publiceer, annuleer, mijn: (key, s) => kopie(mijn(key, s)), wis, wisLid, ...moderatie, GRENS };
}
module.exports = { maakSamen, GRENS };
