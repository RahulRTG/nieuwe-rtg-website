/* De AVG-wissing in apiSpoor, voor de requestmerge (./verzoekspoor-api.js): een
   actor eruit en de keten opnieuw gezegeld, zoals `wisActor` in
   kern/command/journaal.js dat doet.

   `redigeer` rekent die ene handeling uit. De controle van een verzoek
   (`valideerWissing`) en het overdoen op een nieuwere stand (`wisOpnieuw`)
   gebruiken allebei deze rekening: twee versies zouden uiteenlopen, en dan
   keurt de een af wat de ander maakt.

   Herbouw de verwachte basis: een geldig zegel alleen bewijst geen geldige
   wijziging. */
'use strict';
const { commandHash } = require('./spoorketen');
const API_MAX = 5000;
const WISSING = 'wissing in het spoor';
const json = v => JSON.stringify(v);

/* De actor wordt "gewist" en elke regel krijgt een nieuwe zegel, vanaf het begin
   van het venster. `kop` is de zegel van de laatste regel daarna. */
function redigeer(lijst, actor) {
  let vorig = lijst.length ? lijst[0].vorig : null, geraakt = 0;
  const uit = lijst.map(r => {
    const { zegel, ...kern } = r;
    if (r.actor === actor) geraakt++;
    const nieuw = { ...kern, actor: r.actor === actor ? 'gewist' : r.actor, vorig };
    const rij = { ...nieuw, zegel: commandHash(nieuw) };
    vorig = rij.zegel;
    return rij;
  });
  return { lijst: uit, geraakt, kop: vorig };
}

/* Is `v` precies `b` met een actor eruit, plus de regel die dat zegt? Geeft de
   gewiste actor terug: de merge heeft hem nodig om de wissing over te doen. */
function valideerWissing(b, v, naam, extra, conflict) {
  const bl = Array.isArray(b.commandJournaal) ? b.commandJournaal : [];
  const vl = Array.isArray(v.commandJournaal) ? v.commandJournaal : [];
  const laatste = vl[vl.length - 1], afkap = Math.max(0, bl.length + 1 + extra - API_MAX);
  const herschreven = vl.slice(0, -1), oud = bl.slice(afkap);
  if (!laatste || laatste.actor !== 'systeem' || laatste.actie !== WISSING ||
      laatste.uitslag !== 'gedaan' || herschreven.length !== oud.length)
    conflict(naam + ' is geen aantoonbare AVG-wissing.');
  const ruw = laatste.na && laatste.na.regelsGewist;
  const gemeld = typeof ruw === 'string' && /^[1-9]\d*$/.test(ruw) ? Number(ruw) : ruw;
  const kop = bl.length ? bl[bl.length - 1].zegel : null;
  if (!Number.isSafeInteger(gemeld) || gemeld < 1 || !laatste.voor || laatste.voor.kopVoorWissing !== kop)
    conflict(naam + ' verantwoordt de AVG-wissing niet volledig.');
  const verschillen = oud.filter((r, i) => r && herschreven[i] && r.actor !== herschreven[i].actor);
  const kandidaten = new Set((verschillen.length ? verschillen : bl.slice(0, afkap)).map(r => r && r.actor));
  for (const actor of kandidaten) {
    if (typeof actor !== 'string' || !actor || actor === 'gewist' ||
        bl.filter(r => r && r.actor === actor).length !== gemeld) continue;
    const verwacht = redigeer(bl, actor);
    if (laatste.vorig === verwacht.kop && json(verwacht.lijst.slice(afkap)) === json(herschreven)) return actor;
  }
  return conflict(naam + ' wijkt af van volledige actorredactie met behoud van het ketenanker.');
}

/* DEZELFDE WISSING OP EEN NIEUWERE STAND. `hun` is de basis van het verzoek met
   regels van anderen erachter. Wat uit het venster schoof (`weg`) telt mee bij het
   zegelen en valt daarna pas af: anders krijgen de overgebleven regels een andere
   zegel dan in de getekende herzegeling staat (lib/ankerherzegel.js), en houdt het
   externe anker deze wissing voor een vervalsing.
   De regel die de wissing vastlegt noemt de kop en het aantal van DEZE stand. */
function wisOpnieuw(weg, hun, actor, wisregel) {
  const kopVoor = hun[hun.length - 1].zegel;
  const na = redigeer([...weg, ...hun], actor);
  if (!na.geraakt) return { lijst: hun.slice(), regel: null };
  const { zegel, ...kern } = wisregel;
  return { lijst: na.lijst.slice(weg.length), regel: { ...kern,
    voor: { ...wisregel.voor, kopVoorWissing: kopVoor },
    na: { ...wisregel.na, regelsGewist: String(na.geraakt) } } };
}

module.exports = { API_MAX, WISSING, redigeer, valideerWissing, wisOpnieuw };
