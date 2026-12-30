/* De Beroepen-Bibliotheek van de RTFoundation: per beroep een echte les uit het
   vak, een vraag met uitleg, iets om zelf te proberen, en de lessen van RTG die
   je ervoor nodig hebt. Altijd gratis.

   Hier stonden tot 29 december 2026 twee miljoen leer-apps die niet bestonden:
   namen, sterren, versies en winkelprijzen uit een formule. "Installeren" gaf
   niets. Besluit van de eigenaar: alleen wat er echt is.

   1. ELK BEROEP HEEFT EEN LES (./lessen-*.js). Alle 200 beroepen uit ./data.js
      hebben er een. Komt er een naam bij zonder les, dan staat die hier niet.
   2. GEEN VERZONNEN CIJFERS. Geen sterren, prijzen of niveaus.
   3. LEERSTOF, GEEN OPLEIDING. Er komt geen diploma uit, en dat staat erbij.

   Wat iemand vroeger installeerde, staat er nog als nummer; dat verwijst nergens
   naar en wordt overgeslagen. */
'use strict';
const { TECHNIEK_BEROEPEN, ZAKEN_BEROEPEN } = require('./data');

/* Een sector kan over meer bestanden lopen; hier komen de rijen bij elkaar. */
const LESSEN = {};
for (const lessen of [require('./lessen-bouw'), require('./lessen-afbouw'), require('./lessen-hout-energie'), require('./lessen-installatie'),
  require('./lessen-techniek'), require('./lessen-metaal'), require('./lessen-voertuigen'), require('./lessen-infra'), require('./lessen-groen'),
  require('./lessen-dieren'), require('./lessen-land'), require('./lessen-ondernemen'), require('./lessen-leiden'), require('./lessen-media'),
  require('./lessen-online'), require('./lessen-geld-mensen'), require('./lessen-geldzaken'), require('./lessen-grens'), require('./lessen-handel-advies'),
  require('./lessen-gasten'), require('./lessen-zaak'), require('./lessen-raad')])
  for (const [sector, rijen] of Object.entries(lessen)) LESSEN[sector] = (LESSEN[sector] || []).concat(rijen);
const WERELDEN = { __proto__: null,
  techniek: { label: 'Technisch en agrarisch', icon: 'gear', namen: TECHNIEK_BEROEPEN },
  zaken: { label: 'Bedrijfsleven', icon: 'werk', namen: ZAKEN_BEROEPEN }
};
const MAX_BEWAARD = 200;

/* Zonder accenten: wie "cooperatie" typt, bedoelt "coöperatie". */
const plat = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const slak = (t) => plat(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const BEROEPEN = Object.entries(LESSEN).flatMap(([sector, rijen]) => rijen.map(([naam, uitleg, les, vraag, antwoord, probeer, doelen]) => {
  const wereld = Object.keys(WERELDEN).find(w => WERELDEN[w].namen.includes(naam));
  if (!wereld || !doelen) throw new Error('beroepenbieb: ' + naam + ' staat niet in de beroepenlijst of is niet compleet');
  return { id: wereld + '-' + slak(naam), naam, wereld, icon: WERELDEN[wereld].icon, sector, uitleg, les, vraag, antwoord, probeer, doelen };
}));
const OP_ID = new Map(BEROEPEN.map(b => [b.id, b]));
if (OP_ID.size !== BEROEPEN.length) throw new Error('beroepenbieb: een beroep staat er dubbel in');

function maakBeroepenBieb({ db, save }) {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/beroepenbieb', bezit: { beroepenInstallaties: 'kaart' } });
  const rij = (handle) => {
    const b = eigen.bak('beroepenInstallaties');
    if (!Array.isArray(b[handle])) b[handle] = [];
    return b[handle];
  };
  /* Lezen zonder scheppen (zie kijk() in kern/eigencollectie.js). Oude nummers
     van de verzonnen apps vallen weg. */
  const bewaard = (handle) => {
    const r = eigen.kijk('beroepenInstallaties')[handle];
    return (Array.isArray(r) ? r : []).map(id => OP_ID.get(id)).filter(Boolean);
  };

  function overzicht() {
    return { totaal: BEROEPEN.length, gratis: true, werelden: Object.entries(WERELDEN).map(([id, w]) => {
      const hier = BEROEPEN.filter(b => b.wereld === id);
      return { id, label: w.label, icon: w.icon, aantal: hier.length, sectoren: [...new Set(hier.map(b => b.sector))] };
    }) };
  }

  /* Gezocht wordt in de naam, de sector en wat iemand doet, en niet in de les:
     anders vindt "water" ook de fruitteler, en leest een toeval als advies. */
  function catalogus(wereld, { sector, zoek, pagina, per } = {}) {
    if (!WERELDEN[wereld]) return { status: 404, error: 'Kies een wereld: techniek of zaken.' };
    const n = Math.max(1, Math.min(48, Math.floor(Number(per)) || 24));
    const woorden = plat(String(zoek || '')).trim().slice(0, 60).split(/\s+/).filter(Boolean);
    const raak = BEROEPEN.filter(b => b.wereld === wereld && (!sector || b.sector === sector) &&
      woorden.every(w => plat(b.naam + ' ' + b.sector + ' ' + b.uitleg).includes(w)));
    const kop = (b) => woorden.every(w => plat(b.naam).includes(w)) ? 0 : 1;
    if (woorden.length) raak.sort((a, b) => kop(a) - kop(b));
    const paginas = Math.max(1, Math.ceil(raak.length / n)), p = Math.max(1, Math.min(paginas, Math.floor(Number(pagina)) || 1));
    // niets gevonden: zeg waarop je wel kunt zoeken, met beroepen uit deze wereld
    const hint = raak.length ? undefined : 'Niets gevonden. Zoek op een beroep, zoals ' +
      BEROEPEN.filter(b => b.wereld === wereld).slice(0, 2).map(b => b.naam.toLowerCase()).join(' of ') + '.';
    return { items: raak.slice((p - 1) * n, p * n), totaal: raak.length, pagina: p, paginas, hint };
  }

  function installeer(handle, id) {
    const beroep = OP_ID.get(String(id || ''));
    if (!beroep) return { status: 404, error: 'Dit beroep staat niet in de Beroepen-Bibliotheek.' };
    const mijn = bewaard(handle);
    if (mijn.includes(beroep)) return { status: 200, ok: true, beroep, alBewaard: true, aantal: mijn.length };
    if (mijn.length >= MAX_BEWAARD) return { status: 400, error: 'Je hebt ' + MAX_BEWAARD + ' beroepen bewaard; haal er eerst een weg.' };
    rij(handle).push(beroep.id); save();
    return { status: 200, ok: true, beroep, aantal: mijn.length + 1 };
  }

  function verwijder(handle, id) {
    if (!bewaard(handle).some(b => b.id === String(id || ''))) return { status: 404, error: 'Dit beroep staat niet bij jouw bewaarde beroepen.' };
    const mijn = rij(handle);
    mijn.splice(mijn.indexOf(String(id)), 1); save();
    return { status: 200, ok: true, aantal: bewaard(handle).length };
  }

  return { beroepenbieb: { overzicht, catalogus, installeer, verwijder, mijnApps: bewaard } };
}

const metLes = (naam) => BEROEPEN.some(b => b.naam === naam);
module.exports = { maakBeroepenBieb, BEROEPEN, metLes };
