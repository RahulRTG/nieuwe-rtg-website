/* School (deelmodule): welke vragen een klas mag gebruiken -- haar eigen vragenbank en
   die van de school. Hoort bij ./vragenbank.js.

   EEN VRAAG STAAT OP EEN PLEK. Delen verhuist hem van de klas naar de school en
   maakt geen kopie: een verbetering of een ingetrokken gebruiksrecht geldt dan
   meteen voor iedereen. Collega's mogen hem gebruiken; wijzigen, terughalen en
   verwijderen kan alleen vanuit de klas waar hij vandaan komt, of door de
   directie. De bank hoort bij de school en gaat niet mee met een leraar die
   vertrekt. */
'use strict';
const MAX_SCHOOL = 5000;
// twee vragen die voor een leerling hetzelfde zijn
const zoals = (q) => JSON.stringify([q.doel, q.v, q.a, q.opties]);

module.exports = ({ S, eigenVeld }) => {
  // lezen maakt niets aan; `zet` doet dat wel, voor wie gaat schrijven
  const eigen = (k) => (Array.isArray(k.vragenbank) ? k.vragenbank : []);
  const zet = (k) => { if (!Array.isArray(k.vragenbank)) k.vragenbank = []; return k.vragenbank; };
  const schoolVanKlas = (k) => (k.schoolCode ? eigenVeld(S(), k.schoolCode) || null : null);
  const vanSchool = (k) => { const s = schoolVanKlas(k); return (s && Array.isArray(s.vragenbank) && s.vragenbank) || []; };

  /* Eigen vragen eerst; wat in de schoolbank precies zo staat, telt niet nog
     eens mee, anders loot een leerling twee keer dezelfde vraag. */
  function samen(k) {
    const uit = eigen(k).slice(), gezien = new Set(uit.map(zoals));
    for (const q of vanSchool(k)) { const z = zoals(q); if (!gezien.has(z)) { gezien.add(z); uit.push(q); } }
    return uit;
  }
  const bankVoor = (k, bron) => (bron === 'school' ? samen(k) : bron === 'bank' ? eigen(k) : []);
  /* Voor de vraag of een recht NU nog geldt: zonder ontdubbelen, want een
     klaarstaande toets verwijst naar het id. */
  const alles = (k) => eigen(k).concat(vanSchool(k));

  function wie(k, body) {
    const s = schoolVanKlas(k), tok = String(body.leraarToken || body.personeelToken || body.beheerToken || '');
    const p = s && tok ? Object.values(s.personeel || {}).find(x => x.token === tok) : null;
    return { directie: !!s && s.token === tok, naam: p ? p.naam : '', id: p ? p.id : null };
  }
  const magWijzigen = (k, q, w) => w.directie || q.klas === k.code;

  // waar staat deze vraag: { q, bank, gedeeld }, of null
  function vind(k, id) {
    const a = eigen(k).find(q => q.id === id);
    if (a) return { q: a, bank: k.vragenbank, gedeeld: false };
    const b = vanSchool(k).find(q => q.id === id);
    return b ? { q: b, bank: schoolVanKlas(k).vragenbank, gedeeld: true } : null;
  }

  return { eigen, zet, vanSchool, schoolVanKlas, samen, bankVoor, alles, wie, magWijzigen, vind };
};
Object.assign(module.exports, { zoals, MAX_SCHOOL });
