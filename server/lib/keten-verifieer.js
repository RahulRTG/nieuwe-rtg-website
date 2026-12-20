/* DE VERIFICATIE VAN EEN KETEN, uit ./keten.js gelicht (keuringsregel 13,
   10 kB): dat bestand gaat over het MAKEN van een keten (schakel, hangAan,
   noteerIn), dit over het NALOPEN ervan. `hashVan` komt van ./keten.js zelf,
   zodat er maar een definitie van een regelhash bestaat. */
'use strict';
const { stapel } = require('../db/audit-vorm');

/* De vier redenen staan op EEN plek: ./keten-stukken.js loopt dezelfde keten
   per stuk na en hoort woord voor woord hetzelfde te melden. */
const WAAROM = Object.freeze({
  hashloos: 'regel zonder hash BINNEN de keten -- een geketende regel eronder bewijst dat hij er een hoorde te dragen',
  inhoud: 'de inhoud van deze regel klopt niet met zijn hash',
  kwijt: 'verwijst naar een voorganger die zijn hash kwijt is',
  tussenuit: 'verwijst niet naar de regel eronder -- er is iets tussenuit of veranderd'
});

module.exports = function maakVerifieer(hashVan) {
  /* De hele keten nalopen. `regels` staat NIEUWSTE EERST -- dat is hoe het
     inzagejournaal hem bewaart (unshift), en een verifieerder die stilletijk een
     andere volgorde aanneemt, keurt alles goed.

     Geeft terug:
       ok         niets mis
       gebroken   [{index, waarom}] -- hier klopt het niet meer
       afgekapt   de oudste regel verwijst naar een voorganger die weggevallen is;
                  normaal bij een begrensd journaal, dus apart gemeld
       zonderKeten hoeveel regels nog helemaal geen hash dragen (oude regels van
                  voor deze voorziening; die veroordelen we niet)

     EEN REGEL ZONDER HASH IS ALLEEN OUD ALS HIJ OOK OUDER IS. Hier stond dat elke
     regel zonder hash als "van voor de keten" telde, waar hij ook stond. Dan was
     vervalsen gratis: wijzig een regel midden in het spoor, haal zijn `hash`-veld
     weg, en verifieer() meldde ok -- de regel erboven sloeg de vergelijking over
     omdat zijn voorganger "nog geen keten" had (audit P1-2). Een regel van voor
     deze voorziening staat per definitie ONDER de oudste geketende regel; elke
     hashloze regel daarboven is een gat in de keten en geen erfenis. En de oudste
     geketende regel die naar een voorganger verwijst die zijn hash kwijt is, is
     precies dezelfde aanval een plek lager. */
  function verifieer(regels) {
    const l = Array.isArray(regels) ? regels : [];
    // Zonder push (stapel van ../db/audit-vorm.js): een index-setter ERBIJ krijgt geen breuk.
    const gebroken = stapel();
    let zonderKeten = 0, afgekapt = false;
    let oudsteGeketend = -1;
    for (let i = l.length - 1; i >= 0; i--) if (l[i] && l[i].hash) { oudsteGeketend = i; break; }

    for (let i = 0; i < l.length; i++) {
      const r = l[i];
      if (!r || !r.hash) {
        if (i < oudsteGeketend) {
          gebroken.leg({ index: i, waarom: WAAROM.hashloos });
        } else zonderKeten++;
        continue;
      }

      /* 1. Klopt de regel met zijn eigen hash? Zo niet, dan is de INHOUD veranderd. */
      if (hashVan(r) !== r.hash) {
        gebroken.leg({ index: i, waarom: WAAROM.inhoud });
        continue;
      }

      /* 2. Klopt de verwijzing naar de voorganger? De voorganger van regel i staat
         op i+1: de lijst loopt van nieuw naar oud. */
      const ouder = l[i + 1];
      if (!ouder) {
        /* De oudste die er nog is. Verwijst hij naar een voorganger, dan is die
           weggevallen -- de afkap, geen breuk. */
        if (r.vorige) afgekapt = true;
        continue;
      }
      /* De keten begint hier, maar alleen als deze regel dat zelf ook zegt: het
         begin van een keten verwijst naar niets. Verwijst hij wel ergens naar, dan
         is de hash van zijn voorganger weggehaald. */
      if (!ouder.hash) {
        if (r.vorige) gebroken.leg({ index: i, waarom: WAAROM.kwijt });
        continue;
      }
      if (r.vorige !== ouder.hash) {
        gebroken.leg({ index: i, waarom: WAAROM.tussenuit });
      }
    }

    return { ok: gebroken.aantal() === 0, gebroken: gebroken.af(), afgekapt, zonderKeten, geteld: l.length };
  }

  return verifieer;
};
/* Zonder [[Set]]: een setter WAAROM op Function.prototype, ook een van voor
   het laden, gaf ./keten-stukken.js anders een eigen WAAROM. */
Object.defineProperty(module.exports, 'WAAROM', { __proto__: null, value: WAAROM, enumerable: true });
