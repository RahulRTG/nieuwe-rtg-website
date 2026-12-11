/* De toelating van een meldcode-dossier. Machtiging en bronherkomst worden
   gecontroleerd voordat het nieuwe dossier wordt opgeslagen. Stapovergangen
   en afweging blijven bij meldcode.js; herkomst heeft één eigenaar. */
'use strict';
module.exports = ({ nu, rid, schoon, S, audit, wie, poort, save }, { HERK, AARD, beeld }) => {
  function open(req, b) {
    b = b || {};
    const w = wie(req);
    const g = poort(w, b.stad, 'casus.beheren', 'individual_cases');
    if (!g.ok) return g;
    const betreft = schoon(b.betreft, 200);
    if (betreft.length < 5) return { status: 400, error: 'Wie of wat betreft het? Een codenaam of een korte, feitelijke aanduiding.' };
    /* De aard bepaalt of dit uberhaupt een meldcode-dossier is. Zie AARD boven:
       de weigering stuurt niemand weg maar wijst de goede rails aan. */
    let aard = String(b.aard || '');
    /* Bij een omzetting uit een beschermzaak wordt de aard hieronder gezet uit
       de zaak zelf; dan hoeft (en mag) hij niet in het verzoek te staan. */
    if (!b.beschermzaakId && !AARD.includes(aard)) {
      return { status: 400, error: 'Waar gaat dit over: huiselijk-geweld of kindermishandeling? De meldcode geldt ' +
        'voor die twee. Gaat het om uitbuiting, mensenhandel, stalking door iemand buiten de huiselijke kring, of ' +
        'geweld dat daar niet onder valt, open dan een BESCHERMZAAK (/api/rtfos/bescherming/open): daar loopt de ' +
        'route niet via Veilig Thuis en past deze vijfstappenketen niet.' };
    }
    /* Waar dit dossier vandaan komt staat in ./meldcode-herkomst.js: een
       hulpvraag of een beschermzaak, en in beide gevallen reist er een CODENAAM
       mee en verder niets. Zie de kop daar. */
    let codenaam = null, uitZaak = null;
    if (b.casusId) {
      const h = HERK.vanCasus(b.casusId, g.stad.id);
      if (!h.ok) return h;
      codenaam = h.codenaam;
    }
    if (b.beschermzaakId) {
      const h = HERK.vanBeschermzaak(b.beschermzaakId, g.stad.id);
      if (!h.ok) return h;
      codenaam = h.codenaam;
      uitZaak = String(b.beschermzaakId);
      /* DE AARD KOMT UIT DE ZAAK EN NIET UIT HET VERZOEK. Zou hij hier
         meegestuurd mogen worden, dan is de grendel van de herkomst een
         formaliteit: je kiest gewoon "huiselijk-geweld" en de zaak volgt. */
      aard = h.aard;
    }
    const m = { id: rid(), stad: g.stad.id, betreft, aard, casusCodenaam: codenaam,
      uitBeschermzaak: uitZaak,
      aandachtsfunctionaris: schoon(b.aandachtsfunctionaris, 60) || null,
      status: 'open', stappen: [], weging: null, besluit: null,
      uitkomst: null, gesloten: null, door: w.key, at: nu() };
    S().meldcodes.push(m);
    audit(w.key, 'meldcode.geopend', m.id, betreft);
    save();
    return { ok: true, dossier: beeld(m),
      melding: 'Dossier geopend. Stap 1 is signaleren: schrijf feitelijk op wat u ziet, zonder duiding.' };
  }

  return open;
};
