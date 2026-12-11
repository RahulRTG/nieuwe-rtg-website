/* Oprichtingsvormen voor DE. Onderdeel van rechtsvorm-europa; ongewijzigde landgegevens. */
'use strict';
const { PRIVE, RECHTSPERSOON_WINST } = require('./rechtsvorm-woorden');
module.exports = {
    naam: 'Duitsland',
    vormen: {
      'de-einzelunternehmen': {
        label: 'Einzelunternehmen', kort: 'eenmanszaak',
        rechtspersoon: false, notarieel: false,
        aansprakelijk: 'U bent met uw privévermogen aansprakelijk voor de schulden van de zaak.',
        caps: [PRIVE, 'btw-aangifte'], verboden: ['aandelen', 'winstuitkering'],
        oprichting: ['Gewerbeanmeldung doen bij het Gewerbeamt',
          'Steuernummer aanvragen bij het Finanzamt',
          'Beoordelen of inschrijving in het Handelsregister verplicht is',
          'Aansluiten bij de IHK of HWK', 'Zakelijke rekening openen']
      },
      'de-gmbh': {
        label: 'Gesellschaft mit beschränkter Haftung (GmbH)', kort: 'gmbh',
        rechtspersoon: true, notarieel: true,
        aansprakelijk: 'De vennootschap is aansprakelijk, niet u privé -- behalve bij onbehoorlijk bestuur.',
        caps: [RECHTSPERSOON_WINST, 'aandeelhouders', 'jaarrekening', 'deponering', 'ubo', 'notaris', 'bestuur'],
        verboden: [],
        oprichting: ['Statuten bij de notaris', 'Stammkapital van 25.000 euro toezeggen',
          'Ten minste de helft van het kapitaal storten',
          'Inschrijven in het Handelsregister', 'Gewerbeanmeldung doen',
          'Transparenzregister invullen', 'Steuernummer aanvragen bij het Finanzamt']
      },
      'de-ug': {
        label: 'Unternehmergesellschaft (haftungsbeschränkt)', kort: 'ug',
        rechtspersoon: true, notarieel: true,
        aansprakelijk: 'Beperkt aansprakelijk als een GmbH, maar met een minimum kapitaal van één euro.',
        caps: [RECHTSPERSOON_WINST, 'aandeelhouders', 'jaarrekening', 'deponering', 'ubo', 'notaris', 'bestuur'],
        verboden: [],
        oprichting: ['Statuten bij de notaris (modelprotocol mogelijk)',
          'Stammkapital storten (vanaf één euro)',
          'Wettelijke reserve van een kwart van de winst inplannen',
          'Inschrijven in het Handelsregister', 'Gewerbeanmeldung doen',
          'Steuernummer aanvragen bij het Finanzamt']
      },
      'de-ev': {
        label: 'Eingetragener Verein (e.V.)', kort: 'vereniging',
        rechtspersoon: true, notarieel: false,
        aansprakelijk: 'De vereniging is aansprakelijk; bestuurders alleen bij een fout in het bestuur.',
        caps: ['bestuur', 'leden', 'ledenvergadering', 'contributie', 'jaarverslag', 'doelstelling'],
        verboden: ['winstuitkering', 'aandelen'],
        oprichting: ['Ten minste zeven leden samenbrengen', 'Satzung opstellen',
          'Oprichtingsvergadering houden en bestuur kiezen',
          'Inschrijven in het Vereinsregister bij de Amtsgericht',
          'Gemeinnützigkeit aanvragen bij het Finanzamt (optioneel)']
      }
    }
  };
