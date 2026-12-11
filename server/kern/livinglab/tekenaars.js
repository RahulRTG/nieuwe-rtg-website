/* Het register van tekenbevoegden binnen een Living Lab. De centrale
   rollen bepalen wie kan tekenen; dit register verleent geen andere bevoegdheid. */
'use strict';
const kader = require('./kader');
module.exports = ({ vindLab, schoon, audit, nu, save, pub }) => {
  /* Tekenbevoegden: wie in dit lab een ethische review of een besluit mag
     ondertekenen. Een naam alleen is geen bevoegdheid -- ./ethiek.js kijkt hier
     of de tekenaar bestaat en welke rol hij heeft. */
  function tekenaarZet(id, b, wie) {
    const l = vindLab(id); if (!l) return { status: 404, error: 'Dit lab bestaat niet.' };
    b = b || {};
    const naam = schoon(b.naam, 80);
    const rol = kader.rol(b.rol);
    if (naam.length < 2) return { status: 400, error: 'Wie is dit? Een handtekening draagt altijd een naam.' };
    if (!rol) return { status: 400, error: 'Kies een geldige rol.' };
    if (!rol.rechten.includes('tekenen')) return { status: 400, error: 'De rol ' + rol.naam + ' tekent niet; kies professional, reviewer of toezichthouder.' };
    if (b.weg) {
      l.tekenaars = l.tekenaars.filter(t => !(t.naam === naam && t.rol === rol.rol));
      audit(l.id, 'tekenaar.weg', wie, naam, rol.rol);
    } else {
      if (l.tekenaars.some(t => t.naam === naam && t.rol === rol.rol)) return { status: 409, error: 'Deze tekenaar staat er al.' };
      if (l.tekenaars.length >= 100) return { status: 400, error: 'Het tekenaarsregister van dit lab zit vol.' };
      l.tekenaars.push({ naam, rol: rol.rol, onafhankelijk: !!b.onafhankelijk, at: nu() });
      audit(l.id, 'tekenaar.bij', wie, naam, rol.rol);
    }
    save();
    return { ok: true, lab: pub(l) };
  }

  const tekenaarVan = (labId, naam, rol) => {
    const l = vindLab(labId); if (!l) return null;
    const n = schoon(naam, 80);
    return l.tekenaars.find(t => t.naam === n && (!rol || t.rol === rol)) || null;
  };

  return { tekenaarZet, tekenaarVan };
};
