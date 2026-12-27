/* Aanvullende grens voor medische inhoud, niet voor de administratieve agenda.
   De sessiepoort bewijst het dienstverband; hier tellen de toegewezen mens en
   diens actuele stukken. Een manager-/eigenaarsrol is geen medisch recht.
   Voorlopig alleen BIG: andere beroepsgroepen vragen een beoordeeld profiel.
   Dit is geen inhoudelijke BIG-verificatie of klinische productievrijgave. */
'use strict';
module.exports = ({ demoAanbod = false, persoonseis }) => (aanbieder, boeking, actor) => {
  if (demoAanbod === true) return true; // uitsluitend de bestaande lokale demo-opstelling
  const idGeldig = id => typeof id === 'string' && id.trim().length > 0;
  if (!boeking || !actor || !Number.isSafeInteger(actor.lid) || actor.lid < 1 || !persoonseis ||
      !aanbieder || !idGeldig(aanbieder.id) || !idGeldig(boeking.behandelaarId) ||
      aanbieder.id !== boeking.aanbiederId || !Array.isArray(aanbieder.behandelaars)) return false;
  // Ontbrekende of dubbele ids bewijzen geen eenduidige casustoewijzing.
  const matches = aanbieder.behandelaars.filter(b => b && b.id === boeking.behandelaarId);
  if (matches.length !== 1 || matches[0].lid !== actor.lid) return false;
  try {
    const persoon = persoonseis.persoonVanActor(actor);
    return !!persoon && persoonseis.heeftStuk(persoon, 'identiteit').ok === true &&
      persoonseis.heeftStuk(persoon, 'big').ok === true;
  } catch (_) { return false; }
};
