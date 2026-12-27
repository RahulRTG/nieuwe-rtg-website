/* Merge van apiSpoor: oudste eerst, oplopende teller en gecontroleerde AVG-wissing.
   Zelfstandig domeincontract onder het PostgreSQL-collectieslot.

   EEN WISSING GAAT SAMEN MET WAT ANDEREN INTUSSEN SCHREVEN. Een verzoek werkt op
   een kopie en landt pas aan het eind. "Verwijder mijn gegevens" herzegelt het
   hele venster, en tot 27 december 2026 kon die herschrijving alleen landen als er
   sinds het begin van het verzoek niemand anders iets had vastgelegd. Op een site
   waar altijd iemand iets bewaart, kreeg het lid dus elke keer "laad opnieuw en
   probeer nogmaals". En wie iets bewaarde terwijl een ander zich liet wissen, kreeg
   dezelfde weigering. Beide kanten worden nu op de actuele stand overgedaan:
     - een wissing op regels van anderen: dezelfde actor eruit, opnieuw gezegeld
       (./verzoekspoor-wissing.js);
     - gewone regels op een spoor waaruit intussen iemand gewist is: erachteraan.
       Een regel van juist die persoon komt er dan ook als "gewist" bij, anders zet
       een verzoek dat nog onderweg was zijn sleutel terug.
   Twee wissingen op hetzelfde moment blijven een conflict: de getekende uitleg voor
   het externe anker is op een stand gerekend en past niet op twee. */
'use strict';
const { conflict, gebroken, commandHash, commandHeel, zonder } = require('./spoorketen');
const { API_MAX, WISSING, valideerWissing, wisOpnieuw } = require('./verzoekspoor-wissing');
const json = v => JSON.stringify(v);
const lijstVan = v => Array.isArray(v.commandJournaal) ? v.commandJournaal : [];
const totaalVan = v => Number(v.commandJournaalTotaal || 0);

/* commandJournaal staat oudste-eerst. Door afkap is de gedeelde basis dus een
   ongewijzigde suffix van de oude lijst; nieuwe regels staan erachter. */
function commandToevoegingen(basis, variant, naam) {
  const b = Array.isArray(basis) ? basis : [];
  const v = Array.isArray(variant) ? variant : conflict(naam + ' is geen lijst.');
  const oud = new Map(b.filter(Boolean).map(r => [String(r.id), json(r)]));
  let grens = v.findIndex(r => !r || !oud.has(String(r.id)));
  if (grens < 0) grens = v.length;
  const gedeeld = v.slice(0, grens), nieuw = v.slice(grens);
  if (gedeeld.some(r => !r || !oud.has(String(r.id))) ||
      nieuw.some(r => !r || oud.has(String(r.id))))
    conflict(naam + ' is niet uitsluitend aan de staart uitgebreid.');
  if (b.length && !gedeeld.length && nieuw.length)
    conflict(naam + ' deelt geen bestaande ketenschakel meer.');
  const verwacht = b.slice(b.length - gedeeld.length);
  if (gedeeld.length !== verwacht.length || gedeeld.some((r, i) => json(r) !== json(verwacht[i])))
    conflict(naam + ' herschrijft bestaand bewijs.');
  return nieuw;
}

const API_VELDEN = ['commandJournaal', 'commandJournaalTotaal'];

/* Wat het VERZOEK deed, streng nagerekend: regels erachter, en hoogstens een
   wissing die precies uitkomt. De keten zelf is dan al gecontroleerd. */
function vanVerzoek(b, v, naam) {
  const bl = lijstVan(b), vl = lijstVan(v), bt = totaalVan(b), vt = totaalVan(v);
  if (json(zonder(b, API_VELDEN)) !== json(zonder(v, API_VELDEN))) conflict(naam + ' is niet geldig.');
  const oudeIds = new Set(bl.map(r => r && r.id));
  const wisIndex = vl.findIndex(r => r && !oudeIds.has(r.id) && r.actie === WISSING);
  if (wisIndex >= 0) {
    const prefix = vl.slice(0, wisIndex + 1), extra = vl.length - prefix.length;
    const ids = vl.map(r => r && r.id);
    if (vl.length > API_MAX || vt !== bt + 1 + extra ||
        ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length ||
        vl.slice(wisIndex + 1).some(r => oudeIds.has(r.id)) ||
        vl.slice(wisIndex + 1).some(r => r.actie === WISSING))
      conflict(naam + ' heeft geen eenduidige wissing met toevoegingen.');
    const actor = valideerWissing(b, { ...v, commandJournaal: prefix }, naam, extra, conflict);
    return { actor, wisregel: vl[wisIndex], nieuw: commandToevoegingen(prefix, vl, naam) };
  }
  const nieuw = commandToevoegingen(bl, vl, naam);
  if (vt !== bt + nieuw.length) conflict('De teller van ' + naam + ' loopt niet met zijn regels mee.');
  return { actor: null, wisregel: null, nieuw };
}

