'use strict';
/* Een vergelijking op de bestaande bedrijfsregels, nooit een activatiepad.
   Alleen de handmatige aanvulling wordt gesimuleerd: echte middelen, mensen,
   genres en rechten worden niet uit een browserverzoek overgenomen. */
module.exports = ({ db, VORMEN, profielVan }) => (zaak, body) => {
  if (!zaak) return { error: 'Een eigen bedrijfscontext is vereist.', status: 403 };
  const b = body || {};
  if (typeof b !== 'object' || Array.isArray(b) ||
      Object.keys(b).some(k => !['profielVersie', 'extraVormen'].includes(k)))
    return { error: 'Alleen profielVersie en extraVormen zijn toegestaan.', status: 400 };
  const extra = b.extraVormen;
  if (!Array.isArray(extra) || extra.length > Object.keys(VORMEN).length ||
      extra.some(id => typeof id !== 'string' || !Object.hasOwn(VORMEN, id)) ||
      new Set(extra).size !== extra.length)
    return { error: 'Kies iedere bekende werkvorm hoogstens eenmaal.', status: 400 };
  if (typeof b.profielVersie !== 'string' || !b.profielVersie)
    return { error: 'Lees eerst de actuele profielVersie van uw bedrijf.', status: 428 };
  const huidig = profielVan(db, zaak);
  if (b.profielVersie !== huidig.versie)
    return { error: 'Het bedrijfsprofiel is gewijzigd. Lees het opnieuw voor een nieuw voorstel.', status: 409 };
  const voorstel = profielVan(db, { ...zaak,
    settings: { ...zaak.settings, extraVormen: [...extra] } });
  const oud = new Map(huidig.activiteiten.map(a => [a.id, a]));
  const nieuw = new Map(voorstel.activiteiten.map(a => [a.id, a]));
  const verschil = {
    activiteitenToegevoegd: [...nieuw.keys()].filter(id => !oud.has(id)),
    activiteitenVerwijderd: [...oud.keys()].filter(id => !nieuw.has(id)),
    activiteitenGewijzigd: [...nieuw.keys()].filter(id => oud.has(id) &&
      JSON.stringify(oud.get(id)) !== JSON.stringify(nieuw.get(id))),
    capabilitiesToegevoegd: voorstel.kandidaatCaps.filter(id => !huidig.kandidaatCaps.includes(id)),
    capabilitiesVerwijderd: huidig.kandidaatCaps.filter(id => !voorstel.kandidaatCaps.includes(id))
  };
  return { ok: true, preview: true, geactiveerd: false, huidig, voorstel, verschil,
    nietBeoordeeld: ['vergunningen', 'persoonseisen', 'abonnement', 'rolbevoegdheden',
      'operationele inrichting', 'openstaande verplichtingen'],
    uitleg: 'Dit voorstel verandert niets. Afgeleide activiteiten blijven bestaan zolang hun bron bestaat. Activering en stoppen vragen aparte controle bij de bestaande domeineigenaar.' };
};
