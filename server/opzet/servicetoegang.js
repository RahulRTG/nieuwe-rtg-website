/* Servicehandelingen per melder, organisatie, balie, bord en onderzoeker.
   Machtiging, bevestiging en menselijke overname blijven bij hun bestaande
   domeineigenaar. De browserfoutingang krijgt alleen een meldhandeling. */
'use strict';
function servicedienst(lees, namen, waarden = []) {
  const uit = Object.fromEntries(namen.map(naam => [naam, (...args) => {
    const bron = lees();
    if (!bron || !Object.hasOwn(bron, naam) || typeof bron[naam] !== 'function')
      throw new Error('Servicedienst is niet beschikbaar: ' + naam);
    return Reflect.apply(bron[naam], bron, args);
  }]));
  for (const naam of waarden) Object.defineProperty(uit, naam, {
    enumerable: true, get() { return lees()[naam]; }
  });
  return Object.freeze(uit);
}
module.exports = bronnen => Object.freeze({
  hulpOnderzoek: Object.freeze({
    serviceZaken: Object.freeze({ ...servicedienst(bronnen.serviceZaken, ["vind","rahulControle"]), rahul: servicedienst(() => bronnen.serviceZaken().rahul, ["advies","concept"]) }),
    serviceLoop: servicedienst(bronnen.serviceLoop, ["rahulAdvies"])
  }),
  hulpBorden: Object.freeze({
    serviceFoutsignaal: servicedienst(bronnen.serviceFoutsignaal, ["koppel","lijst","tel"])
  }),
  hulpBalie: Object.freeze({
    serviceKlacht: servicedienst(bronnen.klacht, ["balieKlachtRij","balieKlachtGeld"]),
    serviceZaken: servicedienst(bronnen.serviceZaken, ["dossier","lijst","tel"]),
    serviceLoop: servicedienst(bronnen.serviceLoop, ["bericht","eigenaar","koppel","stand","weeg"]),
    serviceMachtiging: servicedienst(bronnen.serviceMachtiging, ["lijst","tekenBij","tel","trekIn","magNu"]),
    serviceBevestiging: servicedienst(bronnen.serviceBevestiging, ["lijst","metCode","vraag"]),
    serviceKeuzes: (...args) => bronnen.serviceKeuzes()(...args),
    serviceFoutsignaal: servicedienst(bronnen.serviceFoutsignaal, ["bijScherm"]),
    serviceGesprek: servicedienst(bronnen.serviceGesprek, ["eind","neem","rij","signaal"])
  }),
  hulpOrganisatie: Object.freeze({
    serviceZaken: servicedienst(bronnen.serviceZaken, ["dossier","lijst","open","vind"]),
    serviceLoop: servicedienst(bronnen.serviceLoop, ["bericht","mensVraag"]),
    serviceBevestiging: servicedienst(bronnen.serviceBevestiging, ["bevestig","toon","voorLid","weiger"], ["MINUTEN"]),
    serviceKeuzes: (...args) => bronnen.serviceKeuzes()(...args),
    serviceMens: servicedienst(bronnen.serviceMens, ["overnameZaak"]),
    servicePersoonlijk: servicedienst(bronnen.servicePersoonlijk, ["stand"])
  }),
  hulpMelder: Object.freeze({
    serviceKlacht: servicedienst(bronnen.klacht, ["lidKlachtOpen","lidKlachtBezwaar","lidKlachten"]),
    serviceZaken: servicedienst(bronnen.serviceZaken, ["dossier","lijst","open","vind"]),
    serviceLoop: servicedienst(bronnen.serviceLoop, ["bericht","mensVraag"]),
    serviceBevestiging: servicedienst(bronnen.serviceBevestiging, ["bevestig","toon","voorLid","weiger"], ["MINUTEN"]),
    serviceKeuzes: (...args) => bronnen.serviceKeuzes()(...args),
    serviceMens: servicedienst(bronnen.serviceMens, ["overname"]),
    servicePersoonlijk: servicedienst(bronnen.servicePersoonlijk, ["stand"]),
    serviceGesprek: servicedienst(bronnen.serviceGesprek, ["bel","eind","magBellen","mijne","signaal"])
  }),
  hulpBrowserFout: Object.freeze({ meld(gemeld) {
    const bron = bronnen.serviceFoutsignaal();
    if (bron) return bron.meld(gemeld);
  } })
});
