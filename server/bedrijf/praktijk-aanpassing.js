'use strict';
const V = require('./praktijk-vorm');
const { werkFeit, werkVeld } = require('./gebeurtenis');
const STAPPEN = ['budget', 'wijziging-voorstel', 'wijziging-akkoord', 'wijziging-afwijzen'];
module.exports = sctx => {
  const { rid, nu, log } = sctx;
  const geld = require('./ondernemen-geld')({ regelStand: (...a) => sctx.regelStand(...a),
    bankUitkomst: id => sctx.kern?.werkBankUitkomst?.(id),
    betalen: { beeld: () => ({ beschikbaar: false, stand: null }) } });
  function pasAan(w, actor, p, x, b) {
    const reden = V.tekst(b.toelichting, 500);
    if (!reden || !Object.hasOwn(b, 'akkoord') || b.akkoord !== true) return V.fout('Geef de reden en bevestig de gecontroleerde gegevens.');
    if (b.stap === 'budget') {
      if (x.valuta !== 'EUR' || x.decimalen !== 2) return V.fout('Projectbudgetten zijn hier op EUR aangesloten.', 409);
      if (!V.prijs(b.budgetMinor) || !V.prijs(b.resterendMinor)) return V.fout('Geef een budget en aanvullende kostenverwachting, ook als die nul is.');
      if (['afgerond', 'geannuleerd'].includes(x.stand)) return V.fout('Deze opdracht is gesloten.', 409);
      if ((p.budgetHistorie || []).length >= 100) return V.fout('Het budgetwijzigingslimiet is bereikt.', 429);
      const taken = Object.values(w.taken || {}).filter(t => t.projectId === p.id);
      const uitgaven = Object.values(w.uitgaven || {}).filter(u => u.projectId === p.id);
      const beeld = require('./ondernemen-budget')(p, geld(w, p, x, taken, uitgaven));
      if (b.kostenBron !== beeld.kostenBron) return V.fout('De kosten zijn gewijzigd. Controleer uw verwachting opnieuw.', 409);
      const oud = { budgetMinor: beeld.bedragMinor, verwachting: p.budgetVerwachting || null };
      const gebeurtenis = werkVeld(w, 'project', p, { budgetCenten: b.budgetMinor },
        { actor: actor.id, reden, bron: 'werk/praktijk-budget' });
      if (!gebeurtenis.ok) return gebeurtenis;
      p.budgetVerwachting = { resterendMinor: b.resterendMinor, kostenBron: beeld.kostenBron, reden, door: actor.id, at: nu() };
      (p.budgetHistorie || (p.budgetHistorie = [])).push({ van: oud, budgetMinor: b.budgetMinor,
        verwachting: { ...p.budgetVerwachting }, versie: x.versie + 1 });
    } else {
      if (b.stap !== 'wijziging-afwijzen' && (!['bevestigd', 'ingepland'].includes(x.stand) || !x.akkoord)) return V.fout('Wijzig alleen bevestigd werk dat nog niet is uitgevoerd.', 409);
      if (b.stap !== 'wijziging-afwijzen' && (x.factuurRef || x.betalingRef || x.betaalVerzoek))
        return V.fout('Een factuur of betaalverzoek vraagt eerst afzonderlijke financiële afstemming; de geaccepteerde afspraak blijft behouden.', 409);
      const historie = x.wijzigingen || [], open = historie.find(r => r.stand === 'voorstel');
      if (b.stap === 'wijziging-voorstel') {
        if (open) return V.fout('Handel eerst het open wijzigingsvoorstel af.', 409);
        if (historie.length >= 100) return V.fout('Het wijzigingslimiet is bereikt.', 429);
        if (!V.tekst(b.omschrijving, 500) || !V.prijs(b.bedragMinor) || (x.prijswijze === 'kosteloos' && b.bedragMinor !== 0))
          return V.fout('Beschrijf de volledige nieuwe afspraak en het nieuwe totaalbedrag.');
        (x.wijzigingen || (x.wijzigingen = [])).push({ id: rid(8), stand: 'voorstel', reden,
          van: { voorstel: x.voorstel, bedragMinor: x.bedragMinor, akkoord: { ...x.akkoord }, versie: x.versie },
          naar: { voorstel: V.tekst(b.omschrijving, 500), bedragMinor: b.bedragMinor },
          voorstelVersie: x.versie + 1, door: actor.id, at: nu() });
      } else {
        if (!open || b.wijzigingId !== open.id) return V.fout('Dit open voorstel is niet gevonden.', 409);
        if (b.stap === 'wijziging-akkoord' && open.voorstelVersie !== x.versie)
          return V.fout('De opdracht is sinds dit voorstel gewijzigd. Wijs het voorstel af en maak een actueel voorstel.', 409);
        open.stand = b.stap === 'wijziging-akkoord' ? 'geaccepteerd' : 'afgewezen';
        open.besluit = { toelichting: reden, door: actor.id, at: nu(), bron: 'handmatig-vastgelegd' };
        if (open.stand === 'geaccepteerd') {
          x.voorstel = open.naar.voorstel; x.bedragMinor = open.naar.bedragMinor; x.akkoord = { ...open.besluit };
          V.pak(w.kansen, p.praktijkRef).bedragCenten = x.valuta === 'EUR' ? x.bedragMinor : null;
        }
      }
      for (const d of Object.values(w.praktijkDelen || {})) if (d.projectId === p.id) d.ingetrokken = true;
    }
    x.versie++;
    werkFeit(w, 'project', p.id, 'praktijk-' + b.stap, { actor: actor.id, bron: 'werk/praktijk', reden }, { versie: x.versie });
    log(w, actor, 'praktijk-' + b.stap, p.id, reden);
    return { ok: true, projectId: p.id, versie: x.versie };
  }
  return { pasAan };
};
module.exports.STAPPEN = STAPPEN;
