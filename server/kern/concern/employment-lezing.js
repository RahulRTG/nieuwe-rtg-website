/* Dienstverbanden lezen naar persoon, organisatie, vestiging en datum.
   De mutaties en identiteitstoets blijven bij de bestaande eigenaren. */
'use strict';
module.exports = ({ tijdVandaag, entiteitVind, vestigingVind, SOORTEN, DATUM, loopt, wie, bak, codenaamVan }) => {
  /* ---- lezen ---- */
  // Wat een mens op het scherm leest: de codenaam, en nooit een kale ledensleutel als het anders kan.
  const roepnaam = (p) => { try { return (codenaamVan && codenaamVan(p)) || p; } catch (e) { return p; } };
  function beeld(e) {
    const d = tijdVandaag();
    const ent = entiteitVind(e.entiteit);
    const v = e.vestiging ? vestigingVind(e.vestiging) : null;
    return { id: e.id, persoon: e.persoon, naam: roepnaam(e.persoon),
      entiteit: e.entiteit, vestiging: e.vestiging,
      vestigingNaam: v ? v.naam : null,
      afdeling: e.afdeling, rol: e.rol,
      soort: e.soort, soortLabel: SOORTEN[e.soort].label, telt: SOORTEN[e.soort].telt,
      leidinggevende: e.leidinggevende || null,
      van: e.van, tot: e.tot,
      actief: loopt(e, d),
      /* Een dienstverband dat nog moet beginnen is niet hetzelfde als een dat is
         afgelopen, en allebei zijn ze "niet actief". Wie dat verschil niet
         toont, laat iemand zoeken naar een fout die er niet is. */
      stand: loopt(e, d) ? 'loopt' : (e.van > d ? 'begint nog' : 'beëindigd'),
      bestaatEntiteit: !!ent };
  }

  const vanPersoon = (persoon, ookOud) => { const z = wie(persoon);
    return Object.values(bak()).filter(e => z.has(e.persoon) && (ookOud || loopt(e, tijdVandaag()))).map(beeld); };

  const vanEntiteit = (entiteitId, ookOud) => Object.values(bak())
    .filter(e => e.entiteit === entiteitId && (ookOud || loopt(e, tijdVandaag())))
    .map(beeld);

  const vanVestiging = (vestigingId, ookOud) => Object.values(bak())
    .filter(e => e.vestiging === vestigingId && (ookOud || loopt(e, tijdVandaag())))
    .map(beeld);

  /* Wie werkte hier op een gegeven dag -- de tijdmachine voor mensen. */
  const opDatum = (entiteitId, datum) => {
    const d = DATUM.test(String(datum)) ? datum : tijdVandaag();
    return Object.values(bak()).filter(e => e.entiteit === entiteitId && loopt(e, d)).map(beeld);
  };

  return { beeld, vanPersoon, vanEntiteit, vanVestiging, opDatum };
};
