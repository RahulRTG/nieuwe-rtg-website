/* School (deelmodule): wat er van een peiling bewaard wordt.

   Een anoniem antwoord stond hier als eigen regel, en het merk van de deelnemer
   in een lijst ernaast. Bij elk antwoord kregen ze er allebei een regel bij, dus
   het derde merk hoorde bij het derde antwoord. En het merk was na te rekenen met
   alleen de opslag: het geheim van de school staat er zelf in.

   Nu zijn het twee dingen die niet aan elkaar te leggen zijn:
     telling    per stelling hoe vaak een 1 tot en met 5 is gegeven. Het losse
                antwoord bestaat na het optellen niet meer.
     merken     DAT iemand meedeed, als HMAC onder een sleutel die niet in de
                database staat (accounts.merkVoor). Ze zijn er om niemand twee
                keer te laten antwoorden, en gaan weg als de peiling sluit.

   `antwoorden` blijft hier leeg. De vorige versie leest die lijst bij elke peiling
   en valt om als hij er niet is; na een rollback deed het dashboard van de school het
   dan niet meer. Wat zij erin zet, gaat bij de volgende start van deze versie op in
   de telling. Wie bij beide versies antwoordde, telt een keer.

   Zonder die sleutel wordt er niet geantwoord. Is de sleutel vervangen terwijl
   een peiling loopt, dan herkent niemand de oude merken meer; ook dan gaat er
   geen antwoord bij, want het kan een tweede zijn. De school zet een nieuwe uit.

   Wat dit niet kan: wie de gemiddelden vlak voor en vlak na een enkel antwoord
   bekijkt, rekent uit wat dat antwoord was. Dat ligt aan een uitslag die
   meeloopt (./peiling.js) en niet aan wat hier staat. */
'use strict';

const DOEL = 'school-peiling-v1';
const HOOGSTE = 5;

const nieuw = (stellingen) => ({ aantal: 0, telling: stellingen.map(() => Array(HOOGSTE).fill(0)), merken: [], antwoorden: [] });

// Van welke sleutel de merken van een peiling zijn, zonder iets over die sleutel te zeggen.
const sleutelmerk = (merkVoor) => { const m = merkVoor(DOEL + '|kid', 'sleutel'); return m ? 's-' + m.slice(0, 8) : null; };

function tel(p, scores) {
  p.aantal++;
  scores.forEach((x, i) => { if (x >= 1 && x <= HOOGSTE) p.telling[i][x - 1]++; });
}

/* `stempel` is het merk van deze deelnemer. Weigeren of meetellen, nooit half. */
function doeMee(p, stempel, scores, merkVoor) {
  const sleutel = sleutelmerk(merkVoor);
  if (!sleutel || !stempel) return { status: 503, error: 'Antwoorden kan nu niet: we kunnen het niet anoniem bewaren. Probeer het later opnieuw.' };
  if (p.merken.includes(stempel)) return { status: 409, error: 'Er is voor u al geantwoord op deze peiling.' };
  if (p.sleutel && p.sleutel !== sleutel) return { status: 409, error: 'Deze peiling neemt geen antwoorden meer aan. Vraag de school om een nieuwe.' };
  p.sleutel = sleutel;
  p.merken.push(stempel);
  tel(p, scores);
  return { ok: true };
}

/* Per stelling het aantal scores en, vanaf `minimum`, het gemiddelde op een
   decimaal. */
const perStelling = (p, minimum) => p.stellingen.map((stelling, i) => {
  const t = p.telling[i] || [], aantal = t.reduce((n, x) => n + x, 0);
  const som = t.reduce((n, x, j) => n + x * (j + 1), 0);
  return { stelling, aantal, gemiddelde: aantal >= minimum ? Math.round((som / aantal) * 10) / 10 : null };
});

/* De peilingen van voor 22 december 2026 (../opzet/stemgeheim-overgang.js): de
   antwoorden opgeteld en weg, en om elk merk het zegel, zonder te weten van wie
   het is. Een peiling met een telling waar toch een los antwoord of een kaal merk bij
   staat, is van de vorige versie na een rollback. Die zette ze samen neer, dus het
   eerste kale merk hoort bij het eerste antwoord; `doeMee` weigert wie er al was. */
const peilingen = (foundation) => Object.values((foundation && foundation.scholen) || {})
  .flatMap(sch => (Array.isArray(sch.peilingen) ? sch.peilingen : []));
const ZEGEL = /^[0-9a-f]{32}$/;
const rest = (p) => p.antwoorden.length > 0 || p.merken.some(m => !ZEGEL.test(m)) || (!p.open && p.merken.length > 0);
const oud = (p) => !!p && Array.isArray(p.antwoorden) && (!p.telling || rest(p));
function neemOver(p, merkVoor) {
  const { antwoorden, merken } = p, los = merken.filter(m => !ZEGEL.test(m));
  Object.assign(p, { antwoorden: [], merken: merken.filter(m => ZEGEL.test(m)) });
  antwoorden.forEach((a, i) => { if (los[i]) doeMee(p, merkVoor(DOEL, los[i]), (a.scores || []).slice(0, p.telling.length), merkVoor); });
  if (!p.open) p.merken = [];
}
const nodig = (foundation) => peilingen(foundation).some(oud);
function zetOm(foundation, merkVoor) {
  const sleutel = sleutelmerk(merkVoor);
  for (const p of peilingen(foundation).filter(oud)) {
    const verder = !!p.telling, merken = p.open || (verder && p.antwoorden.length) ? (p.merken || []) : [];
    if (merken.length && !sleutel) throw new Error('school/peiling: zonder sleutel voor ' + DOEL + ' gaan de oude merken niet om.');
    if (verder) { neemOver(p, merkVoor); continue; }
    const antwoorden = p.antwoorden;
    Object.assign(p, nieuw(p.stellingen || []), { merken: merken.map(m => merkVoor(DOEL, m)) });
    if (merken.length) p.sleutel = sleutel;
    for (const a of antwoorden) tel(p, (a.scores || []).slice(0, p.telling.length));
  }
}

// Open peilingen die door een andere sleutel geen antwoord meer aannemen (scripts/sessiesleutel.js).
const gestopt = (foundation, merkVoor) => peilingen(foundation).filter(p => p && p.open && p.sleutel && p.sleutel !== sleutelmerk(merkVoor)).length;

module.exports = { DOEL, nieuw, doeMee, perStelling, nodig, zetOm, gestopt };
