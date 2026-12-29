/* De oorspronkelijke medische intake is de enige inhoudsbron. Boekingen
   dragen uitsluitend de toestemming-id en revisie; geen tweede dossier.
   Persoonlijke bevoegdheid wordt vóór deze bron door de agenda gecontroleerd.
   Een aangesloten kluis is de enige bron voor records met een kluisverwijzing. */
'use strict';
module.exports = ({ intakeActief, intakesleutel, healthVault }) => {
  function lees(deling, key) {
    // Een opslagmigratie verleent nooit opnieuw toestemming. Ook een foutief
    // gekozen migratiestatus blijft dicht; alleen een nieuwe deling heeft geen vlag.
    if (!deling || deling.key !== key || Object.hasOwn(deling, 'migratieGeblokkeerd')) return null;
    if (Object.hasOwn(deling, 'vaultRef')) {
      try {
        const tekst = healthVault.lees(deling.vaultRef, { key, aanbiederId: deling.aanbiederId,
          intakeId: deling.id, versie: deling.versie });
        return typeof tekst === 'string' ? tekst : null;
      } catch (e) { return null; }
    }
    if (typeof deling.medisch !== 'string' ||
        !deling.medisch.startsWith(intakesleutel.MERK)) return null;
    return intakesleutel.open(deling.medisch, 'intake|' + deling.id + '|' + key);
  }
  function voorBoeking(boeking) {
    if (!boeking.intakeId || !Number.isSafeInteger(boeking.intakeVersie)) return null;
    const deling = intakeActief(boeking.key, boeking.aanbiederId);
    if (!deling || deling.id !== boeking.intakeId ||
        (deling.versie || 1) !== boeking.intakeVersie) return null;
    return lees(deling, boeking.key);
  }
  return { lees, voorBoeking };
};
