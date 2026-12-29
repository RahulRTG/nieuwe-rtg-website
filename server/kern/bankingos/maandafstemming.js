/* BankingOS, de afstemming per maand: twee lijsten naast elkaar, elk verschil met een
   oplossing op naam, en het getelde volume waar de meting op rekent. */
'use strict';
const R = require('./rekenen'), L = require('./lijstafstemming'), B = require('./bankbestand');
const { fout, tekst } = require('./voorwaarden');

module.exports = ({ project, spoor, reden, rid, nu }) => {
  const volumeUit = (p, van, tot) => {
    const hier = p.afstemmingen.filter(a => a.stand !== 'vervallen' && R.maandnr(a.maand) >= R.maandnr(van) && R.maandnr(a.maand) <= R.maandnr(tot));
    if (hier.some(a => a.stand !== 'afgesloten')) return fout('Er staat nog een afstemming open in deze periode.', 409);
    for (let m = R.maandnr(van); m <= R.maandnr(tot); m++)
      if (!hier.some(a => R.maandnr(a.maand) === m)) return fout('Voor ' + R.maandVan(m) + ' is nog niets afgestemd.', 409);
    return { volume: hier.reduce((n, a) => n + a.aantal.intern, 0) };
  };
  /* Een kant is een lijst regels, of het bestand van de bank zelf. */
  const kant = (v, maand, naam) => {
    if (Array.isArray(v) || !v || !v.bestand) return { rijen: v };
    const r = B.lees(v.bestand, maand); return r.error ? { ...r, error: naam + ': ' + r.error } : r;
  };
  const handelingen = {
    afstemming(w, wie, b) {
      const r = project(w, b); if (r.error) return r; const { o, p } = r;
      if (!o.voorwaarden.modules.includes('afstemming')) return fout('Afstemming hoort niet bij deze overeenkomst.', 409);
      if (R.maandnr(b.maand) === null || !tekst(b.bronIntern, 200) || !tekst(b.bronExtern, 200)) return fout('Geef de maand en de herkomst van beide lijsten.');
      if (p.afstemmingen.length >= 200) return fout('Hoogstens 200 afstemmingen per project.', 429);
      if (p.afstemmingen.some(a => a.maand === b.maand && a.stand !== 'vervallen')) return fout('Deze maand is al afgestemd.', 409);
      const k = kant(b.intern, b.maand, 'Eigen lijst'), x = kant(b.extern, b.maand, 'Externe lijst'); if (k.error || x.error) return k.error ? k : x;
      /* Een bestand naast zichzelf leggen klopt altijd en bewijst niets. */
      if (k.bestand && x.bestand && k.bestand.sha256 === x.bestand.sha256) return fout('Dit is twee keer hetzelfde bestand.');
      const u = L.vergelijk(k.rijen, x.rijen); if (u.error) return u;
      const id = rid(6);
      p.afstemmingen.push({ id, maand: b.maand, bronIntern: tekst(b.bronIntern, 200), bronExtern: tekst(b.bronExtern, 200),
        bestanden: { intern: k.bestand || null, extern: x.bestand || null }, aantal: u.aantal, verschillen: u.verschillen, stand: u.verschillen.length ? 'open' : 'afgesloten', door: wie, at: nu() });
      spoor(o, wie, 'afstemming ' + b.maand, id);
      return { ok: true, afstemmingId: id, aantal: u.aantal };
    },
    'afstemming-besluit'(w, wie, b) {
      const r = project(w, b); if (r.error) return r; const { o, p } = r;
      const a = p.afstemmingen.find(x => x.id === b.afstemmingId), v = a && a.verschillen.find(x => x.id === b.verschilId);
      if (!v || v.stand !== 'open') return fout('Dit verschil staat niet open.', 409);
      if (!reden(b)) return fout('Leg vast hoe het verschil is opgelost.');
      v.stand = 'opgelost'; v.oplossing = { door: wie, at: nu(), tekst: reden(b) };
      if (a.verschillen.every(x => x.stand === 'opgelost')) a.stand = 'afgesloten';
      spoor(o, wie, 'verschil opgelost', a.id + '/' + v.id, reden(b));
      return { ok: true, stand: a.stand };
    }
  };
  return { volumeUit, handelingen };
};
