/* School (deelmodule): een enkele vraag uit QTI 1.2, 2.x of 3. Hoort bij
   ./vraag-lezer.js. Kan een vraag niet zuiver mee, dan zegt `over` waarom. */
'use strict';
const { netjes, tekstVan } = require('./invoer-xml');
const { plat, attr, knopen, kind, alle, over, uitHtml, uitBoom } = require('./vraag-boom');
const BEELD = 'Vragen met een afbeelding, geluid of formule';

function qti1(item) {
  const plek = kind(item, 'presentation') || over('Vragen zonder leesbare inhoud');
  const stof = (k) => alle(k, 'material').map(m => {
    if (alle(m, 'matimage', 'mataudio', 'matvideo', 'matapplet', 'matapplication').length) over(BEELD);
    return alle(m, 'mattext').map(t => /html/i.test(attr(t, 'texttype')) ? uitHtml(tekstVan(t)) : tekstVan(t).trim()).join('\n');
  }).join('\n').trim();
  const lids = alle(plek, 'responselid', 'responsestr', 'responsenum', 'responsexy', 'responsegrp');
  if (lids.length !== 1) over('Vragen met meerdere invulplekken of zonder automatisch antwoord');
  const lid = lids[0], soort = plat(lid.naam);
  // de vraagtekst is alles behalve wat in de antwoordknoop zit
  const kaal = (k) => ({ naam: k.naam, attr: k.attr, kind: k.kind.filter(x => x !== lid).map(x => typeof x === 'string' ? x : kaal(x)) });
  const vraag = stof(kaal(plek));

  // welke antwoorden leveren punten op; alleen het simpele geval
  const goed = [];
  let punten = null;
  for (const c of alle(item, 'respcondition')) {
    const waarde = alle(c, 'setvar').map(s => Number(tekstVan(s).trim())).filter(n => n > 0);
    if (!waarde.length) continue;
    const voorwaarde = kind(c, 'conditionvar');
    if (!voorwaarde || alle(voorwaarde, 'not', 'and', 'varsubstring', 'varlt', 'varlte', 'vargt', 'vargte', 'varsubset', 'varinside').length) over('Vragen met een eigen puntentelling');
    if (alle(voorwaarde, 'other', 'unanswered').length) over('Vragen met een eigen puntentelling');
    const best = Math.max(...waarde);
    if (punten !== null && punten !== best) over('Vragen met een eigen puntentelling');
    punten = best;
    goed.push(...alle(voorwaarde, 'varequal').map(v => tekstVan(v).trim()));
  }
  if (!goed.length) over('Open vragen die een mens nakijkt');
  if (soort === 'responsestr') return { vraag, opties: null, goed };
  if (soort !== 'responselid' || /multiple|ordered/i.test(attr(lid, 'rcardinality')) || !alle(lid, 'renderchoice').length)
    over('Vragen met meer goede antwoorden, koppelen of ordenen');
  const labels = alle(lid, 'responselabel').map(l => ({ id: attr(l, 'ident'), tekst: stof(l) }));
  return { vraag, opties: labels.map(l => l.tekst), goed: goed.map(g => (labels.find(l => l.id === g) || over('Vragen met een beschadigd antwoord')).tekst) };
}

function qti2(item) {
  const lijf = kind(item, 'itembody') || over('Vragen zonder leesbare inhoud');
  const vakken = [], stapel = [lijf];
  while (stapel.length) for (const y of knopen(stapel.pop())) { if (/interaction$/.test(plat(y.naam))) vakken.push(y); stapel.push(y); }
  if (vakken.length !== 1) over('Vragen met meerdere invulplekken of zonder automatisch antwoord');
  const a = vakken[0], soort = plat(a.naam);
  if (soort === 'extendedtextinteraction' || soort === 'uploadinteraction') over('Open vragen die een mens nakijkt');
  if (soort !== 'choiceinteraction' && soort !== 'textentryinteraction') over('Vragen met meer goede antwoorden, koppelen of ordenen');
  const id = attr(a, 'responseidentifier');
  const decl = knopen(item).find(x => plat(x.naam) === 'responsedeclaration' && attr(x, 'identifier') === id) || over('Vragen met een beschadigd antwoord');
  if (attr(decl, 'cardinality') !== 'single') over('Vragen met meer goede antwoorden, koppelen of ordenen');
  const juist = alle(kind(decl, 'correctresponse') || { kind: [] }, 'value').map(v => tekstVan(v).trim()).filter(Boolean);
  const kaart = alle(decl, 'mapentry').filter(m => Number(attr(m, 'mappedvalue')) > 0);
  const waarden = new Set(kaart.map(m => Number(attr(m, 'mappedvalue'))));
  if (waarden.size > 1) over('Vragen met een eigen puntentelling');
  const goed = [...new Set(juist.concat(kaart.map(m => attr(m, 'mapkey').trim())).filter(Boolean))];
  if (!goed.length) over('Vragen met een beschadigd antwoord');
  const vraag = netjes(uitBoom(lijf) + '\n' + uitBoom(kind(a, 'prompt')));
  if (soort === 'textentryinteraction') return { vraag, opties: null, goed };
  const keuzes = alle(a, 'simplechoice').map(c => ({ id: attr(c, 'identifier'), tekst: uitBoom(c) }));
  return { vraag, opties: keuzes.map(c => c.tekst), goed: goed.map(g => (keuzes.find(c => c.id === g) || over('Vragen met een beschadigd antwoord')).tekst) };
}

module.exports = { qti1, qti2 };
