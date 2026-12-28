/* RTG School: de rubric -- waarop een opdracht wordt beoordeeld, vooraf gezegd.

   Een cijfer onder een werkstuk zonder uitleg leert een kind niets. Een rubric
   zegt per criterium welke niveaus er zijn, en de leerling ziet hem VOORDAT hij
   begint. Zuivere regels, geen opslag.

   Drie regels:

   1. HET CIJFER IS EEN VOORSTEL. De punten rekenen mee, de leraar beslist --
      dezelfde regel als bij de toets.
   2. EEN HALVE BEOORDELING GEEFT GEEN VOORSTEL. Een criterium dat niet is
      ingevuld, telt niet als nul; dan is er gewoon nog geen getal.
   3. EEN NIVEAU GAAT OVER HET WERK. Het hangt aan deze inzending en wordt
      nergens opgeteld tot een stand over het kind. */
const MAX_CRITERIA = 8;
const MAX_NIVEAUS = 5;
const MAX_PUNTEN = 20;

/* Geeft { rubric } of { error }. Rommel wordt geweigerd, niet verbouwd. */
function leesRubric(invoer, schoon) {
  if (invoer == null || (Array.isArray(invoer) && !invoer.length)) return { rubric: [] };
  if (!Array.isArray(invoer) || invoer.length > MAX_CRITERIA)
    return { error: 'Een rubric heeft hoogstens ' + MAX_CRITERIA + ' criteria.' };
  const rubric = [];
  for (const c of invoer) {
    const naam = schoon(c && c.naam, 80);
    const ruw = Array.isArray(c && c.niveaus) ? c.niveaus : [];
    if (!naam) return { error: 'Geef elk criterium een naam.' };
    if (ruw.length < 2 || ruw.length > MAX_NIVEAUS)
      return { error: 'Criterium "' + naam + '" heeft 2 tot ' + MAX_NIVEAUS + ' niveaus nodig.' };
    const niveaus = ruw.map(n => ({ naam: schoon(n && n.naam, 60), punten: Number(n && n.punten) }));
    if (niveaus.some(n => !n.naam || !Number.isFinite(n.punten) || n.punten < 0 || n.punten > MAX_PUNTEN))
      return { error: 'Elk niveau van "' + naam + '" heeft een naam en 0 tot ' + MAX_PUNTEN + ' punten.' };
    if (Math.max(...niveaus.map(n => n.punten)) <= 0)
      return { error: 'Bij "' + naam + '" is geen enkel punt te halen.' };
    rubric.push({ id: 'c' + (rubric.length + 1), naam, niveaus });
  }
  return { rubric };
}

/* scores: { criteriumId: index van het niveau }. */
function leesScores(rubric, invoer) {
  const uit = {};
  for (const c of rubric) {
    if (!invoer || !Object.hasOwn(invoer, c.id) || invoer[c.id] == null || invoer[c.id] === '') continue;
    const ix = Number(invoer[c.id]);
    if (!Number.isInteger(ix) || ix < 0 || ix >= c.niveaus.length)
      return { error: 'Dat niveau bestaat niet bij "' + c.naam + '".' };
    uit[c.id] = ix;
  }
  return { scores: uit };
}

function voorstel(rubric, scores) {
  if (!rubric.length || rubric.some(c => !Object.hasOwn(scores, c.id))) return null;
  let punten = 0, max = 0;
  for (const c of rubric) {
    punten += c.niveaus[scores[c.id]].punten;
    max += Math.max(...c.niveaus.map(n => n.punten));
  }
  return { punten, max, cijfer: Math.round((1 + 9 * (punten / max)) * 10) / 10 };
}

/* Een eerste rubric zonder model: vaste vorm, met het leerdoel erin. De leraar
   past hem aan; er wordt niets opgeslagen tot hij de opdracht klaarzet. */
const TREDEN = [{ naam: 'Nog niet', punten: 0 }, { naam: 'Deels', punten: 1 }, { naam: 'Ja', punten: 2 }, { naam: 'Ja, en meer dan gevraagd', punten: 3 }];
function concept(doel) {
  // een leerdoel dat je met een opdracht laat zien, brengt zijn eigen punten mee
  const namen = doel && doel.maken ? doel.maken.punten : [doel ? 'De stof klopt: ' + doel.naam : 'De inhoud klopt',
    'Je laat zien hoe je eraan komt', 'Een ander kan het volgen'];
  return namen.map(naam => ({ naam: naam.slice(0, 80), niveaus: TREDEN.map(t => Object.assign({}, t)) }));
}

module.exports = { leesRubric, leesScores, voorstel, concept, MAX_CRITERIA };
