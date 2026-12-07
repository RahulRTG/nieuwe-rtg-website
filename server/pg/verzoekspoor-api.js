/* Merge van apiSpoor: oudste eerst, oplopende teller en gecontroleerde AVG-wissing.
   Zelfstandig domeincontract onder het PostgreSQL-collectieslot. */
'use strict';
const { conflict, gebroken, commandHash, commandHeel, zonder } = require('./spoorketen');
const API_MAX = 5000;
const json = v => JSON.stringify(v);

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

const valideerWissing = require('./verzoekspoor-wissing');

function valideerApiVariant(b, v, naam) {
  const bl = Array.isArray(b.commandJournaal) ? b.commandJournaal : [];
  const vl = Array.isArray(v.commandJournaal) ? v.commandJournaal : [];
  const bt = Number(b.commandJournaalTotaal || 0), vt = Number(v.commandJournaalTotaal || 0);
  if (!commandHeel(vl) || json(zonder(b, API_VELDEN)) !== json(zonder(v, API_VELDEN)))
    conflict(naam + ' is niet geldig.');
  const oudeIds = new Set(bl.map(r => r && r.id));
  const wisIndex = vl.findIndex(r => r && !oudeIds.has(r.id) && r.actie === 'wissing in het spoor');
  if (wisIndex >= 0) {
    const prefix = vl.slice(0, wisIndex + 1), extra = vl.length - prefix.length;
    const ids = vl.map(r => r && r.id);
    if (vl.length > API_MAX || vt !== bt + 1 + extra ||
        ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length ||
        vl.slice(wisIndex + 1).some(r => oudeIds.has(r.id)) ||
        vl.slice(wisIndex + 1).some(r => r.actie === 'wissing in het spoor'))
      conflict(naam + ' heeft geen eenduidige wissing met toevoegingen.');
    valideerWissing(b, { ...v, commandJournaal: prefix }, naam, extra, conflict);
    commandToevoegingen(prefix, vl, naam);
    return;
  }
  const nieuw = commandToevoegingen(bl, vl, naam);
  if (vt !== bt + nieuw.length) conflict('De teller van ' + naam + ' loopt niet met zijn regels mee.');
}

function mergeApiSpoor(basis, ons, hun) {
  const b = basis && typeof basis === 'object' ? basis : {};
  const o = ons && typeof ons === 'object' ? ons : conflict('apiSpoor/request is geen kaart.');
  const h = hun && typeof hun === 'object' ? hun : {};
  const bl = Array.isArray(b.commandJournaal) ? b.commandJournaal : [];
  const ol = Array.isArray(o.commandJournaal) ? o.commandJournaal : [];
  const hl = Array.isArray(h.commandJournaal) ? h.commandJournaal : [];
  const basisTotaal = Number(b.commandJournaalTotaal || 0);
  if (!commandHeel(hl)) gebroken('apiSpoor', 'database', 'De actuele apiSpoor-keten is gebroken.');
  if (!commandHeel(ol)) gebroken('apiSpoor', 'verzoek', 'De request apiSpoor-keten is gebroken.');
  /* AVG-wissing herschrijft en herzegelt bewust de volledige actor-keten. Als
     PostgreSQL sinds de requestbasis niet veranderde mag die bewezen geldige
     herschrijving landen; de append-only concurrentiemerge kan haar per
     definitie niet reconstrueren. */
  if (json(h) === json(b)) {
    valideerApiVariant(b, o, 'apiSpoor/request');
    return o;
  }
  if (json(o) === json(b)) {
    valideerApiVariant(b, h, 'apiSpoor/database');
    return h;
  }
  if (json(zonder(b, API_VELDEN)) !== json(zonder(o, API_VELDEN)) ||
      json(zonder(b, API_VELDEN)) !== json(zonder(h, API_VELDEN)))
    conflict('apiSpoor bevat een onbekende gelijktijdige wijziging.');
  const nieuw = commandToevoegingen(bl, ol, 'apiSpoor/request');
  const hunNieuw = commandToevoegingen(bl, hl, 'apiSpoor/database');
  if (Number(o.commandJournaalTotaal || 0) !== basisTotaal + nieuw.length)
    conflict('De teller van apiSpoor/request loopt niet met zijn regels mee.');
  if (Number(h.commandJournaalTotaal || 0) !== basisTotaal + hunNieuw.length)
    conflict('De teller van apiSpoor/database loopt niet met zijn regels mee.');
  const lijst = hl.slice();
  // Een vroege commit mag dezelfde gebeurtenis opnieuw aanbieden. Het ID
  // alleen is geen bewijs van gelijkheid: botsende inhoud moet het hele
  // verzoek weigeren. Alleen de ketenpositie kan door herbaseren verschillen.
  const inhoud = r => json(zonder(r, ['zegel', 'vorig']));
  const al = new Map(hunNieuw.map(r => [String(r.id), inhoud(r)]));
  let erbij = 0;
  for (const regel of nieuw) {
    if (al.has(String(regel.id))) {
      if (al.get(String(regel.id)) !== inhoud(regel))
        conflict('Hetzelfde API-command-ID bevat verschillend bewijs.');
      continue;
    }
    erbij++;
    const kern = zonder(regel, ['zegel']);
    kern.vorig = lijst.length ? lijst[lijst.length - 1].zegel : null;
    lijst.push({ ...kern, zegel: commandHash(kern) });
  }
  if (lijst.length > API_MAX) lijst.splice(0, lijst.length - API_MAX);
  return { ...h, commandJournaal: lijst,
    commandJournaalTotaal: Number(h.commandJournaalTotaal || 0) + erbij };
}

module.exports = { mergeApiSpoor };
