/* RTG CONCERN (kern/concern): het dak boven de onderneming (CONCERN.md), uit
   ./kernlaag4b.js geknipt toen die over de 10 kB-grens stond en het dienstverband
   er een leesweg bij kreeg -- over de grens mag je repareren, niet uitbreiden.

   Hangt DIRECT ACHTER de onderneming en die volgorde is niet vrij:
   entiteitOnderneming() wijst een bestaande onderneming aan. Andersom leest de
   onderneming niets van het concern -- de oude weg blijft dus werken zonder dat
   er ooit een entiteit bestaat. */
'use strict';

module.exports = function bindConcern(kern, hulp) {
  const { db, save, crypto, schoon, findSupplier, bewerkCollectie, accounts } = hulp;
  const concern = require('../kern/concern')({ db, save, crypto, schoon, findSupplier, bewerkCollectie,
    // Discovery leest de onderneming van de aanvrager en de zaak waar hij NU beheerder is (./discovery.js)
    ondernemingVind: kern.ondernemingVind, ondernemingZaak: kern.ondernemingZaak,
    /* Is dit account NU beheerder van die zaak? Dezelfde vraag als bij de onderneming
       (./ondernemingslaag.js). Zonder haar telt geen enkele zaak mee op een vestiging. */
    beheertZaak: (code, key) => require('../bedrijf/zaakketen').beheertZaak(accounts, code, key),
    // het dienstverband leest een ledensleutel ook als codenaam (employment-wie.js)
    codenaamVan: (x) => kern.codenaamVan(x),
    /* Wat er van BUITEN het concern aan een entiteit hangt (kern/concern/buiten.js).
       LUI gelezen: de bank (./kernlaag4c.js) en het Werk OS (routes/bedrijf.js)
       komen na deze laag. Ontbreekt er een, dan weet het concern het niet. */
    rekeningVan: () => kern.entiteitRekening,
    werkruimteLaag: () => kern.bedrijf });
  // Een afnemer krijgt dezelfde bevoegdheden als voorheen, zonder toegang tot de opslagcontext.
  const gevel = namen => Object.freeze(Object.fromEntries(namen.map(naam => {
    if (typeof concern[naam] !== 'function') throw new Error('Concern mist ' + naam);
    return [naam, concern[naam]];
  })));
  kern.concern = gevel([
    'concernBelangen', 'concernBoom', 'concernDiscovery', 'concernDiscoveryNeem',
    'concernFusieBeeld', 'concernFusieDoe', 'concernGeraaktDoorVerloop', 'concernHangtAan',
    'concernImpact', 'concernLaunch', 'concernMagTekenen', 'concernNieuw',
    'concernGelijkloop', 'concernOffboardingBeeld', 'concernOffboardingDoe', 'concernOpnameHerstel', 'concernOpnameMaak',
    'concernOpnames', 'concernOvername', 'concernOverzicht', 'concernReadiness',
    'concernUbo', 'concernWerkruimteLos', 'concernWerkruimtes', 'concernZet', 'dienstverbandInhaal', 'employmentBeeindig',
    'employmentNieuw', 'employmentOpDatum', 'employmentOrganigram', 'employmentVanEntiteit',
    'employmentVanPersoon', 'employmentVind', 'employmentZet', 'entiteitBeeld',
    'entiteitGeschiedenis', 'entiteitNieuw', 'entiteitOnderneming', 'entiteitRegistratie',
    'entiteitVanEigenaar', 'entiteitVerwijder', 'entiteitVind', 'kwalificatieZet',
    'kwalificatiesVan', 'scopeFunctiescheiding', 'scopeMag', 'tijdBeeindig',
    'tijdDuid', 'tijdOpDatum', 'tijdZet', 'uitnodigingAccepteer',
    'uitnodigingBulk', 'uitnodigingBulkVerstuur', 'uitnodigingIntrek', 'uitnodigingNieuw',
    'uitnodigingRoteer', 'uitnodigingVanEntiteit', 'uitnodigingVind', 'vestigingAlleVanEntiteit',
    'vestigingBeeld', 'vestigingKoppelkeuzes', 'vestigingZaakVoorstel', 'vestigingNieuw',
    'vestigingSluit', 'vestigingUnit', 'vestigingUnitLos', 'vestigingVind',
    'voorstelBevestig', 'voorstelLees', 'werkOverzicht'
  ]);
  kern.concernWerk = gevel(['concernMagTekenen', 'employmentVanPersoon', 'employmentVind', 'entiteitKeuzes', 'entiteitVind', 'metBetaalBeleid', 'scopeMag', 'vestigingVanEntiteit', 'vestigingBeeld']);
  // lessenVan: uit gestopte pogingen; RTFOS en het Living Lab worden pas bij de vraag gelezen
  kern.concernLeerhuis = Object.freeze({ ...gevel(['employmentVanPersoon', 'entiteitVind']),
    lessenVan: require('../kern/leerhuis/lessen').maakLessen({ rtfos: () => kern.rtfos, livinglab: () => kern.livinglab }) });
  kern.concernPlanning = gevel(['vestigingVanUnit', 'employmentVanPersoon']);
  // Deze bestaande enkelvoudige bruggen houden hun eigen beperkte domeintoelating.
  kern.dienstverbandToets = concern.dienstverbandToets;
  kern.dienstverbandUitAanname = concern.dienstverbandUitAanname;
  kern.dienstverbandBronVoorAanname = concern.dienstverbandBronVoorAanname;
  // De zaak vraagt een ding: loopt het dienstverband nog door? (werving/personeel.js)
  kern.concernDienstLoopt = concern.concernDienstLoopt;
  // De uurronde: dienstverband voorbij, toegang nog open (./verloopronde.js)
  const teamVan = require('../kern/concern/gelijkloop').teamVan({ accounts, findSupplier });
  kern.concernToegangRonde = () => concern.concernToegangRonde(teamVan, kern.notify);
};
