/* RTG CONCERN (kern/concern): het dak boven de onderneming (CONCERN.md), uit
   ./kernlaag4b.js geknipt toen die over de 10 kB-grens stond en het dienstverband
   er een leesweg bij kreeg -- over de grens mag je repareren, niet uitbreiden.

   Hangt DIRECT ACHTER de onderneming en die volgorde is niet vrij:
   entiteitOnderneming() wijst een bestaande onderneming aan. Andersom leest de
   onderneming niets van het concern -- de oude weg blijft dus werken zonder dat
   er ooit een entiteit bestaat. */
'use strict';

module.exports = function bindConcern(kern, hulp) {
  const { db, save, crypto, schoon, findSupplier, bewerkCollectie } = hulp;
  const concern = require('../kern/concern')({ db, save, crypto, schoon, findSupplier, bewerkCollectie,
    // Discovery leest de onderneming van de aanvrager (./voorstel.js)
    ondernemingVind: kern.ondernemingVind,
    // het dienstverband leest een ledensleutel ook als codenaam (employment-wie.js)
    codenaamVan: (x) => kern.codenaamVan(x) });
  // Een afnemer krijgt dezelfde bevoegdheden als voorheen, zonder toegang tot de opslagcontext.
  const gevel = namen => Object.freeze(Object.fromEntries(namen.map(naam => {
    if (typeof concern[naam] !== 'function') throw new Error('Concern mist ' + naam);
    return [naam, concern[naam]];
  })));
  kern.concern = gevel([
    'concernBelangen', 'concernBoom', 'concernDiscovery', 'concernDiscoveryNeem',
    'concernFusieBeeld', 'concernFusieDoe', 'concernGeraaktDoorVerloop', 'concernHangtAan',
    'concernImpact', 'concernLaunch', 'concernMagTekenen', 'concernNieuw',
    'concernOffboardingBeeld', 'concernOffboardingDoe', 'concernOpnameHerstel', 'concernOpnameMaak',
    'concernOpnames', 'concernOvername', 'concernOverzicht', 'concernReadiness',
    'concernUbo', 'concernZet', 'dienstverbandInhaal', 'employmentBeeindig',
    'employmentNieuw', 'employmentOpDatum', 'employmentOrganigram', 'employmentVanEntiteit',
    'employmentVanPersoon', 'employmentVind', 'employmentZet', 'entiteitBeeld',
    'entiteitGeschiedenis', 'entiteitNieuw', 'entiteitOnderneming', 'entiteitRegistratie',
    'entiteitOverzicht', 'entiteitVanEigenaar', 'entiteitVerwijder', 'entiteitVind', 'kwalificatieZet',
    'kwalificatiesVan', 'scopeFunctiescheiding', 'scopeMag', 'tijdBeeindig',
    'tijdDuid', 'tijdOpDatum', 'tijdZet', 'uitnodigingAccepteer',
    'uitnodigingBulk', 'uitnodigingBulkVerstuur', 'uitnodigingIntrek', 'uitnodigingNieuw',
    'uitnodigingRoteer', 'uitnodigingVanEntiteit', 'uitnodigingVind', 'vestigingAlleVanEntiteit',
    'vestigingBeeld', 'vestigingKoppelkeuzes', 'vestigingZaakVoorstel', 'vestigingNieuw',
    'vestigingSluit', 'vestigingUnit', 'vestigingUnitLos', 'vestigingVind',
    'voorstelBevestig', 'voorstelLees', 'werkOverzicht'
  ]);
  kern.concernWerk = gevel(['concernMagTekenen', 'employmentVanPersoon', 'employmentVind', 'entiteitVind', 'scopeMag', 'vestigingVanEntiteit', 'vestigingBeeld']);
  kern.concernLeerhuis = gevel(['employmentVanPersoon', 'entiteitVind']);
  kern.concernPlanning = gevel(['vestigingVanUnit', 'employmentVanPersoon']);
  // Deze bestaande enkelvoudige bruggen houden hun eigen beperkte domeintoelating.
  kern.dienstverbandToets = concern.dienstverbandToets;
  kern.dienstverbandUitAanname = concern.dienstverbandUitAanname;
  kern.dienstverbandBronVoorAanname = concern.dienstverbandBronVoorAanname;
};
