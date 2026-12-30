/* De Ontsmetter meldt: de tellers en de laatste treffers, de regel op het veiligheidsbord en
   -- bij een harde besmetting -- het voorstel aan De Wacht om de bron af te snijden. Geknipt
   uit ./index.js; het scannen zelf staat daar.

   EEN TREFFER BLIJFT STAAN, OOK AL WORDT DE UPLOAD GEWEIGERD: juist dan moet het bord hem
   tonen (server/db/blijvend.js). */
'use strict';
const { blijvend } = require('../../db/blijvend');

const LAATSTE = 50;   // zoveel treffers blijven staan; twee verzoeken tegelijk: ../../pg/verzoekscanner.js

module.exports = ({ stand, save, beveilig, wacht }) => function legVast(r, meta) {
  meta = meta || {};
  const at = new Date().toISOString();
  const tel = () => {
    const s = stand();
    s.totaal += 1;
    s[r.verdict] = (s[r.verdict] || 0) + 1;
    if (r.verdict !== 'schoon') {
      s.laatste.unshift({ at, naam: meta.naam || '(upload)', verdict: r.verdict,
        redenen: r.redenen.slice(0, 4), sha256: r.sha256.slice(0, 16), bron: meta.bron || '' });
      if (s.laatste.length > LAATSTE) s.laatste.length = LAATSTE;
    }
    save();
  };
  if (r.verdict === 'schoon') tel(); else blijvend(tel);
  if (r.verdict !== 'schoon' && beveilig) {
    beveilig.meld('malware', r.verdict === 'besmet' ? 'kritiek' : 'waarschuwing',
      'De Ontsmetter ' + (r.verdict === 'besmet' ? 'BLOKKEERDE besmette' : 'markeerde verdachte') + ' upload' +
      (meta.bron ? ' van ' + meta.bron : '') + ': ' + r.redenen.join('; ') + '.',
      { bron: 'malware:' + (meta.bron || r.sha256.slice(0, 12)) });
  }
  // bij een harde besmetting: stel voor de bron af te snijden (mens beslist)
  if (r.verdict === 'besmet' && wacht && meta.bron) {
    try {
      wacht.voorstel({ soort: 'afweer', titel: 'Uploader afsnijden: ' + meta.bron,
        uitleg: 'Deze bron uploadde besmette inhoud (' + r.redenen.join('; ') + '). Voorstel: in quarantaine zetten.',
        actie: { soort: 'quarantaine', bron: meta.bron, reden: 'besmette upload' } });
    } catch (e) {}
  }
  return r;
};
module.exports.LAATSTE = LAATSTE;
