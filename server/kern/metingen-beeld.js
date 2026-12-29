/* Het dag- en weekbeeld van metingen, met de herkomst van iedere gekozen
   waarde. Deze eigenaar leest aangeleverde rijen en heeft geen opslagdeur. */
'use strict';
const { rangVan } = require('./herkomst');
const klok = require('../lib/klok');
const { datumIn: dagVan, plusDagen } = require('./tijdzone');
const VENSTER = 7;          // waarover we een gemiddelde tonen

/* De onderwerpen. Dit is de enige plek waar staat welke er zijn; het scherm
   rendert de invoervelden hieruit, dus een onderwerp erbij is een regel hier. */
const ONDERWERPEN = { __proto__: null,
  slaap: { label: 'Slaap', eenheid: 'uur', stap: 0.5, max: 24,
    vraag: 'Hoeveel uur heeft u geslapen?', per: 'nacht' },
  beweging: { label: 'Beweging', eenheid: 'minuten', stap: 5, max: 1440,
    vraag: 'Hoeveel minuten heeft u bewogen?', per: 'dag' },
  water: { label: 'Water', eenheid: 'glazen', stap: 1, max: 40,
    vraag: 'Hoeveel glazen water heeft u gedronken?', per: 'dag' },
  /* Gewicht is het enige onderwerp waar alle drie de herkomsten samenkomen: u
     stapt zelf op de weegschaal, een slimme weegschaal meldt het, en een kliniek
     weegt u bij een consult. Precies daarom staat het erbij. */
  gewicht: { label: 'Gewicht', eenheid: 'kg', stap: 0.1, max: 500,
    vraag: 'Hoeveel weegt u?', per: 'dag' }
};

/* Het beeld over het venster. Het aantal dagen dat ECHT is ingevuld gaat mee
   naar buiten: een gemiddelde over een enkele nacht is geen weekbeeld, en een
   scherm dat dat verschil niet krijgt, kan het ook niet tonen. */
function beeldVan(rijen, onderwerp, nu = klok.datum()) {
  const vandaag = dagVan(nu);
  const vanaf = plusDagen(vandaag, -(VENSTER - 1));
  const inVenster = rijen.filter(r => r.op >= vanaf && r.op <= vandaag);
  if (!inVenster.length) return { gemeten: false, dagen: 0, vandaag: null, herkomsten: [], naast: [] };

  /* Per dag een waarde, gekozen op de rangorde uit kern/herkomst.js: een
     behandelaar gaat voor een apparaat, en een apparaat voor uw eigen schatting.
     Wie heeft gemeten gaat voor wie heeft geschat. Wat er niet gebeurt, is de ander weggooien: hij staat er nog en de
     herkomst blijft zichtbaar, zodat "het apparaat zegt 6 en ik zei 8" een
     verschil is dat je kunt zien in plaats van een getal dat is verdwenen. */
  const perDag = new Map();
  for (const r of inVenster) {
    const staand = perDag.get(r.op);
    if (!staand || rangVan(r.bron) > rangVan(staand.bron)) perDag.set(r.op, r);
  }
  const gekozen = [...perDag.values()];
  const som = gekozen.reduce((t, r) => t + r.waarde, 0);
  const vanVandaag = perDag.get(vandaag);
  /* Twee lijstjes, en het onderscheid is de reden dat ze er allebei zijn.
     'herkomsten' hoort bij het GETAL: waar komt dit gemiddelde vandaan. 'naast'
     is wat er nog meer staat maar niet is meegeteld -- uw eigen 8 uur naast de
     6,5 van het horloge. Ze samenvoegen zou het gemiddelde een herkomst geven
     die er niet in zit; het tweede weglaten zou uw invulling laten verdwijnen. */
  const gebruikt = new Set(gekozen.map(r => r.bron));
  return {
    gemeten: true,
    dagen: gekozen.length,
    gemiddelde: Math.round((som / gekozen.length) * 10) / 10,
    vandaag: vanVandaag ? vanVandaag.waarde : null,
    vandaagDoor: (vanVandaag && vanVandaag.door) || null,
    herkomsten: [...gebruikt].sort(),
    naast: [...new Set(inVenster.map(r => r.bron))].filter(b => !gebruikt.has(b)).sort(),
    eenheid: ONDERWERPEN[onderwerp].eenheid
  };
}


module.exports = { VENSTER, ONDERWERPEN, beeldVan };
