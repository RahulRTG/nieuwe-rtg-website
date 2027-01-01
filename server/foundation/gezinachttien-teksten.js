/* Wat een gezin hoort bij 13, 16 en 18 (./gezinachttien.js). Elke zin beschrijft wat de code
   werkelijk doet; verandert er niets, dan staat dat er ook. `titel` en `kort` gaan naar het
   account van de ouder en noemen nooit een naam. */
'use strict';

/* De verjaardag. Wie op 29 februari is geboren, is in een gewoon jaar op 1 maart jarig:
   Date.UTC telt vanzelf door. */
const dagVan = (geboren, leeftijd) => {
  const [j, m, d] = String(geboren).split('-').map(Number);
  return new Date(Date.UTC(j + leeftijd, m - 1, d)).toISOString().slice(0, 10);
};

module.exports = {
  dagVan,
  dertien: { titel: 'Uw kind is 13 geworden', kort: 'Er verandert niets aan de toegang. Op het gezinsbord staat wat u samen kunt doorlopen.',
    ouder: n => n + ' is 13 geworden. Aan de toegang verandert niets: u voegt nog steeds vrienden toe en kunt contacten verwijderen. Het gevoelsdagboek leest niemand mee, ook u niet. Een goed moment om de instellingen samen door te lopen.',
    zelf: 'Je bent 13. Er verandert niets aan wat je hier kunt. Je dagboek blijft van jou: niemand leest mee, ook je ouders niet.' },
  zestien: { titel: 'Uw kind is 16 geworden', kort: 'Vanaf nu beslist uw kind zelf over het eigen dagboek. Op het gezinsbord staat wat er verandert.',
    ouder: n => n + ' is 16 geworden. Over het gevoelsdagboek beslist ' + n + ' nu zelf, en solliciteren op vacatures kan ook. U voegt nog steeds vrienden toe. Op de achttiende verjaardag wordt het profiel helemaal van ' + n + '.',
    zelf: 'Je bent 16. Je beslist nu zelf of je dagboek bewaard wordt, en je kunt solliciteren. Vrienden toevoegen doet je ouder nog. Als je 18 wordt, is je profiel helemaal van jou.' },
  bijna: { titel: 'Uw kind wordt over een maand 18', kort: 'Dan wordt het profiel van uw kind zelf. Op het gezinsbord staat wat er verandert.',
    ouder: n => n + ' wordt binnenkort 18. Vanaf die dag opent u het profiel niet meer en ziet u de gezondheidskaart, school en contacten niet meer. ' + n + ' krijgt een eigen ingang met een eigen RTG-account. Dat is gratis.',
    zelf: 'Je wordt binnenkort 18. Dan is je profiel van jou alleen: je ouders kunnen het niet meer openen. Maak alvast een gratis RTG-account en laat je paspoort controleren, dan zet je alles in een keer over. Op je verjaardag wordt je hier uitgelogd; alles blijft bewaard.' },
  achttien: { titel: 'Uw kind is 18 geworden', kort: 'Het profiel is nu van uw kind zelf. U kunt de eigen ingang klaarzetten in Mijn gezin.',
    ouder: n => n + ' is 18 geworden. Het profiel is nu van ' + n + ' en u opent het niet meer. Zet in Mijn gezin de eigen ingang klaar en geef de link door. ' + n + ' beslist zelf wat meegaat.',
    zelf: 'Je bent 18. Je profiel is nu van jou. Je opent het met je eigen RTG-account: ga op dit toestel naar Mijn gezin, of vraag je ouder om de link. Je kiest zelf wat meegaat. Doe je niets, dan blijft alles bewaard en dicht.' },
  herinnering: { titel: 'De eigen ingang staat nog open', kort: 'Uw kind van 18 heeft nog geen eigen ingang. Er gaat niets verloren.',
    ouder: n => n + ' heeft nog geen eigen ingang. Dat hoeft niet, en er gaat niets verloren. U kunt de link nog steeds maken in Mijn gezin. Hierover komt geen bericht meer.',
    zelf: 'Je hebt nog geen eigen ingang. Dat hoeft niet: alles blijft bewaard. Hierover komt geen bericht meer.' },
  // de ouder betaalt door tot iemand het stopt (../school/betaler.js)
  schoolkosten: { link: '/apps/foundation/school.html', titel: 'Schoolkosten na de 18e verjaardag', kort: 'De schoolfacturen blijven bij u. U stopt dat in School, bij Schoolkosten.',
    ouder: n => 'De schoolfacturen van ' + n + ' blijven bij u komen. Wilt u dat niet meer, dan stopt u het in School, bij Schoolkosten. Nieuwe facturen gaan dan naar ' + n + '.',
    zelf: 'Je ouder blijft je schoolfacturen krijgen. Wil je ze zelf betalen, dan regel je dat in School, bij Schoolkosten.',
    zelfTitel: 'Uw schoolkosten', zelfKort: 'Uw ouder blijft de schoolfacturen krijgen. Wilt u ze zelf betalen, dan regelt u dat in School, bij Schoolkosten.' },
  kostenZelf: { link: '/apps/foundation/school.html', titel: 'Schoolkosten gaan naar uw kind', kort: 'Nieuwe schoolfacturen gaan naar uw kind. Wat er al lag, blijft bij u staan.',
    ouder: n => 'Nieuwe schoolfacturen gaan voortaan naar ' + n + '. Facturen die er al lagen, blijven bij u staan. Uw machtigingen voor ' + n + ' zijn gestopt.',
    zelf: 'Nieuwe schoolfacturen komen voortaan bij jou, in School. Een openstaand bedrag heeft geen gevolg voor je lessen of rapport.',
    zelfTitel: 'Schoolfacturen komen nu bij u', zelfKort: 'Nieuwe schoolfacturen staan voortaan bij u, in School. Facturen die er al lagen, blijven bij uw ouder.' },
  kostenOuder: { link: '/apps/foundation/school.html', titel: 'U betaalt de schoolkosten weer', kort: 'Nieuwe schoolfacturen komen weer bij u.',
    ouder: n => 'Nieuwe schoolfacturen van ' + n + ' komen weer bij u.', zelf: 'Je ouder krijgt je nieuwe schoolfacturen weer.',
    zelfTitel: 'Uw ouder betaalt de schoolkosten weer', zelfKort: 'Nieuwe schoolfacturen gaan weer naar uw ouder.' },
  // twee medewerkers, en veertien dagen voor de ouder (./gezinachttien-bezwaar.js)
  bezwaarkan: { titel: 'Iemand vraagt een eigen ingang in uw gezin', kort: 'Bent u het er niet mee eens? Maak binnen veertien dagen bezwaar in Mijn gezin.',
    ouder: n => 'Iemand met een gecontroleerd RTG-account zegt: het profiel van ' + n + ' is van mij en ik ben 18. Op het document staat een andere geboortedatum dan in uw gezin. U kunt veertien dagen bezwaar maken in Mijn gezin. Daarna beslist een tweede medewerker van RTG.' },
  nietvrij: { titel: 'De eigen ingang is niet vrijgegeven', kort: 'RTG wees de vraag af. Er verandert niets in uw gezin.',
    ouder: n => 'RTG gaf de eigen ingang van ' + n + ' niet vrij. Er verandert niets.' },
  vrijgegeven: { titel: 'Een gezinslid krijgt een eigen ingang', kort: 'RTG gaf de eigen ingang vrij. Dat kan vanaf 18 jaar, ook zonder uw hulp.',
    ouder: n => n + ' is 18 of ouder en vroeg RTG om hulp. Een medewerker controleerde de identiteit en gaf de eigen ingang vrij. RTG zag niets uit uw gezin. Klopt er iets niet, neem dan contact op met RTG.' },
  overgezet: { titel: 'Een gezinslid heeft een eigen ingang', kort: 'De overgang is klaar. Dit profiel is voortaan alleen met het eigen account te openen.',
    ouder: n => n + ' heeft een eigen ingang gemaakt. Het gezinsbord en de gezinsagenda blijven van jullie samen; het profiel is van ' + n + '.' }
};
