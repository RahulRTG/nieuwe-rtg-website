/* Actorafhankelijk aanvraagbeeld. Reacties, resultaat en verloop
   worden bij iedere lezing opnieuw op eigendom en zaakcode begrensd. */
'use strict';
module.exports = ({ levensloop }) => {
  function publiek(a, actor) {
    const eigen = actor.key === a.key;
    return { id: a.id, wat: a.wat, verdieping: a.verdieping, plek: a.plek.stad,
      wanneer: a.wanneer, budget: a.budget, offerteId: a.offerteId || null, boekingRef: a.boekingRef || null, status: levensloop.verlopen(a) ? 'verlopen' : a.status,
      statusLabel: levensloop.verlopen(a) ? 'Verlopen' : ({ open: 'Wacht op reacties', gegund: 'Wacht op behandeling',
        in_behandeling: 'In behandeling', afgerond: 'Antwoord ontvangen', gesloten: 'Ingetrokken' }[a.status] || a.status),
      van: eigen ? 'u' : a.codename, eigenaar: levensloop.eigenaar(a)?.zaak || null,
      versie: levensloop.versie(a), acties: levensloop.acties(a, actor),
      resultaat: eigen || levensloop.eigenaar(a)?.code === actor.code ? a.resultaat || null : null, verloop: (a.verloop || []).filter(v => eigen || v.door === actor.code || v.door === 'lid'),
      reacties: (a.reacties || []).filter(r => eigen || r.code === actor.code).map(r => ({
        code: r.code, zaak: r.zaak, tekst: r.tekst, prijs: r.prijs, bovenBudget: !!(a.budget && r.prijs > a.budget), at: r.at,
        gekozen: !!r.gekozen, ingetrokken: !!r.ingetrokken
      })), aantalReacties: (a.reacties || []).filter(r => !r.ingetrokken).length, at: a.at, bij: a.bij || a.at };
  }
  return { publiek };
};
