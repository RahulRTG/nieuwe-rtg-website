/* BankingOS, wie wat mag vastleggen: de handelingen van de INSTELLING op haar overeenkomst.

   Elke functie krijgt `w` (de werkruimte), `wie` (het lid uit de sessie) en de invoer, en
   wijzigt pas als alles klopt. Drie verschillende mensen: wie meet, wie controleert, wie
   goedkeurt. RTG staat er niet tussen: het kantoor heeft hier geen enkele handeling. */
'use strict';
const keten = require('../../lib/keten');
const { magMeetekenen } = require('../ogen');
const R = require('./rekenen'), V = require('./voorwaarden'), I = require('./invoer');
const { fout, tekst } = V;
const pak = (o, k) => o && typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : null;

module.exports = ({ rid, nu, maandNu }) => {
  const spoor = (o, wie, wat, waarover, reden) => {
    keten.noteerIn(o.journaal, { wie, wat, waarover: waarover || null, reden: reden || null, at: nu() });
    o.versie++;
  };
  const vind = (w, id) => pak(w.bankingos, id);
  function open(w, b) {
    const o = vind(w, b.overeenkomstId);
    if (!o) return fout('Deze overeenkomst is niet gevonden.', 404);
    if (b.versie !== o.versie) return fout('De overeenkomst is intussen gewijzigd. Lees opnieuw.', 409);
    return { o };
  }
  /* Alles behalve tekenen vraagt een geldige overeenkomst: zonder die is er niets te claimen. */
  function geldig(w, b) {
    const r = open(w, b); if (r.error) return r;
    return V.getekend(r.o) ? r : fout('Eerst tekenen beide partijen dezelfde voorwaarden.', 409);
  }
  function project(w, b) {
    const r = geldig(w, b); if (r.error) return r;
    const p = pak(r.o.projecten, b.projectId);
    return p ? { ...r, p } : fout('Dit project is niet gevonden.', 404);
  }
  function periode(w, b) {
    const r = project(w, b); if (r.error) return r;
    const q = r.p.perioden.find(x => x.id === b.periodeId);
    return q ? { ...r, q } : fout('Deze meetperiode is niet gevonden.', 404);
  }
  const reden = b => tekst(b.reden) || null;

  const doe = {
    aanvaard(w, wie, b) {
      const r = open(w, b); if (r.error) return r; const { o } = r;
      if (o.aanvaard || o.geweigerd) return fout('Over deze overeenkomst is al besloten.', 409);
      if (b.hash !== V.hash(o) || !o.aangeboden || o.aangeboden.hash !== b.hash) return fout('Dit zijn niet de voorwaarden die nu voorliggen. Lees ze opnieuw.', 409);
      if (b.akkoord !== true) return fout('Bevestig uitdrukkelijk dat u akkoord gaat.');
      o.aanvaard = { door: wie, at: nu(), hash: b.hash }; spoor(o, wie, 'overeenkomst aanvaard', o.id);
      return { ok: true };
    },
    weiger(w, wie, b) {
      const r = open(w, b); if (r.error) return r; const { o } = r;
      if (o.aanvaard || o.geweigerd) return fout('Over deze overeenkomst is al besloten.', 409);
      if (!reden(b)) return fout('Geef een reden.');
      o.geweigerd = { door: wie, at: nu(), reden: reden(b) }; spoor(o, wie, 'overeenkomst geweigerd', o.id, reden(b));
      return { ok: true };
    },
    /* Opzeggen kan de instelling altijd. Wat tot en met die maand is gemeten, blijft staan. */
    beeindig(w, wie, b) {
      const r = geldig(w, b); if (r.error) return r; const { o } = r;
      if (!reden(b)) return fout('Geef een reden.');
      if (R.maandnr(b.einde) === null || R.maandnr(b.einde) < R.maandnr(o.voorwaarden.van) || R.maandnr(b.einde) > R.maandnr(o.einde || o.voorwaarden.tot))
        return fout('De laatste maand ligt binnen de looptijd.');
      if (Object.values(o.projecten).some(p => p.perioden.some(q => R.maandnr(q.tot) > R.maandnr(b.einde)))) return fout('Er is al een latere maand gemeten.', 409);
      o.einde = b.einde; spoor(o, wie, 'overeenkomst beëindigd per ' + b.einde, o.id, reden(b));
      return { ok: true };
    },
    project(w, wie, b) {
      const r = geldig(w, b); if (r.error) return r; const { o } = r, v = o.voorwaarden;
      if (Object.keys(o.projecten).length >= 50) return fout('Hoogstens 50 projecten per overeenkomst.', 429);
      const van = R.maandnr(b.van), tot = R.maandnr(b.tot), einde = o.einde || v.tot;
      if (!tekst(b.naam, 100) || !tekst(b.onderdeel, 100)) return fout('Geef het project een naam en een organisatieonderdeel.');
      if (van === null || tot === null || van > tot || van < R.maandnr(v.van) || tot > R.maandnr(einde)) return fout('Het project loopt binnen de looptijd van de overeenkomst.');
      if (!['terugkerend', 'eenmalig'].includes(b.besparing)) return fout('Kies of de besparing terugkerend of eenmalig is.');
      if (!['opgave', 'afstemming'].includes(b.volumeBron)) return fout('Kies waar het volume vandaan komt: opgave of afstemming.');
      const id = rid(6);
      o.projecten[id] = { id, naam: tekst(b.naam, 100), onderdeel: tekst(b.onderdeel, 100), van: b.van, tot: b.tot,
        besparing: b.besparing, volumeBron: b.volumeBron, nulmetingen: [], perioden: [], afstemmingen: [] };
      spoor(o, wie, 'project gestart', id);
      return { ok: true, projectId: id };
    },
    nulmeting(w, wie, b) {
      const r = project(w, b); if (r.error) return r; const { o, p } = r;
      const n = I.nulmeting(b.nulmeting || {}); if (n.error) return n;
      if (R.maandnr(n.uit.tot) >= R.maandnr(p.van)) return fout('De nulmeting eindigt vóór de eerste maand van het project.', 409);
      if (p.nulmetingen.length && !n.uit.motivatie) return fout('Een nieuwe versie van de nulmeting vraagt een motivatie.');
      if (p.nulmetingen.length >= 20) return fout('Hoogstens 20 versies per project.', 429);
      /* Twee projecten kunnen dezelfde kosten niet allebei verlagen, ook niet uit een andere overeenkomst. */
      const bronnen = n.uit.posten.map(x => x.kostenbron);
      for (const x of Object.values(w.bankingos)) for (const y of Object.values(x.projecten || {})) {
        if (y.id === p.id || R.maandnr(y.van) > R.maandnr(p.tot) || R.maandnr(y.tot) < R.maandnr(p.van)) continue;
        const dubbel = y.nulmetingen.filter(z => ['voorgesteld', 'goedgekeurd'].includes(z.stand)).flatMap(z => z.posten).find(z => bronnen.includes(z.kostenbron));
        if (dubbel) return fout('De kostenbron "' + dubbel.kostenbron + '" hoort al bij project "' + y.naam + '".', 409);
      }
      for (const oud of p.nulmetingen) if (oud.stand === 'voorgesteld') oud.stand = 'vervangen';
      const versie = p.nulmetingen.length + 1;
      p.nulmetingen.push({ ...n.uit, versie, stand: 'voorgesteld', ontbreekt: n.ontbreekt, door: wie, at: nu(), besluit: null });
      spoor(o, wie, 'nulmeting voorgesteld', p.id + '#' + versie, n.uit.motivatie);
      return { ok: true, nulmeting: versie, ontbreekt: n.ontbreekt };
    },
    'nulmeting-besluit'(w, wie, b) {
      const r = project(w, b); if (r.error) return r; const { o, p } = r;
      const n = p.nulmetingen.find(x => x.versie === b.nulmeting);
      if (!n || n.stand !== 'voorgesteld') return fout('Deze nulmeting ligt niet ter beoordeling voor.', 409);
      if (typeof b.akkoord !== 'boolean' || (!b.akkoord && !reden(b))) return fout('Keur goed, of wijs af met een reden.');
      const ogen = magMeetekenen([n.door], wie, 'medewerker'); if (ogen.error) return ogen;
      if (b.akkoord && n.ontbreekt.length) return fout('Nog niet compleet: ' + n.ontbreekt.join(', ') + '.', 409);
      if (b.akkoord) for (const oud of p.nulmetingen) if (oud.stand === 'goedgekeurd') oud.stand = 'vervangen';
      n.stand = b.akkoord ? 'goedgekeurd' : 'afgewezen'; n.besluit = { door: wie, at: nu(), reden: reden(b) };
      spoor(o, wie, 'nulmeting ' + n.stand, p.id + '#' + n.versie, reden(b));
      return { ok: true };
    }
  };
  Object.assign(doe, require('./metingen')({ doe, periode, project, spoor, reden, rid, nu, maandNu }));
  return { doe, vind, spoor };
};
