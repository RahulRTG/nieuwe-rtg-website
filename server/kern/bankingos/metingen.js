/* BankingOS, de meetperiode: meten, controleren, goedkeuren en betwisten. Hoort bij
   ./besluiten.js, dat de overeenkomst en het project zoekt. */
'use strict';
const { magMeetekenen } = require('../ogen');
const R = require('./rekenen'), I = require('./invoer');
const { fout } = require('./voorwaarden');

module.exports = ({ periode, project, spoor, reden, rid, nu, maandNu }) => {
  const A = require('./maandafstemming')({ project, spoor, reden, rid, nu });
  /* Een meting is een VERSIE: een correctie legt een nieuwe neer en laat het vorige besluit
     staan tot de nieuwe is goedgekeurd (./rekenen.js, telt). */
  function meet(p, b, wie) {
    const vorig = b.periodeId ? p.perioden.find(x => x.id === b.periodeId) : null;
    if (b.periodeId && !vorig) return fout('Deze meetperiode is niet gevonden.', 404);
    /* Een correctie rekent met de nulmeting van toen; een latere versie werkt niet terug. */
    const nul = p.nulmetingen.find(n => vorig ? n.versie === vorig.nulmeting : n.stand === 'goedgekeurd');
    if (!nul) return fout('Eerst keurt de instelling de nulmeting goed.', 409);
    const m = b.meting || {};
    if (R.maandnr(m.van) === null || R.maandnr(m.tot) === null) return fout('Kies de begin- en eindmaand van de meting.');
    const v = p.volumeBron === 'afstemming' ? A.volumeUit(p, m.van, m.tot) : { volume: m.volume }; if (v.error) return v;
    const i = I.periode(m, nul, v.volume); if (i.error) return i;
    return { vorig, nul, meting: { ...i.uit, ontbreekt: i.ontbreekt, uitkomst: R.berekenPeriode(nul, i.uit), stand: 'UNDER_REVIEW',
      door: wie, at: nu(), controle: null, besloten: false } };
  }
  return {
    periode(w, wie, b) {
      const r = project(w, b); if (r.error) return r; const { o, p } = r;
      const m = meet(p, b, wie); if (m.error) return m;
      const { van, tot } = m.meting;
      if (R.maandnr(tot) >= R.maandnr(maandNu())) return fout('Alleen afgelopen maanden zijn te meten; een verwachting is geen besparing.', 409);
      if (m.vorig) {
        if (van !== m.vorig.van || tot !== m.vorig.tot) return fout('Een correctie gaat over dezelfde maanden.', 409);
        if (!reden(b)) return fout('Een correctie vraagt een reden.');
        if (m.vorig.eerder.length >= 20) return fout('Hoogstens 20 correcties per periode.', 429);
        if (m.vorig.geschil) return fout('Handel eerst het geschil over deze periode af.', 409);
        if (m.vorig.meting && !m.vorig.meting.besloten) m.vorig.eerder.push({ ...m.vorig.meting, stand: 'vervangen' });
        else if (m.vorig.meting) m.vorig.eerder.push(m.vorig.meting);
        m.vorig.meting = m.meting;
      } else {
        const laatste = p.perioden[p.perioden.length - 1], start = laatste ? R.maandnr(laatste.tot) + 1 : R.maandnr(p.van);
        if (p.besparing === 'eenmalig' && laatste) return fout('Een eenmalige besparing telt één keer.', 409);
        /* Aansluitend: een slechte maand is niet over te slaan. */
        if (R.maandnr(van) !== start) return fout('De volgende meting begint in ' + R.maandVan(start) + '; een maand overslaan kan niet.', 409);
        if (R.maandnr(tot) > Math.min(R.maandnr(p.tot), R.maandnr(o.einde || o.voorwaarden.tot))) return fout('Deze maanden vallen buiten de overeengekomen looptijd.', 409);
        p.perioden.push({ id: rid(6), van, tot, nulmeting: m.nul.versie, meting: m.meting, eerder: [], besluit: null, geschil: null, geschillen: [] });
      }
      const q = m.vorig || p.perioden[p.perioden.length - 1];
      spoor(o, wie, m.vorig ? 'meting gecorrigeerd' : 'meting vastgelegd', q.id, reden(b));
      return { ok: true, periodeId: q.id, uitkomst: m.meting.uitkomst, ontbreekt: m.meting.ontbreekt };
    },
    controle(w, wie, b) {
      const r = periode(w, b); if (r.error) return r; const { o, q } = r, m = q.meting;
      if (m.stand !== 'UNDER_REVIEW') return fout('Deze meting ligt niet ter controle voor.', 409);
      if (typeof b.akkoord !== 'boolean' || !reden(b)) return fout('Leg vast wat u heeft gecontroleerd, en of de meting klopt.');
      const ogen = magMeetekenen([m.door], wie, 'medewerker'); if (ogen.error) return ogen;
      if (b.akkoord && m.ontbreekt.length) return fout('Nog niet compleet: ' + m.ontbreekt.join(', ') + '.', 409);
      m.controle = { door: wie, at: nu(), reden: reden(b) }; m.stand = b.akkoord ? 'VERIFIED' : 'REJECTED';
      spoor(o, wie, b.akkoord ? 'meting gecontroleerd' : 'meting afgewezen', q.id, reden(b));
      return { ok: true };
    },
    besluit(w, wie, b) {
      const r = periode(w, b); if (r.error) return r; const { o, q } = r, m = q.meting;
      if (m.stand !== 'VERIFIED') return fout('Eerst controleert een tweede medewerker deze meting.', 409);
      if (typeof b.akkoord !== 'boolean') return fout('Keur goed of wijs af.');
      const ogen = magMeetekenen([m.door, m.controle.door], wie, 'medewerker'); if (ogen.error) return ogen;
      if (!b.akkoord) {
        if (!reden(b)) return fout('Een afwijzing vraagt een reden.');
        m.stand = 'REJECTED'; spoor(o, wie, 'meting afgewezen', q.id, reden(b)); return { ok: true };
      }
      const top = R.hoogstens(m.uitkomst), centen = b.centen == null ? top : b.centen;
      /* Lager vaststellen mag, met een reden. Een verlies kleiner maken of boven de meting
         uitkomen niet: dat zou RTG laten verdienen aan een bedrag zonder bewijs. */
      if (!Number.isSafeInteger(centen) || centen > top) return fout('Goedkeuren kan tot hoogstens de gemeten nettobesparing.', 409);
      if (centen < Math.min(0, top)) return fout('Een groter verlies dan gemeten vraagt een nieuwe meting.', 409);
      if (centen !== top && !reden(b)) return fout('Gedeeltelijk goedkeuren vraagt een reden.');
      q.besluit = { centen, door: wie, at: nu(), reden: reden(b), uitkomst: m.uitkomst, nulmeting: q.nulmeting };
      m.stand = 'APPROVED'; m.besloten = true;
      spoor(o, wie, 'besparing vastgesteld op ' + centen + ' cent', q.id, reden(b));
      return { ok: true, centen };
    },
    betwist(w, wie, b) {
      const r = periode(w, b); if (r.error) return r; const { o, q } = r;
      if (!q.besluit || q.besluit.centen <= 0 || q.geschil) return fout('Alleen een vastgestelde besparing zonder lopend geschil is te betwisten.', 409);
      if (!Number.isSafeInteger(b.centen) || b.centen < 1 || b.centen > q.besluit.centen || !reden(b)) return fout('Geef het betwiste bedrag, tot hoogstens de vastgestelde besparing, en de reden.');
      q.geschil = { centen: b.centen, door: wie, at: nu(), reden: reden(b) }; spoor(o, wie, 'geschil geopend', q.id, reden(b));
      return { ok: true };
    },
    'geschil-besluit'(w, wie, b) {
      const r = periode(w, b); if (r.error) return r; const { o, q } = r;
      if (!q.geschil) return fout('Over deze periode loopt geen geschil.', 409);
      if (!Number.isSafeInteger(b.centen) || b.centen < 0 || b.centen > q.besluit.centen || !reden(b)) return fout('Stel vast wat er van de besparing overblijft, met de reden.');
      const ogen = magMeetekenen([q.geschil.door], wie, 'medewerker'); if (ogen.error) return ogen;
      q.geschillen.push({ ...q.geschil, uitkomst: { centen: b.centen, door: wie, at: nu(), reden: reden(b) } });
      q.besluit = { ...q.besluit, centen: b.centen, door: wie, at: nu(), reden: reden(b) }; q.geschil = null;
      spoor(o, wie, 'geschil afgerond op ' + b.centen + ' cent', q.id, reden(b));
      return { ok: true };
    },
    ...A.handelingen
  };
};
