/* De benoemde diensttarieven, met grens en startbedrag. Lezen en zetten staat in ./tarieven.js. */
'use strict';

const DEFINITIES = Object.freeze({
  'thuis.servicekosten_lid_pct': Object.freeze({
    label: 'RTG Thuis servicekosten (leden)',
    eenheid: 'pct',
    soort: 'servicekosten',
    max: 50,
    defaultWaarde: 0,
    omschrijving: 'Percentage servicekosten dat een lid betaalt bovenop een RTG Thuis-boeking (standaard 0%).'
  }),
  'payment_service.vast_centen': Object.freeze({
    label: 'Betaaldienst vast bedrag',
    eenheid: 'centen',
    soort: 'payment_service',
    max: 10000,
    defaultWaarde: 0,
    omschrijving: 'Vaste voet in eurocenten per afgehandelde betaling via RTG Pay.'
  }),
  'payment_service.pct': Object.freeze({
    label: 'Betaaldienst percentage',
    eenheid: 'pct',
    soort: 'payment_service',
    max: 15,
    defaultWaarde: 0,
    omschrijving: 'Percentage per afgehandelde betaling voor betaaldienstverlening (geen omzetcommissie).'
  }),
  'marketplace_service.promille': Object.freeze({
    label: 'Bemiddelingsdienst (niet-leden)',
    eenheid: 'promille',
    soort: 'marketplace_service',
    max: 500,
    defaultWaarde: 0,
    omschrijving: 'Promillage over de service bij boekingen via het partnerkanaal voor niet-leden.'
  }),
  'ticketing_service.vast_centen': Object.freeze({
    label: 'Ticketdienst per ticket',
    eenheid: 'centen',
    soort: 'ticketing_service',
    max: 5000,
    defaultWaarde: 0,
    omschrijving: 'Vast bedrag in eurocenten per verkocht of gescand ticket.'
  }),
  'implementation.eenmalig_centen': Object.freeze({
    label: 'Inrichting en koppeling',
    eenheid: 'centen',
    soort: 'implementation',
    max: 10000000,
    defaultWaarde: 0,
    omschrijving: 'Standaard eenmalig bedrag in eurocenten voor inrichting of migratie.'
  }),
  'rtg_operating_service.maand_centen': Object.freeze({
    label: 'Operating network (exploitant)',
    eenheid: 'centen',
    soort: 'rtg_operating_service',
    max: 50000000,
    defaultWaarde: 0,
    omschrijving: 'Maandelijks richtbedrag in eurocenten voor een RTG-exploitant (niet voor partners).'
  }),
  /* De enige met een eigen startbedrag: € 5 is door de eigenaar vastgesteld (30 december 2026). */
  'payroll.handtekening_centen': Object.freeze({
    label: 'Loonrun tekenen namens een zaak',
    eenheid: 'centen',
    soort: 'payroll_service',
    max: 10000,
    defaultWaarde: 500,
    omschrijving: 'Per loonrun die een medewerker van RTG tekent omdat de enige manager er zelf in staat, zonder btw.'
  })
});

module.exports = { DEFINITIES };
