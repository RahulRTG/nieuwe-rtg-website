/* DE STAND VAN HET HANDELINGSSPOOR, STAPSGEWIJS (handelingLog: nieuwste eerst, ring aan de staart).

   WAAROM. Elk geslaagd schrijfverzoek zet er een regel bij. Dat kostte per verzoek het hele spoor: een kopie
   voor het verzoek, drie keer ontleden, twee keer de hele keten narekenen en alles opnieuw wegschrijven. Bij
   20.000 regels was dat ruim een seconde per handeling, en de ring houdt er 50.000 (gemeten 29 december 2026).

   WAT HIER STAAT. Wat dit proces van het spoor weet, hangt aan de TEKST die in de database staat: de rijen,
   de lengte van elke rij in die tekst, en of de keten is nagelopen. Komt er een andere tekst binnen, dan is
   die bijna altijd de bekende tekst met nieuwe regels ervoor en soms de oudste eraf. Dat wordt LETTERLIJK
   nagekeken (`volg`): staat de bekende tekst er teken voor teken in, dan worden alleen de nieuwe regels
   ontleed en nagerekend. Past het niet, dan gaat alles opnieuw (`laad`), zoals het altijd ging.

   ELK TEKEN IS DUS NAGEREKEND: het staat in een tekst die hier al is nagelopen, of het wordt nu nagelopen.
   Een regel die iemand in de database verandert, verandert de tekst, en dan past zij nergens meer op.

   DE UITKOMST IS DEZELFDE TEKST als die van de samenvoeging in ./verzoekspoor-handelingen.js.
   test/spoorstand.test.js legt beide naast elkaar over willekeurige reeksen. */
'use strict';

const keten = require('../lib/keten');
const { conflict, gebroken } = require('./spoorketen');

const MAX = 50000;   // dezelfde ring als lib/handelingsspoor.js en ./verzoekspoor-handelingen.js
const tekstVan = (rij) => JSON.stringify(rij);
const heel = (oordeel) => oordeel.ok && oordeel.zonderKeten === 0;

/* Alles opnieuw, uit de tekst. `snel`: de keten is heel, er staan geen regels van voor de keten in, en de
   tekst is precies wat JSON.stringify van de rijen geeft. Alleen dan kloppen de lengtes met de tekst. */
function laad(tekst) {
  const rijen = tekst == null ? [] : JSON.parse(tekst);
  if (!Array.isArray(rijen)) conflict('handelingLog is geen lijst.');
  const oordeel = keten.verifieer(rijen);
  const net = tekst == null || JSON.stringify(rijen) === tekst;
  return { tekst: tekst == null ? null : tekst, rijen, lengtes: net ? rijen.map((r) => tekstVan(r).length) : null,
    ok: oordeel.ok, heel: heel(oordeel), snel: heel(oordeel) && net };
}

/* De stand bij `tekst`, uit de stand die er al was. */
function volg(oud, tekst) {
  if (oud && oud.tekst === tekst) return oud;
  if (!oud || !oud.snel || oud.tekst == null || tekst == null || !oud.rijen.length) return laad(tekst);
  const n = oud.rijen.length, kop = oud.tekst.substr(1, oud.lengtes[0]);
  const plek = tekst.indexOf(kop, 1);
  if (plek < 1 || tekst.charCodeAt(tekst.length - 1) !== 93) return laad(tekst);
  // Vanaf `plek` staat er een begin van het oude lijf, en daarna alleen nog de sluithaak.
  const lijf = tekst.length - 1 - plek;
  if (lijf > oud.tekst.length - 2 || tekst.slice(plek, plek + lijf) !== oud.tekst.slice(1, 1 + lijf)) return laad(tekst);
  // Wat er van het oude lijf af is, zijn hele rijen aan de staart: de ring.
  let rest = oud.tekst.length - 2 - lijf, weg = 0;
  while (rest > 0 && weg < n) rest -= oud.lengtes[n - 1 - weg++] + 1;
  if (rest !== 0 || weg >= n) return laad(tekst);
  let erbij = [], teksten = [];
  if (plek > 1) {
    if (tekst.charCodeAt(plek - 1) !== 44) return laad(tekst);
    try { erbij = JSON.parse('[' + tekst.slice(1, plek - 1) + ']'); } catch (e) { return laad(tekst); }
    teksten = erbij.map(tekstVan);
    if (teksten.join(',') !== tekst.slice(1, plek - 1) || !heel(keten.verifieer(erbij.concat([oud.rijen[0]])))) return laad(tekst);
  }
  return { tekst, rijen: erbij.concat(weg ? oud.rijen.slice(0, n - weg) : oud.rijen),
    lengtes: teksten.map((t) => t.length).concat(weg ? oud.lengtes.slice(0, n - weg) : oud.lengtes), ok: true, heel: true, snel: true };
}

