/* DE STAND VAN HET API-SPOOR, STAPSGEWIJS: hetzelfde als ./spoorstand.js, maar deze keten staat OUDSTE EERST in een
   kaart met een doorlopende teller. Een regel erbij komt dus achteraan, en de ring haalt vooraan weg.

   DE TEKST BESLIST. Staat de bekende tekst er letterlijk in, dan wordt alleen het nieuwe ontleed en nagerekend. Een
   AVG-wissing herzegelt het hele venster; dan past er niets meer en gaat alles opnieuw.

   WIE NET GEWIST IS, KOMT NIET TERUG. Een verzoek dat al onderweg was, brengt nog een regel met zijn sleutel mee. Is er
   sinds `basis` (wat het verzoek kende) gewist, dan komt zo'n regel er als "gewist" bij, net als in ./verzoekspoor-api.js. */
'use strict';

const { commandHeel, commandHash } = require('../lib/zegelketen');
const { gebroken } = require('./spoorketen');
const { API_MAX, WISSING } = require('./verzoekspoor-wissing');

const KOP = '{"commandJournaal":[', MIDDEN = '],"commandJournaalTotaal":';
const lijstVan = (v) => (v && Array.isArray(v.commandJournaal) ? v.commandJournaal : []);
const totaalVan = (v) => Number((v && v.commandJournaalTotaal) || 0);
const tekstVan = (rij) => JSON.stringify(rij);
const heelTekst = (lijf, totaal) => KOP + lijf + MIDDEN + totaal + '}';

function laad(tekst) {
  const kaart = tekst == null ? {} : JSON.parse(tekst);
  const h = kaart && typeof kaart === 'object' ? kaart : {};
  const rijen = lijstVan(h), totaal = totaalVan(h), ok = commandHeel(rijen);
  let teksten = null;
  if (ok) { teksten = rijen.map(tekstVan); if (heelTekst(teksten.join(','), totaal) !== tekst) teksten = null; }
  return { tekst: tekst == null ? null : tekst, kaart: h, rijen, totaal, ok, snel: !!teksten, lengtes: teksten && teksten.map((t) => t.length) };
}

function volg(oud, tekst) {
  if (oud && oud.tekst === tekst) return oud;
  if (!oud || !oud.snel || tekst == null || !oud.rijen.length || !tekst.startsWith(KOP)) return laad(tekst);
  const eind = tekst.lastIndexOf(MIDDEN), staart = eind < 0 ? '' : tekst.slice(eind + MIDDEN.length, -1);
  const totaal = Number(staart), k = totaal - oud.totaal;
  if (!/^\d+$/.test(staart) || !tekst.endsWith('}') || k < 1) return laad(tekst);
  const weg = Math.max(0, oud.rijen.length + k - API_MAX);
  if (weg >= oud.rijen.length) return laad(tekst);
  let van = KOP.length;
  for (let i = 0; i < weg; i++) van += oud.lengtes[i] + 1;
  const blijft = oud.tekst.slice(van, oud.tekst.lastIndexOf(MIDDEN)), grens = KOP.length + blijft.length;
  if (tekst.slice(KOP.length, grens) !== blijft || tekst.charCodeAt(grens) !== 44) return laad(tekst);
  let erbij;
  try { erbij = JSON.parse('[' + tekst.slice(grens + 1, eind) + ']'); } catch (e) { return laad(tekst); }
  const teksten = erbij.map(tekstVan);
  if (erbij.length !== k || teksten.join(',') !== tekst.slice(grens + 1, eind) ||
      !commandHeel([oud.rijen[oud.rijen.length - 1], ...erbij])) return laad(tekst);
  return maakStand(tekst, oud.rijen.slice(weg).concat(erbij), totaal, oud.lengtes.slice(weg).concat(teksten.map((t) => t.length)));
}
const maakStand = (tekst, rijen, totaal, lengtes) => ({ tekst, kaart: null, rijen, totaal, ok: true, snel: true, lengtes });

/* Wie is er sinds `basis` gewist? De wisregel noemt hem niet, dus dat blijkt uit de regels die beide kennen. */
function gewistSinds(stand, basis) {
  const nieuw = Math.min(stand.rijen.length, Math.max(0, stand.totaal - totaalVan(basis)));
  if (!basis || !nieuw || !stand.rijen.slice(-nieuw).some((r) => r.actie === WISSING && r.actor === 'systeem')) return new Set();
  const was = new Map(lijstVan(basis).map((r) => [r.id, r.actor]));
  return new Set(stand.rijen.filter((r) => r.actor === 'gewist' && was.has(r.id) && was.get(r.id) !== 'gewist').map((r) => was.get(r.id)));
}

/* `kernen` erbij, de oudste eerst. Een NIEUWE stand; de oude blijft geldig bij haar eigen tekst. */
function hangAan(stand, kernen, basis) {
  if (!stand.ok) gebroken('apiSpoor', 'database', 'De actuele apiSpoor-keten is gebroken.');
  if (!kernen.length) return stand;
  const gewist = gewistSinds(stand, basis), erbij = [];
  let vorig = stand.rijen.length ? stand.rijen[stand.rijen.length - 1].zegel : null;
  for (const k of kernen) {
    const kern = { ...k, vorig, ...(gewist.has(k.actor) ? { actor: 'gewist' } : {}) };
    const regel = { ...kern, zegel: commandHash(kern) };
    erbij.push(regel); vorig = regel.zegel;
  }
  const alle = stand.rijen.concat(erbij), weg = Math.max(0, alle.length - API_MAX), rijen = weg ? alle.slice(weg) : alle;
  const totaal = stand.totaal + erbij.length;
  if (!stand.snel || weg >= stand.rijen.length)
    return laad(JSON.stringify({ ...stand.kaart, commandJournaal: rijen, commandJournaalTotaal: totaal }));
  const teksten = erbij.map(tekstVan);
  let van = KOP.length;
  for (let i = 0; i < weg; i++) van += stand.lengtes[i] + 1;
  const lijf = stand.tekst.slice(van, stand.tekst.lastIndexOf(MIDDEN)) + ',' + teksten.join(',');
  return maakStand(heelTekst(lijf, totaal), rijen, totaal, stand.lengtes.slice(weg).concat(teksten.map((t) => t.length)));
}

/* `waarde` gaat het gedeelde geheugen in; de stand houdt haar eigen lijst. */
const waardeVan = (s) => ({ ...(s.kaart || {}), commandJournaal: s.rijen.slice(), commandJournaalTotaal: s.totaal });

function maak() {
  let bekend = null;
  const bij = (tekst) => (bekend = volg(bekend, tekst));
  return {
    schrijf(tekst, kernen, basis) {
      const na = hangAan(bij(tekst), kernen, basis);
      return { bestaat: true, waarde: waardeVan(na), dbJson: na.tekst, vast: () => { bekend = na; } };
    },
    lees(tekst) { const s = bij(tekst); return s.snel ? waardeVan(s) : JSON.parse(tekst); },
    is: (kaart, tekst) => !!bekend && bekend.snel && bekend.tekst === tekst && !!kaart && Object.keys(kaart).length === 2 &&
      kaart.commandJournaalTotaal === bekend.totaal && lijstVan(kaart).length === bekend.rijen.length &&
      lijstVan(kaart).every((rij, i) => rij === bekend.rijen[i]),
    stand: () => bekend
  };
}

module.exports = { maak, laad, volg, hangAan };
