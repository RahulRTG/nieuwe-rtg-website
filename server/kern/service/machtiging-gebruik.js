/* Gebruik en intrekking lezen dezelfde actuele machtiging onder het
   collectieslot. Het opslagcontract blijft bij ./machtiging.js. */
'use strict';
const { stand, kortM } = require('./machtiging-vorm');
const { ZWAAR, isAi } = require('./machtiging-grenzen');
module.exports = ({ bewerk, nu, schoon, zaken }) => {
  /* De tweede handtekening. Nooit van de aanvrager zelf -- dat wordt hier
     gecontroleerd, want een regel die alleen in een handleiding staat, is bij
     drukte de eerste die sneuvelt. */
  function tekenBij(id, { mens, reden } = {}) {
    return bewerk(l => {
      const m = l.find(r => r.id === String(id || '')) || null;
      if (!m) return { status: 404, error: 'Deze machtiging bestaat niet.' };
      const w = schoon(mens, 60);
      if (!w) return { status: 400, error: 'Wie tekent er bij?' };
      if (w === m.mens) return { status: 403, error: 'De aanvrager kan niet zijn eigen tweede handtekening zijn.' };
      if (isAi(w)) return { status: 403, error: 'Een tweede handtekening is een MENS. Een machine ernaast zetten haalt de eis leeg.' };
      if (stand(m) !== 'geldig') return { status: 400, error: 'Deze machtiging is ' + stand(m) + '.' };
      m.tweedeMens = w; m.tweedeAt = nu();
      m.reden2 = schoon(reden, 300) || null;
      return { ok: true, machtiging: kortM(m) };
    });
  }

  /* DE VRAAG DIE ERTOE DOET. Mag deze mens, in deze zaak, nu, dit? Geeft altijd
     een reden mee: een nee zonder reden laat een medewerker raden of hij een
     fout maakt of een grens raakt. */
  function magNu(id, capability, { zaakId, mens } = {}) {
    return bewerk(l => {
      const m = l.find(r => r.id === String(id || '')) || null;
      if (!m) return { mag: false, waarom: 'Deze machtiging bestaat niet.' };
      const s = stand(m);
      if (s !== 'geldig') return { mag: false, waarom: 'Deze machtiging is ' + s + '.' };
      if (typeof zaakId !== 'string' || !zaakId || zaakId.toUpperCase() !== m.zaak) {
        return { mag: false, waarom: 'Deze machtiging hoort bij ' + m.zaak + ' en opent niets bij een andere zaak.' };
      }
      if (typeof mens !== 'string' || !mens || mens !== m.mens) {
        return { mag: false, waarom: 'Deze machtiging staat op naam van een andere mens of machine.' };
      }
      if (!zaken.vind(zaakId)) return { mag: false, waarom: 'Deze zaak bestaat niet meer.' };
      const c = String(capability || '');
      if (!Array.isArray(m.capabilities) || !m.capabilities.includes(c)) return { mag: false, waarom: 'Deze machtiging draagt "' + c + '" niet.' };
      if (ZWAAR[c] && !m.tweedeMens) return { mag: false, waarom: 'Dit vraagt een tweede mens. ' + ZWAAR[c] };
      m.gebruikt.push({ at: nu(), capability: c });
      if (m.gebruikt.length > 200) m.gebruikt.shift();
      return { mag: true, machtiging: m.id, zaak: m.zaak, mens: m.mens };
    });
  }

  function trekIn(id, { door } = {}) {
    return bewerk(l => {
      const m = l.find(r => r.id === String(id || '')) || null;
      if (!m) return { status: 404, error: 'Deze machtiging bestaat niet.' };
      m.ingetrokken = true; m.ingetrokkenDoor = schoon(door, 60) || null; m.ingetrokkenAt = nu();
      return { ok: true, machtiging: kortM(m) };
    });
  }

  return { tekenBij, magNu, trekIn };
};