/* Wat er intussen in de DATABASE bijkwam. Daar kunnen meer verzoeken in zitten:
   regels, een wissing, en weer regels. Welke actor er bij een wissing uit ging zegt
   het spoor niet, dus is dit geen narekening maar een vergelijking: elke bekende
   regel staat er nog, op zijn plek en met zijn inhoud. Alleen de actor mag "gewist"
   zijn geworden, dan overal, en niet zonder een regel die een wissing vastlegt. */
function vanDatabase(b, v, naam) {
  const bl = lijstVan(b), vl = lijstVan(v);
  if (json(zonder(b, API_VELDEN)) !== json(zonder(v, API_VELDEN))) conflict(naam + ' is niet geldig.');
  const oud = new Set(bl.map(r => String(r && r.id)));
  const grens = vl.findIndex(r => !oud.has(String(r.id)));
  const gedeeld = grens < 0 ? vl : vl.slice(0, grens), nieuw = grens < 0 ? [] : vl.slice(grens);
  const verwacht = bl.slice(bl.length - gedeeld.length);
  const inhoud = r => json(zonder(r, ['actor', 'vorig', 'zegel']));
  const gewist = new Set();
  if (nieuw.some(r => oud.has(String(r.id))) || (bl.length && !gedeeld.length && nieuw.length))
    conflict(naam + ' is niet uitsluitend aan de staart uitgebreid.');
  let anders = false;
  gedeeld.forEach((r, i) => {
    if (json(r) === json(verwacht[i])) return;
    anders = true;
    if (r.actor !== verwacht[i].actor) gewist.add(verwacht[i].actor);
    if (inhoud(r) !== inhoud(verwacht[i]) || (r.actor !== verwacht[i].actor && r.actor !== 'gewist'))
      conflict(naam + ' herschrijft bestaand bewijs.');
  });
  const wissingen = nieuw.filter(r => r.actie === WISSING && r.actor === 'systeem').length;
  if ((anders && !wissingen) || gewist.size > wissingen || gedeeld.some(r => gewist.has(r.actor)))
    conflict(naam + ' herschrijft bestaand bewijs.');
  if (totaalVan(v) !== totaalVan(b) + nieuw.length)
    conflict('De teller van ' + naam + ' loopt niet met zijn regels mee.');
  return { gewist, wissingen, nieuw, weg: bl.slice(0, bl.length - gedeeld.length) };
}

function mergeApiSpoor(basis, ons, hun) {
  const b = basis && typeof basis === 'object' ? basis : {};
  const o = ons && typeof ons === 'object' ? ons : conflict('apiSpoor/request is geen kaart.');
  const h = hun && typeof hun === 'object' ? hun : {};
  if (!commandHeel(lijstVan(h))) gebroken('apiSpoor', 'database', 'De actuele apiSpoor-keten is gebroken.');
  if (!commandHeel(lijstVan(o))) gebroken('apiSpoor', 'verzoek', 'De request apiSpoor-keten is gebroken.');
  if (json(h) === json(b)) { vanVerzoek(b, o, 'apiSpoor/request'); return o; }
  if (json(o) === json(b)) { vanDatabase(b, h, 'apiSpoor/database'); return h; }
  const wij = vanVerzoek(b, o, 'apiSpoor/request'), zij = vanDatabase(b, h, 'apiSpoor/database');

  let lijst = lijstVan(h).slice(), erbij = 0;
  const erachter = regel => {
    const kern = zonder(regel, ['zegel']);
    kern.vorig = lijst.length ? lijst[lijst.length - 1].zegel : null;
    lijst.push({ ...kern, zegel: commandHash(kern) }); erbij++;
  };
  if (wij.actor !== null) {
    if (zij.wissingen) conflict('Er zijn op hetzelfde moment twee wissingen in apiSpoor.');
    const na = wisOpnieuw(zij.weg, lijst, wij.actor, wij.wisregel, { laat: zij.nieuw.length, totaal: totaalVan(h) });
    lijst = na.lijst;
    if (na.regel) erachter(na.regel);
  }
  // Een vroege commit mag dezelfde gebeurtenis opnieuw aanbieden. Het ID
  // alleen is geen bewijs van gelijkheid: botsende inhoud moet het hele
  // verzoek weigeren. Alleen de ketenpositie kan door herbaseren verschillen.
  const inhoud = r => json(zonder(r, ['zegel', 'vorig']));
  const al = new Map(zij.nieuw.map(r => [String(r.id), inhoud(r)]));
  for (const eigen of wij.nieuw) {
    const regel = zij.gewist.has(eigen.actor) ? { ...eigen, actor: 'gewist' } : eigen;
    if (!al.has(String(regel.id))) { erachter(regel); continue; }
    if (al.get(String(regel.id)) !== inhoud(regel))
      conflict('Hetzelfde API-command-ID bevat verschillend bewijs.');
  }
  if (lijst.length > API_MAX) lijst.splice(0, lijst.length - API_MAX);
  return { ...h, commandJournaal: lijst, commandJournaalTotaal: totaalVan(h) + erbij };
}

module.exports = { mergeApiSpoor };
