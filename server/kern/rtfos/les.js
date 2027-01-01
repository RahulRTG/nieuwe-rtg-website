/* Foundation OS, deel "les": wat een gestopte poging achterlaat.

   Stoppen vroeg geen reden, dus verdween wat een poging leerde (VERDER.md
   par. 3). Nu hoort er een reden bij, zoals het Living Lab die al eist.

   DE GRAAD IS ALTIJD "vermoed" en staat niet in het verzoek: wie stopt weet wat
   er gebeurde en vermoedt waarom. Kennis wordt het pas in het leerhuis, na een
   voorstel, een bron en een tweede mens. Delen met andere steden is een keuze
   en staat standaard uit. */
'use strict';

module.exports = (ctx) => {
  const { nu, schoon, S } = ctx;

  function maak(b, door) {
    b = b || {};
    const reden = schoon(b.reden, 600);
    if (reden.length < 10) return { status: 400, error: 'Waarom stopt dit project? Zonder reden maakt de volgende dezelfde fout. Schrijf geen namen op.' };
    return { ok: true, les: { reden, oorzaak: schoon(b.oorzaak, 600) || null, graad: 'vermoed',
      gedeeld: b.delen === true, door, at: nu() } };
  }

  /* De lessen van EEN stad, voor het leerhuis van die stad. Zonder wie er
     stopte: het gaat om de poging en niet om de mens. */
  function vanStad(stadId) {
    return S().projecten.filter(p => p.stad === String(stadId || '') && p.status === 'gestopt' && p.les)
      .slice(-100).reverse().map(p => ({ soort: 'buurtproject', id: p.id, naam: p.naam,
        reden: p.les.reden, oorzaak: p.les.oorzaak, graad: p.les.graad, at: p.les.at }));
  }

  return { maak, vanStad };
};