/* `kernen` erbij, de oudste eerst: elke regel hangt aan de kop van dat moment, zoals keten.noteerIn dat doet.
   Geeft een NIEUWE stand; de oude blijft geldig bij haar eigen tekst, ook als deze vastlegging terugdraait. */
function hangAan(stand, kernen, max = MAX) {
  if (!stand.ok) gebroken('handelingLog', 'database', 'De actuele handelingLog-keten is gebroken.');
  if (!kernen.length) return stand;
  const erbij = [];
  for (const kern of kernen) erbij.unshift(keten.hangAan(erbij.length ? erbij : stand.rijen, kern));
  const rijen = erbij.concat(stand.rijen);
  if (!stand.snel) {
    // Het lange pad: alles opnieuw uitschrijven. Daarna is de tekst wel precies die van de rijen.
    if (rijen.length > max) rijen.length = max;
    const tekst = JSON.stringify(rijen);
    return { tekst, rijen, lengtes: stand.heel ? rijen.map((r) => tekstVan(r).length) : null, ok: true, heel: stand.heel, snel: stand.heel };
  }
  const teksten = erbij.map(tekstVan), lengtes = teksten.map((t) => t.length).concat(stand.lengtes);
  let tekst = '[' + teksten.join(',') + (stand.rijen.length ? ',' + stand.tekst.slice(1) : ']');
  while (rijen.length > max) {
    // De oudste rij eraf: een komma, de rij zelf en de sluithaak.
    const lang = lengtes.pop();
    rijen.pop();
    if (tekst.charCodeAt(tekst.length - lang - 2) !== 44) return hangAan({ ...stand, snel: false }, kernen, max);
    tekst = tekst.slice(0, tekst.length - lang - 2) + ']';
  }
  return { tekst, rijen, lengtes, ok: true, heel: true, snel: true };
}

/* Per proces een laatste stand. Aan de tekst is te zien of zij nog geldt. */
function maak() {
  let bekend = null;
  const bij = (tekst) => (bekend = volg(bekend, tekst));
  return {
    /* Onder het rijslot: `tekst` is wat er nu staat, of null. Geeft wat er komt te staan. */
    schrijf(tekst, kernen, basis, max) {
      const na = hangAan(bij(tekst), kernen, max);
      // `waarde` gaat het gedeelde geheugen in en kan daar ter plekke veranderen; de stand houdt haar eigen lijst.
      return { bestaat: true, waarde: na.rijen.slice(), dbJson: na.tekst, vast: () => { bekend = na; } };
    },
    /* Wat een ander vastlegde: de rijen bij die tekst, zonder alles opnieuw te ontleden. */
    lees(tekst) { return bij(tekst).rijen.slice(); },
    /* Is deze lijst nog precies wat hier bij `tekst` is gepubliceerd? Rij voor rij hetzelfde object. */
    is: (lijst, tekst) => !!bekend && bekend.tekst === tekst && Array.isArray(lijst) &&
      lijst.length === bekend.rijen.length && lijst.every((rij, i) => rij === bekend.rijen[i]),
    stand: () => bekend
  };
}

/* Per logboek een stand (het API-spoor: ./spoorstand-api.js). Schrijven en inlezen delen haar, net als de laatst bekende teksten. */
const per = new WeakMap();
function van(ctx) {
  const k = ctx.laatsteJson;
  if (!per.has(k)) per.set(k, { __proto__: null, handelingLog: maak(), apiSpoor: require('./spoorstand-api').maak() });
  return per.get(k);
}

module.exports = { maak, van, laad, volg, hangAan, MAX };
