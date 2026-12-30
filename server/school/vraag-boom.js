/* School (deelmodule): gereedschap om een toetsvraag uit XML te lezen. Hoort bij
   ./vraag-lezer.js; de XML-lezer zelf en zijn grenzen staan in ./invoer-xml.js. */
'use strict';
const { netjes, htmlTekst } = require('./invoer-xml');

// QTI 3 schrijft qti-simple-choice waar QTI 2 simpleChoice schrijft
const plat = (n) => n.toLowerCase().replace(/^qti-/, '').replace(/[-_]/g, '');
const attr = (k, naam) => { for (const a of Object.keys(k.attr)) if (plat(a) === naam) return k.attr[a]; return ''; };
const knopen = (k) => (k ? k.kind : []).filter(x => typeof x !== 'string');
const kind = (k, naam) => knopen(k).find(x => plat(x.naam) === naam) || null;
/* Alle knopen met deze naam, in leesvolgorde. Zonder recursie: de boom is al
   begrensd op diepte en aantal. */
function alle(k, ...namen) {
  const uit = [], stapel = [k];
  while (stapel.length) {
    const x = stapel.pop();
    if (!x || typeof x === 'string') continue;
    if (x !== k && namen.includes(plat(x.naam))) uit.push(x);
    for (let i = x.kind.length - 1; i >= 0; i--) stapel.push(x.kind[i]);
  }
  return uit;
}
class Over extends Error {} // deze ene vraag komt niet mee; de tekst is de reden
const over = (reden) => { throw new Over(reden); };
const BEELD = 'Vragen met een afbeelding, geluid of formule';

function uitHtml(html) {
  const h = htmlTekst(html);
  if (h.mist.afbeelding || h.mist.formule || h.mist.media) over(BEELD);
  return h.tekst;
}
/* De tekst van QTI 2 en 3 staat als knopen in de boom. Een interactie telt niet
   mee; een invulplek wordt een streep. */
const LOS = /^(p|div|br|li|ul|ol|tr|table|h[1-6]|blockquote|pre|prompt)$/;
function uitBoom(k) {
  let uit = '';
  for (const x of k ? k.kind : []) {
    if (typeof x === 'string') { uit += x.replace(/\s+/g, ' '); continue; }
    const n = plat(x.naam);
    if (/^(img|picture|svg|math|audio|video|object|mediainteraction|gap|hottext)$/.test(n)) over(BEELD);
    if (/^(rubricblock|feedbackinline|feedbackblock|modalfeedback|stylesheet|script)$/.test(n)) continue;
    if (n === 'textentryinteraction') { uit += ' ___ '; continue; }
    if (/interaction$/.test(n)) continue;
    const t = uitBoom(x);
    uit += n === 'sup' ? '^' + t : n === 'sub' ? '_' + t : LOS.test(n) ? '\n' + t + '\n' : t;
  }
  return netjes(uit);
}

module.exports = { plat, attr, knopen, kind, alle, Over, over, uitHtml, uitBoom };
