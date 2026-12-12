'use strict';
const V = require('./praktijk-vorm');
const STANDEN = ['vraag', 'voorstel', 'afgewezen', 'bevestigd', 'ingepland', 'uitgevoerd', 'afgerond', 'geannuleerd'];
function lees(w, p, taken, vandaag, index) {
  const x = V.details(w, p), open = taken.filter(t => t.kolom !== 'klaar' && !t.geannuleerd);
  const signalen = [], voeg = (code, tekst, rang = 2) => signalen.push({ code, tekst, rang });
  const gesloten = ['afgerond', 'geannuleerd'].includes(x.stand);
  const geblokkeerd = open.filter(t => (t.wachtOp || []).some(id => {
    const bron = V.pak(w.taken, id); return !bron || bron.kolom !== 'klaar';
  }));
  const teLaat = open.filter(t => V.datum(t.deadline) && t.deadline < vandaag);
  if (!gesloten) {
    if (geblokkeerd.length) voeg('afhankelijkheid', geblokkeerd.length + ' taak/taken wachten op een voorganger of ontbrekende bron.', 0);
    if (teLaat.length) voeg('deadline', teLaat.length + ' open taak/taken voorbij de uitvoerdatum.', 1);
    const leverancier = open.filter(t => ['aangevraagd', 'onbekend', 'annulering-gevraagd'].includes(t.externeAfspraak?.stand));
    if (leverancier.length) voeg('leverancier', leverancier.length + ' leveranciersafspraak/afspraken vragen bevestiging.', 0);
    if (['vraag', 'afgewezen'].includes(x.stand)) voeg('voorstel', 'Maak of herzie het voorstel.');
    if (x.stand === 'voorstel') voeg('akkoord', 'Het voorstel wacht op een klantbesluit.');
    if (x.stand === 'bevestigd') voeg('plannen', 'Bevestigd werk heeft nog geen uitvoerplanning.');
    if (x.stand === 'uitgevoerd') voeg('administratie', 'Uitvoering is vastgelegd; de administratieve afronding ontbreekt.');
  }
  const geschreven = taken.flatMap(t => t.urenlijst || []);
  const uren = taken.reduce((n, t) => n + (Number.isFinite(t.uren) && t.uren >= 0 ? t.uren : 0), 0);
  return { id: p.id, naam: p.naam, klant: V.pak(w.klanten, x.klantId)?.naam || 'Relatie verwijderd',
    stand: x.stand, versie: x.versie, datum: x.datum || null, locatie: x.locatie || null, factuurRef: x.factuurRef || null,
    bron: { werkruimte: w.code, soort: 'project', id: p.id, kansId: p.praktijkRef, versie: x.versie },
    praktijkOffset: Math.floor(index / 50) * 50,
    taken: { totaal: taken.filter(t => !t.geannuleerd).length, open: open.length,
      klaar: taken.filter(t => !t.geannuleerd && t.kolom === 'klaar').length,
      geblokkeerd: geblokkeerd.length, teLaat: teLaat.length,
      uren: geschreven.length || uren > 0 ? uren : null,
      factureerbaar: geschreven.filter(r => r.status === 'goedgekeurd' && r.factureerbaar && !r.factuurRef && r.lidId && r.beoordeeldDoor)
        .map(r => ({ id: r.id, datum: r.datum, minuten: r.minuten, omschrijving: r.omschrijving })) },
    signalen, geld: null };
}
module.exports = { lees, STANDEN };
