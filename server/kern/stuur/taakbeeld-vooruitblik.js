/* DE VOORUITBLIK IN HET TAAKBEELD -- maakt de al berekende gevolgvoorspelling
   (./gevolgcontract/voorspelling.js) en Plan Twin (./plantweeling.js) zichtbaar
   voor de mens in de Edge, zonder een tweede rekenlaag of uitvoeringsweg.

   WAAROM APART VAN ./taakbeeld.js. taakbeeld.js projecteert bevoegdheid en
   uitvoering per stap en nadert de omvangband van 10 kB; deze module projecteert
   uitsluitend de droogloop-vooruitblik en het bewijszegel uit de bronnen die
   ./lusstap-plan.js al op `plan.gevolg` en `plan.tweeling` meelevert.

   EERLIJK OVER ONBEKENDEN (PROOF.md, FABRIC.md):
   - een niet-gemeten stap wordt nooit voorgesteld als "geen effect";
   - een droogloop verandert de werkelijkheid nooit en reserveert niets;
   - interne paden (/api/...) en collectienamen komen niet in de menstekst. */
'use strict';

const MAX_TEKST = 200;
const SIMULEERBAARHEID = new Set(['exact', 'benaderend', 'niet-beschikbaar']);
const GEVOLG_GRADEN = new Set(['gemeten', 'geen-effect-gemeten', 'onvolledig', 'onbekend']);
const STANDEN = new Set(['VOLLEDIG', 'GEDEELTELIJK', 'ONBEKEND']);

function tekst(x) {
  return String(x == null ? '' : x).replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEKST);
}

function geldig(set, waarde, terugval) {
  return set.has(waarde) ? waarde : terugval;
}

function zoekStap(lijst, stap) {
  if (!Array.isArray(lijst) || !stap) return null;
  if (stap.id) {
    const opId = lijst.find((x) => x && x.id === stap.id);
    if (opId) return opId;
  }
  if (stap.capability) {
    return lijst.find((x) => x && x.capability === stap.capability) || null;
  }
  return null;
}

function stapVoorMens({ simuleerbaarheid, gevolgGraad, verklaringStand }) {
  if (simuleerbaarheid === 'exact') return 'vooruitblik: exact doorgerekend';
  if (gevolgGraad === 'geen-effect-gemeten') {
    return verklaringStand === 'VOLLEDIG'
      ? 'vooruitblik: gemeten zonder opslagwijziging, contract volledig'
      : 'vooruitblik: gemeten zonder opslagwijziging';
  }
  if (gevolgGraad === 'gemeten') {
    return verklaringStand === 'VOLLEDIG'
      ? 'vooruitblik: effect gemeten en volledig verklaard (benaderend)'
      : 'vooruitblik: effect gemeten (benaderend), contract nog onvolledig';
  }
  if (gevolgGraad === 'onvolledig') {
    return 'vooruitblik: effect deels gemeten (benaderend)';
  }
  if (verklaringStand === 'VOLLEDIG') {
    return 'vooruitblik: gevolg verklaard (benaderend), nog niet gemeten';
  }
  return 'vooruitblik: nog niet gemeten of verklaard';
}

function vooruitblikVanStap(stap, plan) {
  if (!plan || (!plan.tweeling && !plan.gevolg)) return null;
  const sc = zoekStap(plan.tweeling && plan.tweeling.scenarios, stap);
  const g = zoekStap(plan.gevolg && plan.gevolg.stappen, stap) || (sc && sc.gevolg) || null;
  if (!sc && !g) return null;

  const gevolgGraad = geldig(GEVOLG_GRADEN, g && g.graad, 'onbekend');
  const verklaringStand = geldig(STANDEN, g && g.verklaring && g.verklaring.stand, 'ONBEKEND');
  const waarborgStand = geldig(STANDEN, sc && sc.waarborg && sc.waarborg.stand, 'ONBEKEND');
  const standaardSim = (gevolgGraad !== 'onbekend' || verklaringStand === 'VOLLEDIG') ? 'benaderend' : 'niet-beschikbaar';
  const simuleerbaarheid = geldig(SIMULEERBAARHEID, sc && sc.simuleerbaarheid, standaardSim);

  return {
    simuleerbaarheid,
    gevolgGraad,
    verklaringStand,
    waarborgStand,
    verandertWerkelijkheid: !!(plan.tweeling && plan.tweeling.verandertWerkelijkheid),
    voorMens: stapVoorMens({ simuleerbaarheid, gevolgGraad, verklaringStand })
  };
}

function telSimuleerbaarheid(plan) {
  const tw = plan && plan.tweeling;
  if (tw && tw.telling) {
    return {
      exact: Number(tw.telling.exact) || 0,
      benaderend: Number(tw.telling.benaderend) || 0,
      nietBeschikbaar: Number(tw.telling['niet-beschikbaar']) || 0
    };
  }
  const uit = { exact: 0, benaderend: 0, nietBeschikbaar: 0 };
  for (const s of (plan && plan.stappen) || []) {
    const v = vooruitblikVanStap(s, plan);
    if (!v) continue;
    if (v.simuleerbaarheid === 'exact') uit.exact++;
    else if (v.simuleerbaarheid === 'benaderend') uit.benaderend++;
    else uit.nietBeschikbaar++;
  }
  return uit;
}

function samenvattingVoorMens(telling) {
  const gewogen = telling.exact + telling.benaderend;
  const totaal = gewogen + telling.nietBeschikbaar;
  if (!totaal) return null;
  if (gewogen === totaal) {
    const enkel = totaal === 1 ? '1 stap' : totaal + ' van ' + totaal + ' stappen';
    return 'Vooruitblik (droogloop): ' + enkel + ' vooraf gewogen; nog niets gewijzigd of gereserveerd.';
  }
  if (!gewogen) {
    return 'Vooruitblik (droogloop): voor deze stappen is nog geen meting of verklaring beschikbaar; nog niets gewijzigd of gereserveerd.';
  }
  const open = telling.nietBeschikbaar === 1 ? '1 stap nog ongemeten' : telling.nietBeschikbaar + ' stappen nog ongemeten';
  return 'Vooruitblik (droogloop): ' + gewogen + ' van ' + totaal + ' stappen vooraf gewogen; ' + open + '. Nog niets gewijzigd of gereserveerd.';
}

function vooruitblikVanPlan(plan) {
  if (!plan || (!plan.tweeling && !plan.gevolg)) return null;
  const telling = telSimuleerbaarheid(plan);
  const totaal = telling.exact + telling.benaderend + telling.nietBeschikbaar;
  if (!totaal) return null;
  const tw = plan.tweeling || null;
  return {
    soort: 'plan-twin',
    verandertWerkelijkheid: !!(tw && tw.verandertWerkelijkheid),
    telling,
    onbekendAantal: telling.nietBeschikbaar,
    samenvattingVoorMens: samenvattingVoorMens(telling),
    grens: tekst((tw && tw.grens) ||
      'Deze vooruitblik vergelijkt eerdere metingen en verklaringen. Er is niets gewijzigd, gereserveerd of betaald.')
  };
}

// Het volle plan reist al mee via `taak`; in `stuur` gaat het ruwe planobject niet nog eens mee.
function zonderPlan(actie) {
  if (!actie || typeof actie !== 'object') return actie;
  return Object.fromEntries(Object.entries(actie).filter(([k]) => k !== 'plan'));
}

module.exports = { vooruitblikVanPlan, vooruitblikVanStap, zonderPlan };
