'use strict';
// Uren blijven onderdeel van de taak. Identiteit, goedkeuring, correctie en
// factuurverwijzing verdiepen die ene bron; geen tweede urenadministratie.
const V = require('./praktijk-vorm');
const actief = r => r.status !== 'afgewezen';
const minuten = r => Number.isSafeInteger(r.minuten) ? r.minuten : Math.round((r.uren || 0) * 60);
const totaal = t => (t.urenlijst || []).filter(actief).reduce((n, r) => n + minuten(r), 0) / 60;
module.exports = ({ crypto, nu, dag, log, save, meldLid }) => {
  const fout = V.fout;
  function bron(g, b) {
    const t = V.pak(g.w.taken, b.taakId);
    if (!t || t.geannuleerd) return fout('Deze actieve taak is niet gevonden.', 404);
    if (!g.l.id || g.directie || g.l.extern || g.alleenLezen) return { ...fout('Uren vragen een persoonlijk bevoegd account.', 403), recht: 'project' };
    return { t };
  }
  function invoer(g, b, zonder) {
    if (!Number.isSafeInteger(b.minuten) || b.minuten < 1 || b.minuten > 1440) return fout('Registreer 1 tot 1440 hele minuten.');
    if (!V.datum(b.datum) || b.datum > dag()) return fout('Kies een geldige werkdatum, uiterlijk vandaag.');
    if (typeof b.factureerbaar !== 'boolean') return fout('Geef aan of de tijd factureerbaar is.');
    const reden = V.tekst(b.omschrijving, 500); if (!reden) return fout('Beschrijf het uitgevoerde werk.');
    const andere = Object.values(g.w.taken || {}).flatMap(t => t.urenlijst || [])
      .filter(r => r.lidId === g.l.id && r.datum === b.datum && r.id !== zonder && actief(r))
      .reduce((n, r) => n + minuten(r), 0);
    if (andere + b.minuten > 1440) return fout('De geregistreerde tijd voor deze persoon en dag komt boven 24 uur.', 409);
    return { minuten: b.minuten, uren: b.minuten / 60, datum: b.datum, factureerbaar: b.factureerbaar, omschrijving: reden };
  }
  function schrijf(g, b) {
    const d = bron(g, b); if (d.error) return d;
    const i = invoer(g, b); if (i.error) return i;
    if ((d.t.urenlijst || []).length >= 5000) return fout('Het bewaarlimiet voor deze taak is bereikt.', 429);
    const r = { ...i, id: crypto.randomUUID(), lidId: g.l.id, wie: g.l.naam, at: nu(), versie: 1,
      status: 'ingediend', historie: [], factuurRef: null };
    d.t.urenlijst = [...(d.t.urenlijst || []), r]; d.t.uren = totaal(d.t);
    log(g.w, g.l, 'uren-ingediend', d.t.id, r.id); save(); return { ok: true, regel: r, taak: { id: d.t.id, uren: d.t.uren } };
  }
  function wijzig(g, b) {
    const d = bron(g, b); if (d.error) return d;
    const r = (d.t.urenlijst || []).find(x => x.id === b.regelId);
    if (!r) return fout('Deze urenregel is niet gevonden. Oude regels zonder identiteit worden niet automatisch toegeschreven.', 404);
    if (r.versie !== b.versie) return fout('De urenregel is gewijzigd. Vernieuw eerst.', 409);
    if (r.factuurRef) return fout('Deze uren horen bij een factuur. Corrigeer eerst via de financiële eigenaar.', 409);
    if ((r.historie || []).length >= 100) return fout('Het correctielimiet voor deze regel is bereikt.', 429);
    let velden;
    if (b.handeling === 'correctie') {
      if (r.lidId !== g.l.id) return { ...fout('Alleen de oorspronkelijke schrijver corrigeert deze uren.', 403), recht: 'eigen-uren' };
      const i = invoer(g, b, r.id); if (i.error) return i;
      if (!V.tekst(b.reden, 500)) return fout('Leg de reden voor de correctie vast.');
      velden = { ...i, status: 'ingediend', beoordeeldDoor: null };
    } else if (['goedkeuren', 'afwijzen'].includes(b.handeling)) {
      if (!g.rechten.includes('geld.goedkeuren') || r.lidId === g.l.id) return { ...fout('Goedkeuring vraagt een andere bevoegde persoon.', 403), recht: 'geld.goedkeuren' };
      if (r.status !== 'ingediend') return fout('Deze uren zijn al beoordeeld.', 409);
      if (!V.tekst(b.reden, 500)) return fout('Motiveer de beoordeling.');
      velden = { status: b.handeling === 'goedkeuren' ? 'goedgekeurd' : 'afgewezen', beoordeeldDoor: g.l.id };
    } else return fout('Kies correctie, goedkeuren of afwijzen.');
    // Zonder id: het is een VERSIE en geen tweede regel. De opslag voegt lijsten
    // samen op id, en met een gedeeld id bleef van twee correcties er een over.
    const { historie, id, ...voor } = r;
    r.historie = [...(historie || []), { ...voor, gewijzigdDoor: g.l.id, gewijzigdOp: nu(), reden: V.tekst(b.reden, 500) }];
    Object.assign(r, velden, { versie: r.versie + 1 }); d.t.uren = totaal(d.t);
    if (b.handeling !== 'correctie' && meldLid) meldLid(g, r.lidId, b.handeling === 'goedkeuren' ? 'Uw uren zijn goedgekeurd' : 'Uw uren zijn afgekeurd',
      d.t.titel + ', ' + r.datum + (b.handeling === 'afwijzen' ? '. ' + V.tekst(b.reden, 200) + ' Corrigeer ze bij de taak.' : '.'));
    log(g.w, g.l, 'uren-' + b.handeling, d.t.id, r.id); save(); return { ok: true, regel: r, taak: { id: d.t.id, uren: d.t.uren } };
  }
  return { schrijf, wijzig };
};
module.exports.totaal = totaal;
