/* HET SOCIALE DEEL DICHT, VOOR EEN TIJD. Een medewerker kan dat na een gegronde melding
   besluiten (../moderatie-maatregel.js; besluit van de eigenaar, 30 december 2026). Dit is de
   ene plek die zegt WAT er dan dicht is, en de ledenpoort (opzet/lid-auth.js) leest hem.

   Dicht is PLAATSEN, REAGEREN EN MENSEN BENADEREN. Alles wat hier niet staat blijft open, en
   dat is de veilige kant: hulp, zorg, betalen, boekingen, RTG Veilig en het gezin staan er dus
   met opzet niet in. Lezen, eigen berichten weghalen, iemand blokkeren of melden, uit een groep
   stappen en bezwaar maken blijven ook kunnen, net als antwoorden in een gesprek dat al liep.

   Er loopt geen klok: na de einddatum is het vanzelf open, want dit rekent bij elk verzoek. */
'use strict';
const paden = (stam, namen) => namen.map(n => stam + n);

const DICHT = new Set([].concat(
  ['/api/like', '/api/comment', '/api/dm', '/api/comm/begin', '/api/podium/chat'],
  paden('/api/salon/', ['plaats', 'media', 'reageer', 'volg-lid', 'volg', 'bio', 'poll/stem']),
  paden('/api/member/', ['connect', 'pin/connect', 'pin/live/verbind', 'snap/send', 'story/post',
    'pulse/post', 'pulse/bewerk', 'pulse/like', 'pulse/reactie', 'pulse/volg', 'pulse/profiel', 'rendezvous/like']),
  paden('/api/clips/', ['maak', 'knip', 'reactie', 'volg', 'geluid']),
  paden('/api/theater/', ['kanaal/aanmeld', 'video/maak', 'reactie']),
  ['/api/podium/kanaal/aanmeld', '/api/vonk/like',
    '/api/mediaos/samen/start', '/api/mediaos/samen/nodig', '/api/samen/maak', '/api/samen/mee', '/api/samen/chat'],
  paden('/api/genootschap/', ['richt-op', 'pas-aan', 'nodig-uit', 'binnen', 'prik', 'reageer', 'stem', 'roep-bijeen'])
));

const dag = iso => require('../tijdzone').datumIn(new Date(iso)).split('-').reverse().join('-'); // 30-12-2026
// `dicht` heeft geen einddatum: dat blijft tot een medewerker het na bezwaar intrekt
const loopt = (m, nu) => m.besluit === 'maatregel' && (m.soort === 'dicht' || (!!m.tot && Date.parse(m.tot) > nu));
const gesloten = require('./gesloten');

module.exports = ({ db, nu = () => require('../../lib/klok').nu() }) => {
  const S = require('./opslag')({ db });
  const rijen = () => (S.aanwezig(['gedragsmaatregelen']).length ? S.lijst('gedragsmaatregelen') : []);
  /* Null = open. Anders wat het lid leest: tot wanneer, en waar het besluit staat. */
  return function sociaalDicht(key, pad) {
    const weg = rijen().find(x => x.key === key && gesloten.geldt(x));
    if (weg) return gesloten.open(pad) ? null : { error: gesloten.TEKST, accountGesloten: { id: weg.id } };
    if (!DICHT.has(String(pad || '').toLowerCase().replace(/\/+$/, ''))) return null;
    const m = rijen().filter(x => x.key === key && ['schorsing', 'dicht'].includes(x.soort) && loopt(x, nu()))
      .sort((a, b) => (Date.parse(b.tot) || Infinity) - (Date.parse(a.tot) || Infinity) || 0)[0];
    return m ? { error: 'Het sociale deel van RTG is voor u dicht' + (m.tot ? ' tot ' + dag(m.tot) : '') + '. Lezen kan wel. In uw meldingen staat waarom, en hoe u bezwaar maakt.',
      socialeRust: { tot: m.tot || null, id: m.id } } : null;
  };
};
Object.assign(module.exports, { DICHT, loopt, dag });
