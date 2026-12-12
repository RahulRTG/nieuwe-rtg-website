'use strict';
/* Een sollicitatieaanname kan na teamactivatie opnieuw binnenkomen. De bron
   wordt vóór activatie vastgelegd; het dienstverband en zijn bronbewijs landen
   samen in Concern. Ook een beëindigde arbeidsrelatie houdt dat bewijs. */
module.exports = ({ opslag, bewerkCollectie, vestigingVanUnit, tijdVandaag,
  employmentNieuw, employmentVind, employmentAlle }) => {
  const nee = reden => ({ gemaakt: false, reden });
  const rolVan = rol => String(rol || '').trim().slice(0, 80) || 'Medewerker';
  function dienstverbandBronVoorAanname({ zaak, persoon, rol }) {
    const v = vestigingVanUnit(zaak);
    const bron = { zaak, persoon, rol: rolVan(rol), van: tijdVandaag() };
    if (!v || v.gesloten) return { ...bron,
      reden: 'Bij deze aanname was geen open vestiging met werkgever bekend. Laat de eigenaar het dienstverband in RTG Concern beoordelen.' };
    return { ...bron, entiteit: v.entiteit, vestiging: v.id };
  }
  function herstel({ zaak, persoon, rol, aanname }) {
    const b = aanname && aanname.bron;
    if (!aanname || !/^sinv-[0-9a-f]{16}$/.test(aanname.id || '') || !b ||
        b.zaak !== zaak || b.persoon !== persoon || b.rol !== rolVan(rol) ||
        !/^user-[1-9]\d*$/.test(persoon || '') || !/^\d{4}-\d{2}-\d{2}$/.test(b.van || ''))
      return nee('De oorspronkelijke aannamebron past niet bij deze persoon, zaak of functie.');
    if (b.reden) return nee(b.reden);
    if (!b.entiteit || !b.vestiging) return nee('De oorspronkelijke werkgever ontbreekt.');
    if (typeof bewerkCollectie !== 'function') return nee('Dienstverbandherstel vereist een duurzame collectietransactie.');
    if (typeof aanname.controleer !== 'function') return nee('De actuele personeelsclaim kan niet worden gecontroleerd.');
    const bron = { zaak, persoon, rol: b.rol, van: b.van, entiteit: b.entiteit, vestiging: b.vestiging };
    // Werving beoordeelt haar eigen bron onder hetzelfde slot als de nieuwe
    // arbeidsrelatie. Intrekken kan niet tussen deze toets en de commit vallen.
    return bewerkCollectie({ concern: 'kaart', staffInvites: 'kaart' }, w => opslag.onder(w.concern, () => {
      if (aanname.controleer(w.staffInvites) !== true)
        return nee('De personeelsclaim is gewijzigd of niet meer geldig. Er is geen dienstverband toegevoegd.');
      const oud = employmentAlle().find(e => (e.aannamebronnen || []).some(x => x.id === aanname.id));
      if (oud) {
        const bewijs = oud.aannamebronnen.find(x => x.id === aanname.id);
        if (JSON.stringify(bewijs.bron) !== JSON.stringify(bron))
          return nee('Deze aanname is al aan een andere bron gebonden.');
        return { gemaakt: false, bestond: true, herhaald: true, employment: oud.id,
          entiteit: oud.entiteit, vestiging: oud.vestiging, beeindigd: !!oud.beeindigd };
      }
      const v = vestigingVanUnit(zaak);
      if (!v || v.gesloten || v.id !== bron.vestiging || v.entiteit !== bron.entiteit)
        return nee('De werkgever of vestiging is gewijzigd. Laat de eigenaar de oorspronkelijke aanname beoordelen.');
      const r = employmentNieuw({ persoon, entiteit: bron.entiteit, vestiging: bron.vestiging,
        rol: bron.rol, van: bron.van });
      if (!r || (!r.ok && !(r.status === 409 && r.employment)))
        return nee(r && r.error || 'Het dienstverband kon niet worden gemaakt.');
      const e = employmentVind(r.employment.id);
      e.aannamebronnen = e.aannamebronnen || [];
      e.aannamebronnen.push({ id: aanname.id, bron });
      return { gemaakt: !!r.ok, ...(r.ok ? {} : { bestond: true }),
        employment: e.id, entiteit: e.entiteit, vestiging: e.vestiging };
    }), { duurzaam: true });
  }
  return { dienstverbandBronVoorAanname, herstel };
};
