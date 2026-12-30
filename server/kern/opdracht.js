/* RTG School: de vorm van een inleveropdracht -- de vragen die zowel de leraar
   als de leerling als de rest van het huis (dagplan, agenda, belasting) stelt.

   De opdracht zelf woont in de klas (k.opdrachten). Een INZENDING is van een of
   meer leerlingen (groepswerk) en heeft een eigen, willekeurig id: daardoor kan
   er anoniem worden beoordeeld zonder dat het id verraadt van wie hij is.

   TE LAAT IS EEN FEIT EN GEEN STRAF. Werk na de inleverdag komt gewoon binnen,
   met "na de inleverdag" erbij. Er gaat geen punt af; wat dat betekent is aan
   de leraar. */
const opdrachtenVan = (k) => k.opdrachten || [];
const inzendingen = (o) => Object.values(o.werk || {});
const inzendingVan = (o, sleutel) => inzendingen(o).find(w => w.leden.includes(sleutel)) || null;
const groepVan = (o, sleutel) => (o.groepen || []).find(g => g.includes(sleutel)) || [sleutel];

/* Groepen zoals de leraar ze invult: een leerling zit in hoogstens een groep, en
   alleen leerlingen van deze klas. Een groep van een is geen groep. */
function leesGroepen(ruw, leerlingen) {
  const groepen = (Array.isArray(ruw) ? ruw : []).map(g => [...new Set((Array.isArray(g) ? g : []).map(String))]).filter(g => g.length > 1);
  const alle = groepen.flat();
  if (new Set(alle).size !== alle.length) return { error: 'Een leerling zit in hoogstens een groep.' };
  if (alle.some(s => !(leerlingen || []).some(l => l.sleutel === s))) return { error: 'Een van deze leerlingen zit niet in jouw klas.' };
  return { groepen };
}

/* De inleverdag voor deze leerling: zijn uitstel, anders die van de klas. */
const deadlineVoor = (o, sleutel) =>
  (o.uitstel && Object.hasOwn(o.uitstel, sleutel) && o.uitstel[sleutel]) || o.deadline || null;

/* Kan deze leerling nu inleveren? Uitstel houdt de deur open tot en met die
   dag, ook als de opdracht voor de rest dicht is. */
function kanInleveren(o, sleutel, vandaag) {
  const w = inzendingVan(o, sleutel);
  if (w && w.stand === 'beoordeeld') return { mag: false, waarom: 'Deze opdracht is al beoordeeld.' };
  const uitstel = o.uitstel && Object.hasOwn(o.uitstel, sleutel) ? o.uitstel[sleutel] : null;
  if (o.status !== 'open' && !(uitstel && uitstel >= vandaag)) return { mag: false, waarom: 'Deze opdracht is gesloten.' };
  return { mag: true };
}

/* Staat er voor deze leerling nog iets te doen? Ook "terug van de leraar". */
function staatOpen(o, sleutel, vandaag) {
  const w = inzendingVan(o, sleutel);
  return (!w || w.stand === 'terug') && kanInleveren(o, sleutel, vandaag).mag;
}
const openVoor = (k, sleutel, vandaag) => opdrachtenVan(k).filter(o => staatOpen(o, sleutel, vandaag));
const teBeoordelen = (k) => opdrachtenVan(k).reduce((n, o) => n + inzendingen(o).filter(w => w.stand === 'ingeleverd').length, 0);

/* PEERFEEDBACK verdelen: een kring. Iedere schrijver leest de volgende(n) in
   een geschudde rij, dus niemand krijgt zijn eigen werk en iedereen krijgt er
   evenveel. Onder de drie inzendingen kan het niet: met twee weet je precies
   van wie je feedback komt. Alleen werk met TEKST doet mee: foto's en pdf's
   gaan nooit naar een klasgenoot. */
const MINIMUM_PEER = 3;
function verdeel(o, aantal, schud) {
  const rij = schud(inzendingen(o).filter(w => w.stand === 'ingeleverd' && w.versies[w.versies.length - 1].tekst));
  if (rij.length < MINIMUM_PEER) return null;
  const n = Math.min(Math.max(1, aantal), rij.length - 1, 3);
  const uit = [];
  rij.forEach((w, i) => {
    for (const lid of w.leden) for (let s = 1; s <= n; s++) uit.push({ van: lid, voor: rij[(i + s) % rij.length].id });
  });
  return uit;
}

module.exports = { leesGroepen, opdrachtenVan, inzendingen, inzendingVan, groepVan, deadlineVoor, kanInleveren,
  staatOpen, openVoor, teBeoordelen, verdeel, MINIMUM_PEER };
