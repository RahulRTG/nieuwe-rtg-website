/* Oprichtingsvormen voor BE. Onderdeel van rechtsvorm-europa; ongewijzigde landgegevens. */
'use strict';
const { PRIVE, RECHTSPERSOON_WINST } = require('./rechtsvorm-woorden');
module.exports = {
    naam: 'België',
    vormen: {
      'be-eenmanszaak': {
        label: 'Eenmanszaak (België)', kort: 'eenmanszaak',
        rechtspersoon: false, notarieel: false,
        aansprakelijk: 'U bent met uw privévermogen aansprakelijk voor de schulden van de zaak.',
        caps: [PRIVE, 'btw-aangifte'], verboden: ['aandelen', 'winstuitkering'],
        oprichting: ['Ondernemingsnummer aanvragen bij een ondernemingsloket',
          'Inschrijven in de KBO (Kruispuntbank van Ondernemingen)',
          'Btw-activering aanvragen', 'Aansluiten bij een sociaal verzekeringsfonds',
          'Zakelijke rekening openen']
      },
      'be-bv': {
        label: 'Besloten vennootschap (BV, België)', kort: 'bv',
        rechtspersoon: true, notarieel: true,
        aansprakelijk: 'De vennootschap is aansprakelijk; de oprichters wel bij een ontoereikend aanvangsvermogen.',
        caps: [RECHTSPERSOON_WINST, 'aandeelhouders', 'jaarrekening', 'ubo', 'notaris', 'bestuur'],
        verboden: [],
        oprichting: ['Financieel plan opstellen (verplicht bij de notaris)',
          'Statuten bij de notaris', 'Aandelen plaatsen', 'Inschrijven in de KBO',
          'UBO-register invullen', 'Btw-activering aanvragen', 'Zakelijke rekening openen']
      },
      'be-vzw': {
        label: 'Vereniging zonder winstoogmerk (vzw)', kort: 'vzw',
        rechtspersoon: true, notarieel: false,
        aansprakelijk: 'De vzw is aansprakelijk; bestuurders alleen bij een fout in het bestuur.',
        caps: ['bestuur', 'leden', 'ledenvergadering', 'jaarverslag', 'donaties', 'doelstelling', 'ubo'],
        verboden: ['winstuitkering', 'aandelen'],
        oprichting: ['Doelstelling formuleren', 'Ten minste twee oprichters samenbrengen',
          'Statuten opstellen en neerleggen bij de ondernemingsrechtbank',
          'Inschrijven in de KBO', 'UBO-register invullen', 'Bankrekening openen']
      }
    }
  };
