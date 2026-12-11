/* Oprichtingsvormen voor ES. Onderdeel van rechtsvorm-europa; ongewijzigde landgegevens. */
'use strict';
const { PRIVE, RECHTSPERSOON_WINST } = require('./rechtsvorm-woorden');
module.exports = {
    naam: 'Spanje',
    vormen: {
      'es-autonomo': {
        label: 'Empresario individual (autónomo)', kort: 'eenmanszaak',
        rechtspersoon: false, notarieel: false,
        aansprakelijk: 'U bent met uw privévermogen aansprakelijk voor de schulden van de zaak.',
        caps: [PRIVE, 'btw-aangifte'], verboden: ['aandelen', 'winstuitkering'],
        oprichting: ['NIF of NIE regelen', 'Alta censal doen bij de Agencia Tributaria (modelo 036/037)',
          'Aanmelden bij de RETA (socialezekerheidsregeling voor zelfstandigen)',
          'Gemeentelijke vergunningen navragen', 'Zakelijke rekening openen']
      },
      'es-sl': {
        label: 'Sociedad de responsabilidad limitada (SL)', kort: 'sl',
        rechtspersoon: true, notarieel: true,
        aansprakelijk: 'De vennootschap is aansprakelijk; de vennoten tot hun inbreng.',
        caps: [RECHTSPERSOON_WINST, 'aandeelhouders', 'jaarrekening', 'notaris', 'bestuur'],
        verboden: [],
        oprichting: ['Naam reserveren bij het Registro Mercantil Central',
          'Kapitaal storten', 'Escritura bij de notaris',
          'CIF aanvragen bij de Agencia Tributaria',
          'Inschrijven in het Registro Mercantil', 'Titularidad real opgeven']
      },
      'es-asociacion': {
        label: 'Asociación', kort: 'vereniging',
        rechtspersoon: true, notarieel: false,
        aansprakelijk: 'De vereniging is aansprakelijk; bestuurders alleen bij een fout in het bestuur.',
        caps: ['bestuur', 'leden', 'ledenvergadering', 'contributie', 'donaties', 'doelstelling'],
        verboden: ['winstuitkering', 'aandelen'],
        oprichting: ['Doelstelling formuleren', 'Estatutos opstellen met ten minste drie oprichters',
          'Acta fundacional ondertekenen', 'Inschrijven in het Registro de Asociaciones',
          'CIF aanvragen', 'Bankrekening openen']
      }
    }
  };
