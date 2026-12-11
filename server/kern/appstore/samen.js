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

function maakSamen(kern, toegang) {
  const { app, versie, nu, save, distributie, boek } = kern;
  const staat = (a, alleenLezen = false) => {
    if (a.samen) return a.samen;
    const s = { bijdragen: [], voorstellen: [], blokkades: [], meldingen: [], volgnummer: 0,
      cursorGeheim: alleenLezen ? hash(['lege-samenruimte', a.sleutel]) : nieuwId() };
    if (!alleenLezen) a.samen = s;
    return s;
  };
  function mag(key, sleutel) {
    const r = toegang(key, sleutel);
    const a = app(sleutel), v = a && versie(a.live);
    return key && r && r.ok && r.machtigingen.includes('samen.deelnemen') && v?.manifest.machtigingen.includes('samen.deelnemen') ? null : fout('Open de app met de machtiging om samen te werken.', 403);
  }
  const binding = (key, sleutel) => {
    const g = kern.S ? kern.S().verleend?.[key]?.[sleutel] : null;
    return hash([g?.celId || null, g?.samenRevisie || 0, g?.runtimeRevisie || 0]);
  };
  const geblokkeerd = (s, key, b) => s.blokkades.some(x => (x.key === key && x.auteur === b.auteur) || (x.key === b.key && x.auteur === auteur(s, key, false)));
  function auteur(s, key, maak = true) {
    const b = s.bijdragen.find(x => x.key === key);
    return b ? b.auteur : maak ? nieuwId() : null;
  }
  function bijdrageZichtbaar(a, s, key, b) {
    return b.stand === 'gedeeld' && !geblokkeerd(s, key, b) &&
      (b.publicatie === 'openbaar' || distributie.stand(a) === 'prive');
  }
  function mediaZichtbaar(key, sleutel, id) {
    if (mag(key, sleutel)) return false;
    const a = app(sleutel), s = staat(a, true);
    return s.bijdragen.some(b => b.mediaIds?.includes(id) && bijdrageZichtbaar(a, s, key, b));
  }
  function toon(b, key) {
    return { id: b.id, auteur: b.auteur, vanMij: b.key === key, tekst: b.tekst,
      media: kern.appMedia?.beschrijf(b.app, b.mediaIds) || [],
      revisie: b.revisie, stand: b.stand, op: b.op, publicatie: b.publicatie,
      ...(b.key === key ? { reden: b.reden || null, bezwaar: b.bezwaar ? JSON.parse(JSON.stringify(b.bezwaar)) : null } : {}) };
  }
  function lijst(key, sleutel, args = {}) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const a = app(sleutel), s = staat(a, true);
    const na = args.na == null ? '' : args.na;
    if (na !== '' && (typeof na !== 'string' || !/^[a-f0-9]{64}$/.test(na))) return fout('Lees opnieuw vanaf het begin. De leespositie is ongeldig.');
    const cursor = hash([s.cursorGeheim, s.volgnummer, key, a.live, distributie.stand(a), binding(key, sleutel), distributie.bewijs(key, sleutel)]);
    // Een wijziging vraagt een volledige nieuwe pagina: ook verbergen, wissen
    // en blokkeren kunnen iets UIT een eerder gelezen lijst laten verdwijnen.
    const rijen = s.bijdragen.filter(b => (!args.id || b.id === args.id) && bijdrageZichtbaar(a, s, key, b));
    const anker = args.voor ? rijen.find(b => b.id === args.voor) : null;
    if (args.voor && !anker) return fout('Deze pagina is veranderd. Lees opnieuw vanaf het begin.');
    const voor = anker ? anker.nummer : Infinity;
    const selectie = rijen.filter(b => b.nummer < voor).slice(-GRENS.pagina).reverse();
    return { status: 200, gewijzigd: na !== cursor, cursor,
      bijdragen: selectie.map(b => toon(b, key)), volgende: selectie.length === GRENS.pagina ? selectie.at(-1).id : null,
      let: 'Vervang je zichtbare lijst na verversen; verwijderde of verborgen inhoud mag niet blijven staan.' };
  }
  const { voorstel, publiceer } = require('./samen-publicatie').maakPublicatie({ kern, mag, staat, binding, auteur, toon, nee, fout, nieuwId, hash, GRENS });
  const eigenInhoud = require('./samen-eigen-inhoud').maakEigenInhoud({ app, staat, toon, nee, save, boek,
    mediaVan: (key, sleutel) => kern.appMedia?.mijn(key, sleutel).media || [] });
  const moderatie = require('./samen-moderatie').maakModeratie({ kern, mag, staat, zichtbaar: bijdrageZichtbaar, toon, nee, fout, nieuwId, GRENS });
  return { staat, mag, binding, mediaZichtbaar, wacht: require('./samen-live').maakSamenLive(lijst),
    lijst, voorstel, publiceer, ...eigenInhoud, ...moderatie, GRENS };
}
module.exports = { maakSamen, GRENS };
