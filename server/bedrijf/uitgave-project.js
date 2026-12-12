'use strict';
// Een uitgave blijft van de uitgavenadministratie. Alleen een gecontroleerde
// verwijzing verbindt haar aan werk; namen zijn nooit een koppelsleutel.
const V = require('./praktijk-vorm');
module.exports = (g, b, centen) => {
  if (!b.projectId && !b.leveranciersTaakId) return {};
  if (typeof b.projectId !== 'string' || (b.leveranciersTaakId && typeof b.leveranciersTaakId !== 'string'))
    return V.fout('Geef een geldige opdrachtverwijzing.');
  if (g.alleenLezen || g.l.extern || !['project', 'klant'].every(r => g.rechten.includes(r)))
    return { ...V.fout('Een opdracht koppelen vraagt klant- en projectrechten.', 403), recht: 'project+klant' };
  const p = V.project(g.w, b.projectId), x = V.details(g.w, p);
  if (!p) return V.fout('Deze opdracht is niet gevonden in uw werkruimte.', 404);
  if (x.valuta !== 'EUR' || x.decimalen !== 2)
    return V.fout('Deze uitgavenadministratie rekent in EUR. Een opdracht in een andere valuta vraagt eerst een passende administratie.', 409);
  if (x.stand === 'geannuleerd') return V.fout('Koppel geen nieuwe uitgave aan geannuleerd werk.', 409);
  if (typeof b.idem !== 'string' || !/^[\w-]{16,100}$/.test(b.idem)) return V.fout('Een herhaalsleutel is nodig voor deze opdrachtuitgave.');
  const ref = { projectId: p.id, leveranciersTaakId: null };
  if (!b.leveranciersTaakId) return ref;
  const t = V.pak(g.w.taken, b.leveranciersTaakId), a = t?.externeAfspraak;
  if (!t || t.projectId !== p.id || a?.herkomst !== 'rtg-aanvraag')
    return V.fout('Deze leveranciersopdracht hoort niet bij dit werk.', 404);
  if (!['bevestigd', 'uitgevoerd', 'annulering-gevraagd'].includes(a.stand) || t.geannuleerd)
    return V.fout('De leverancier moet de opdracht eerst bevestigen.', 409);
  if (a.valuta !== 'EUR' || a.decimalen !== 2 || a.bedragMinor !== centen)
    return V.fout('Deze koppeling vraagt de volledige afgesproken leveranciersprijs in EUR. Deel- en afwijkende facturen vragen afzonderlijke afstemming.', 409);
  if (Object.values(g.w.uitgaven || {}).some(u => u.leveranciersTaakId === t.id))
    return V.fout('Deze leveranciersopdracht heeft al een gekoppelde uitgave.', 409);
  ref.leveranciersTaakId = t.id;
  return ref;
};
