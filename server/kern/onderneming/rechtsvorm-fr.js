/* Oprichtingsvormen voor FR. Onderdeel van rechtsvorm-europa; ongewijzigde landgegevens. */
'use strict';
const { PRIVE, RECHTSPERSOON_WINST } = require('./rechtsvorm-woorden');
module.exports = {
    naam: 'Frankrijk',
    vormen: {
      'fr-entreprise-individuelle': {
        label: 'Entreprise individuelle', kort: 'eenmanszaak',
        rechtspersoon: false, notarieel: false,
        aansprakelijk: 'Sinds 2022 is uw privévermogen in beginsel afgescheiden van uw ondernemingsvermogen.',
        caps: [PRIVE, 'btw-aangifte'], verboden: ['aandelen', 'winstuitkering'],
        oprichting: ['Inschrijven via het guichet unique (INPI)',
          'Kiezen tussen het micro-regime en het gewone regime',
          'SIRET-nummer ontvangen', 'Aansluiten bij de URSSAF',
          'Zakelijke rekening openen']
      },
      'fr-sarl': {
        label: 'Société à responsabilité limitée (SARL)', kort: 'sarl',
        rechtspersoon: true, notarieel: false,
        aansprakelijk: 'De vennootschap is aansprakelijk; de vennoten tot hun inbreng.',
        caps: [RECHTSPERSOON_WINST, 'aandeelhouders', 'jaarrekening', 'bestuur'],
        verboden: [],
        oprichting: ['Statuts opstellen', 'Kapitaal storten op een geblokkeerde rekening',
          'Oprichting publiceren in een journal d\'annonces légales',
          'Inschrijven via het guichet unique (INPI)',
          'Registre des bénéficiaires effectifs invullen']
      },
      'fr-sas': {
        label: 'Société par actions simplifiée (SAS)', kort: 'sas',
        rechtspersoon: true, notarieel: false,
        aansprakelijk: 'De vennootschap is aansprakelijk; de aandeelhouders tot hun inbreng.',
        caps: [RECHTSPERSOON_WINST, 'aandeelhouders', 'aandeelhoudersregister', 'jaarrekening', 'bestuur'],
        verboden: [],
        oprichting: ['Statuts opstellen (grote vrijheid in de inrichting)',
          'Kapitaal storten', 'Président benoemen',
          'Oprichting publiceren in een journal d\'annonces légales',
          'Inschrijven via het guichet unique (INPI)']
      },
      'fr-association': {
        label: 'Association loi 1901', kort: 'vereniging',
        rechtspersoon: true, notarieel: false,
        aansprakelijk: 'De vereniging is aansprakelijk; bestuurders alleen bij een fout in het bestuur.',
        caps: ['bestuur', 'leden', 'ledenvergadering', 'contributie', 'donaties', 'doelstelling'],
        verboden: ['winstuitkering', 'aandelen'],
        oprichting: ['Doelstelling formuleren', 'Statuts opstellen met ten minste twee oprichters',
          'Aangifte doen bij de préfecture', 'Publicatie in het Journal officiel afwachten',
          'Bankrekening openen']
      }
    }
  };
