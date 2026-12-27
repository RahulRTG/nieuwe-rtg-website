/* Koppeltoets en voorstel voor een zaak bij een vestiging.
   Alleen de bestaande schrijver wijzigt de koppeling na het beoordeelde voorstel. */
'use strict';
module.exports = ({ findSupplier, plek, entiteitVind, bedrijfsprofiel, db }) => {
  const eigenaarVan = (v) => (entiteitVind(v.entiteit) || {}).eigenaar;
  const profiel = (v) => bedrijfsprofiel({ db, findSupplier: plek.bron(v) }, v);

  /* Eerst het bewijs, dan pas of de plek vrij is: wie geen beheerder is, hoort altijd
     hetzelfde, of de zaak nu ergens aan hangt of niet. */
  function koppelFout(v, code, magKoppelen) {
    if (v.gesloten) return { status: 409, error: 'Een gesloten vestiging kan geen nieuwe activiteit opnemen.' };
    const s = findSupplier(code);
    if (!s) return { status: 404, error: 'Deze zaak bestaat niet.' };
    if (typeof magKoppelen !== 'function' || magKoppelen(s.code) !== true) {
      return { status: 403, error: 'Deze zaak is niet van u.',
        uitleg: 'Aanwijzen kan met een zaak waar u nu als beheerder in het personeelsregister staat.' };
    }
    const bezet = plek.vanUnit(s.code, v.id);
    if (bezet) {
      return { status: 409, error: 'Deze zaak hoort al bij een andere vestiging.',
        uitleg: 'Een zaak draait op één plek. ' + (eigenaarVan(bezet) === eigenaarVan(v)
          ? 'Verplaatsen doet u door haar daar los te maken en hier aan te wijzen.'
          : 'Een andere beheerder koppelde haar aan een vestiging van zijn of haar eigen bedrijf, en kan die koppeling daar losmaken.') };
    }
    return null;
  }

  // Dezelfde bron en koppelpoort als de schrijver, zonder opslag of bronmutatie.
  function vestigingZaakVoorstel(v, b, magKoppelen) {
    if (!b || !['koppelen', 'losmaken'].includes(b.actie))
      return { status: 400, error: 'Kies koppelen of losmaken.' };
    const huidig = profiel(v);
    if (!b.profielVersie) return { status: 428, error: 'Lees eerst het actuele vestigingsprofiel.' };
    if (b.profielVersie !== huidig.versie)
      return { status: 409, error: 'De vestiging is gewijzigd. Beoordeel een nieuw voorstel.' };
    const code = String(b.code || '').toUpperCase();
    if (b.actie === 'koppelen') {
      const fout = koppelFout(v, code, magKoppelen);
      if (fout) return fout;
    } else if (!(v.units || []).includes(code)) {
      return { status: 404, error: 'Deze zaak hangt niet aan deze vestiging.' };
    }
    const units = b.actie === 'koppelen' ? [...new Set([...(v.units || []), code])]
      : (v.units || []).filter(c => c !== code);
    const voorstel = profiel({ ...v, units });
    const verschil = {
      activiteitenToegevoegd: voorstel.activiteiten.filter(a => !huidig.activiteiten.some(h => h.id === a.id)),
      activiteitenVerwijderd: huidig.activiteiten.filter(a => !voorstel.activiteiten.some(n => n.id === a.id)),
      capabilitiesToegevoegd: voorstel.kandidaatCaps.filter(c => !huidig.kandidaatCaps.includes(c)),
      capabilitiesVerwijderd: huidig.kandidaatCaps.filter(c => !voorstel.kandidaatCaps.includes(c))
    };
    return { ok: true, preview: true, geactiveerd: false, code, actie: b.actie,
      huidig, voorstel, verschil, nietBeoordeeld: ['personeel', 'lopende verplichtingen',
        'vergunningen', 'rolbevoegdheden', 'operationele inrichting'] };
  }

  return { koppelFout, vestigingZaakVoorstel };
};
